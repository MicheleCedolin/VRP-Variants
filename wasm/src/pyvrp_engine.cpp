// C++ port of the PyVRP v0.14.1 solver loop. See pyvrp_engine.h.
//
// Mapping to the Python sources (PyVRP v0.14.1, MIT):
//   solve()                      -> pv_solve()
//   search.LocalSearch.__call__  -> Engine::search()   (shuffle, then search)
//   PenaltyManager               -> PenaltyManager
//   RingBuffer                   -> RingBuffer
//   IteratedLocalSearch.run      -> the loop in pv_solve()
#include "pyvrp_engine.h"

#include "CostEvaluator.h"
#include "ProblemData.h"
#include "RandomNumberGenerator.h"
#include "Solution.h"
#include "search/InsertOptionalClient.h"
#include "search/InsertOptionalShipment.h"
#include "search/LocalSearch.h"
#include "search/PerturbationManager.h"
#include "search/Relocate.h"
#include "search/RelocateAlternative.h"
#include "search/RelocateDelivery.h"
#include "search/RelocatePickup.h"
#include "search/RelocateShipment.h"
#include "search/RelocateWithDepot.h"
#include "search/RemoveAdjacentDepot.h"
#include "search/RemoveOptionalClient.h"
#include "search/RemoveOptionalShipment.h"
#include "search/ReplaceGroup.h"
#include "search/ReplaceOptionalClient.h"
#include "search/ReplaceOptionalShipment.h"
#include "search/Swap.h"
#include "search/SwapTails.h"
#include "search/neighbourhood.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <exception>
#include <limits>
#include <memory>
#include <optional>
#include <string>
#include <vector>

using namespace pyvrp;

namespace
{
thread_local std::string lastError;

// ---------------------------------------------------------------- PenaltyManager
// pyvrp/PenaltyManager.py, default PenaltyParams.
struct PenaltyParams
{
    size_t solutionsBetweenUpdates = 500;
    double penaltyIncrease = 1.5;
    double penaltyDecrease = 0.9;
    double targetFeasible = 0.65;
    double feasTolerance = 0.05;
    double minPenalty = 0.1;
    double maxPenalty = 100000.0;
};

class PenaltyManager
{
    PenaltyParams params_;
    std::vector<double> penalties_;  // [loads..., duration, distance]
    std::vector<size_t> numRegistered_;
    std::vector<size_t> numFeasible_;

    static double clip(double v, double lo, double hi)
    {
        return std::min(std::max(v, lo), hi);
    }

    double compute(double penalty, double feasPercentage) const
    {
        auto const diff = params_.targetFeasible - feasPercentage;
        if (std::abs(diff) < params_.feasTolerance)
            return penalty;

        auto const next = diff > 0 ? params_.penaltyIncrease * penalty
                                   : params_.penaltyDecrease * penalty;
        return clip(next, params_.minPenalty, params_.maxPenalty);
    }

    void registerOne(size_t idx, bool feasibleDimension)
    {
        numRegistered_[idx]++;
        numFeasible_[idx] += feasibleDimension;

        if (numRegistered_[idx] != params_.solutionsBetweenUpdates)
            return;

        auto const feas = static_cast<double>(numFeasible_[idx])
                          / static_cast<double>(numRegistered_[idx]);
        numRegistered_[idx] = 0;
        numFeasible_[idx] = 0;
        penalties_[idx] = compute(penalties_[idx], feas);
    }

public:
    PenaltyManager(ProblemData const &data, PenaltyParams params = {})
        : params_(params)
    {
        // PenaltyParams.midpoint_penalties(), then np.clip to [min, max].
        auto const mid
            = params.minPenalty + (params.maxPenalty - params.minPenalty) / 2;
        penalties_.assign(data.numLoadDimensions() + 2,
                          clip(mid, params.minPenalty, params.maxPenalty));
        numRegistered_.assign(penalties_.size(), 0);
        numFeasible_.assign(penalties_.size(), 0);
    }

    void registerSolution(Solution const &sol)
    {
        auto const &excess = sol.excessLoad();
        size_t idx = 0;
        for (auto const &load : excess)
            registerOne(idx++, load.get() == 0);

        registerOne(idx++, sol.timeWarp().get() == 0);
        registerOne(idx, sol.excessDistance().get() == 0);
    }

    CostEvaluator costEvaluator() const
    {
        std::vector<double> loads(penalties_.begin(), penalties_.end() - 2);
        return CostEvaluator(loads, penalties_[penalties_.size() - 2],
                             penalties_.back());
    }

    CostEvaluator maxCostEvaluator() const
    {
        std::vector<double> loads(penalties_.size() - 2, params_.maxPenalty);
        return CostEvaluator(loads, params_.maxPenalty, params_.maxPenalty);
    }
};

// ---------------------------------------------------------------- RingBuffer
// pyvrp/RingBuffer.py: slot idx % maxlen; append writes, skip only advances.
// pyvrp::Solution is not assignable, so solutions are shared immutable
// pointers (which is also what Python's reference semantics amount to).
using SolutionPtr = std::shared_ptr<Solution const>;

class RingBuffer
{
    std::vector<SolutionPtr> buffer_;  // nullptr == empty slot (None)
    size_t idx_ = 0;

public:
    explicit RingBuffer(size_t maxlen) : buffer_(maxlen) {}

    SolutionPtr const &peek() const { return buffer_[idx_ % buffer_.size()]; }
    void append(SolutionPtr value) { buffer_[idx_++ % buffer_.size()] = std::move(value); }
    void skip() { idx_++; }

    void clear()
    {
        for (auto &slot : buffer_)
            slot.reset();
        idx_ = 0;
    }
};

// ---------------------------------------------------------------- Engine
struct Engine
{
    ProblemData const &data;
    RandomNumberGenerator rng;
    search::PerturbationManager perturbation;
    search::LocalSearch ls;
    std::vector<std::shared_ptr<void>> operators;  // keep operators alive

    Engine(ProblemData const &data, uint32_t seed)
        : data(data),
          rng(seed),
          perturbation(search::PerturbationParams()),
          ls(data,
             search::computeNeighbours(data, search::NeighbourhoodParams()),
             perturbation)
    {
    }

    template <typename Op> void add()
    {
        if (!Op::supports(data))
            return;

        auto op = std::make_shared<Op>(data);
        ls.addOperator(*op);
        operators.push_back(op);
    }

    // The default operator list, in the order of pyvrp.search.OPERATORS.
    void addDefaultOperators()
    {
        add<search::Relocate<1>>();
        add<search::Relocate<2>>();
        add<search::Swap<1, 1>>();
        add<search::Swap<2, 1>>();
        add<search::Swap<2, 2>>();
        add<search::SwapTails>();
        add<search::RelocateAlternative>();
        add<search::RelocatePickup>();
        add<search::RelocateDelivery>();
        add<search::RelocateWithDepot>();
        add<search::RemoveAdjacentDepot>();
        add<search::RemoveOptionalClient>();
        add<search::InsertOptionalClient>();
        add<search::ReplaceOptionalClient>();
        add<search::RemoveOptionalShipment>();
        add<search::InsertOptionalShipment>();
        add<search::ReplaceOptionalShipment>();
        add<search::ReplaceGroup>();
        add<search::RelocateShipment>();
    }

    // pyvrp.search.LocalSearch.__call__: shuffle first, then search.
    SolutionPtr search(Solution const &sol, CostEvaluator const &ce, bool exhaustive)
    {
        ls.shuffle(rng);
        return std::make_shared<Solution const>(ls(sol, ce, exhaustive));
    }
};
}  // namespace

struct PvInstance
{
    std::unique_ptr<ProblemData> data;
};

struct PvResult
{
    std::vector<std::vector<int32_t>> routes;
    std::vector<int32_t> vehicleTypes;
    int64_t cost = std::numeric_limits<int64_t>::max();
    int64_t distance = 0;
    int64_t iterations = 0;
    double runtime = 0;
    bool feasible = false;
};

extern "C"
{
PvInstance *pv_instance_create(int32_t numDepots,
                               int32_t numClients,
                               int32_t numDims,
                               int64_t const *x,
                               int64_t const *y,
                               int64_t const *depotData,
                               int64_t const *clientData,
                               int64_t const *delivery,
                               int64_t const *pickup,
                               int32_t numVehicleTypes,
                               int64_t const *vehicleTypes,
                               int64_t const *capacity,
                               int64_t const *dist,
                               int64_t const *dur)
try
{
    size_t const nd = numDepots, nc = numClients, nl = nd + nc;
    size_t const dims = numDims;

    std::vector<Location> locations;
    for (size_t i = 0; i != nl; ++i)
        locations.emplace_back(Coordinate(static_cast<double>(x[i])),
                               Coordinate(static_cast<double>(y[i])));

    std::vector<Depot> depots;
    for (size_t i = 0; i != nd; ++i)
        depots.emplace_back(i,
                            Duration(depotData[3 * i + 0]),
                            Duration(depotData[3 * i + 1]),
                            Duration(depotData[3 * i + 2]));

    std::vector<Client> clients;
    for (size_t i = 0; i != nc; ++i)
    {
        std::vector<Load> del, pick;
        for (size_t d = 0; d != dims; ++d)
        {
            del.emplace_back(delivery ? delivery[i * dims + d] : 0);
            pick.emplace_back(pickup ? pickup[i * dims + d] : 0);
        }

        clients.emplace_back(nd + i,
                             del,
                             pick,
                             Duration(clientData[3 * i + 0]),
                             Duration(clientData[3 * i + 1]),
                             Duration(clientData[3 * i + 2]));
    }

    std::vector<VehicleType> vehTypes;
    for (size_t t = 0; t != static_cast<size_t>(numVehicleTypes); ++t)
    {
        auto const *f = vehicleTypes + t * PV_VT_FIELDS;
        std::vector<Load> cap;
        for (size_t d = 0; d != dims; ++d)
            cap.emplace_back(capacity[t * dims + d]);

        vehTypes.emplace_back(static_cast<size_t>(f[0]),
                              cap,
                              static_cast<size_t>(f[1]),
                              static_cast<size_t>(f[2]),
                              Cost(f[3]),
                              Duration(f[4]),
                              Duration(f[5]),
                              Duration(f[6]),
                              Distance(f[7]),
                              Cost(f[8]),
                              Cost(f[9]));
    }

    std::vector<Distance> distValues;
    std::vector<Duration> durValues;
    distValues.reserve(nl * nl);
    durValues.reserve(nl * nl);
    for (size_t i = 0; i != nl * nl; ++i)
    {
        distValues.emplace_back(dist[i]);
        durValues.emplace_back(dur[i]);
    }

    std::vector<Matrix<Distance>> distMats;
    std::vector<Matrix<Duration>> durMats;
    distMats.emplace_back(std::move(distValues), nl, nl);
    durMats.emplace_back(std::move(durValues), nl, nl);

    auto *inst = new PvInstance();
    inst->data = std::make_unique<ProblemData>(std::move(locations),
                                               std::move(clients),
                                               std::move(depots),
                                               std::move(vehTypes),
                                               std::move(distMats),
                                               std::move(durMats));
    return inst;
}
catch (std::exception const &e)
{
    lastError = e.what();
    return nullptr;
}
catch (...)
{
    lastError = "unknown error";
    return nullptr;
}

void pv_instance_free(PvInstance *inst) { delete inst; }

PvResult *pv_solve(PvInstance const *inst, PvSolveOptions const *opts)
try
{
    using Clock = std::chrono::steady_clock;
    auto const start = Clock::now();
    auto const elapsed = [&]
    { return std::chrono::duration<double>(Clock::now() - start).count(); };

    auto const &data = *inst->data;

    // pyvrp.solve(): rng, neighbours, perturbation, local search, operators.
    Engine engine(data, opts->seed);
    engine.addDefaultOperators();
    PenaltyManager pm(data);

    // Initial solution: random, then an exhaustive search at max penalties.
    Solution random(data, engine.rng);
    SolutionPtr const init
        = engine.search(random, pm.maxCostEvaluator(), /*exhaustive=*/true);

    // IteratedLocalSearch.run() with default IteratedLocalSearchParams.
    size_t const numItersNoImprovement = 150'000;
    size_t const historyLength = 300;
    bool const exhaustiveOnBest = true;

    RingBuffer history(historyLength);
    SolutionPtr best = init;
    SolutionPtr curr = init;
    int64_t iters = 0;
    size_t itersNoImprovement = 0;
    auto costEval = pm.costEvaluator();
    auto const maxCost = std::numeric_limits<int64_t>::max();

    bool cancelled = false;
    while (true)
    {
        // Stopping criteria are checked before every iteration, like
        // `while not stop(cost_eval.cost(best))` (MaxIterations/MaxRuntime).
        if (opts->maxIterations >= 0 && iters >= opts->maxIterations)
            break;
        if (opts->maxSeconds > 0 && elapsed() > opts->maxSeconds)
            break;
        if (cancelled)
            break;

        iters++;
        if (itersNoImprovement == numItersNoImprovement)
        {
            history.clear();
            curr = best;
            itersNoImprovement = 0;
        }

        costEval = pm.costEvaluator();
        auto cand = engine.search(*curr, costEval, /*exhaustive=*/false);
        pm.registerSolution(*cand);
        itersNoImprovement++;

        bool newBest = false;
        if (costEval.cost(*cand) < costEval.cost(*best))
        {
            best = cand;
            itersNoImprovement = 0;
            newBest = true;

            if (exhaustiveOnBest)
            {
                cand = engine.search(*cand, costEval, /*exhaustive=*/true);
                if (cand->isFeasible())
                    best = cand;
            }
        }

        auto candCost = costEval.penalisedCost(*cand);
        auto currCost = costEval.penalisedCost(*curr);

        // Late-acceptance hill climbing (Burke and Bykov, 2017).
        auto lateCost = costEval.penalisedCost(*init);
        auto const late = history.peek();
        if (late)
            lateCost = costEval.penalisedCost(*late);

        if (candCost < lateCost || candCost < currCost)
        {
            curr = cand;
            currCost = candCost;
        }

        if (currCost < lateCost || !late)
            history.append(curr);
        else
            history.skip();

        if (opts->trace && opts->maxIterations >= 0)
        {
            auto *row = opts->trace + 6 * (iters - 1);
            row[0] = costEval.penalisedCost(*curr).get();
            row[1] = curr->isFeasible();
            row[2] = costEval.penalisedCost(*cand).get();
            row[3] = cand->isFeasible();
            row[4] = costEval.penalisedCost(*best).get();
            row[5] = best->isFeasible();
        }

        if (opts->progress
            && (newBest
                || (opts->progressEvery > 0 && iters % opts->progressEvery == 0)))
            cancelled = opts->progress(iters,
                                       best->isFeasible()
                                           ? costEval.penalisedCost(*best).get()
                                           : maxCost,
                                       elapsed(),
                                       opts->progressUser)
                        != 0;
    }

    auto *res = new PvResult();
    res->iterations = iters;
    res->runtime = elapsed();
    res->feasible = best->isFeasible();
    res->distance = best->distance().get();

    // Result.cost(): cost under zero penalties, inf if infeasible.
    CostEvaluator zero(std::vector<double>(data.numLoadDimensions(), 0.0), 0, 0);
    res->cost = best->isFeasible() ? zero.penalisedCost(*best).get() : maxCost;

    for (auto const &route : best->routes())
    {
        std::vector<int32_t> visits;
        for (auto const &activity : route)
            if (activity.isClient())
                visits.push_back(static_cast<int32_t>(activity.idx()));

        res->routes.push_back(std::move(visits));
        res->vehicleTypes.push_back(static_cast<int32_t>(route.vehicleType()));
    }

    return res;
}
catch (std::exception const &e)
{
    lastError = e.what();
    return nullptr;
}
catch (...)
{
    lastError = "unknown error";
    return nullptr;
}

PvResult *pv_solve_simple(PvInstance const *inst,
                          uint32_t seed,
                          int64_t maxIterations,
                          double maxSeconds,
                          int64_t *trace)
{
    PvSolveOptions opts{};
    opts.seed = seed;
    opts.maxIterations = maxIterations;
    opts.maxSeconds = maxSeconds;
    opts.trace = trace;
    return pv_solve(inst, &opts);
}

void pv_result_free(PvResult *res) { delete res; }
int32_t pv_result_feasible(PvResult const *res) { return res->feasible; }
int64_t pv_result_cost(PvResult const *res) { return res->cost; }
int64_t pv_result_distance(PvResult const *res) { return res->distance; }
int64_t pv_result_iterations(PvResult const *res) { return res->iterations; }
double pv_result_runtime(PvResult const *res) { return res->runtime; }

int32_t pv_result_num_routes(PvResult const *res)
{
    return static_cast<int32_t>(res->routes.size());
}

int32_t pv_result_route_length(PvResult const *res, int32_t route)
{
    return static_cast<int32_t>(res->routes.at(route).size());
}

int32_t pv_result_route(PvResult const *res, int32_t route, int32_t *out)
{
    auto const &visits = res->routes.at(route);
    std::copy(visits.begin(), visits.end(), out);
    return static_cast<int32_t>(visits.size());
}

int32_t pv_result_route_vehicle_type(PvResult const *res, int32_t route)
{
    return res->vehicleTypes.at(route);
}

char const *pv_last_error(void) { return lastError.c_str(); }
}  // extern "C"
