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
#include <functional>
#include <limits>
#include <memory>
#include <optional>
#include <stdexcept>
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

// A running solve (pyvrp.solve + IteratedLocalSearch state). It can be advanced in
// slices with step(), which lets a host (a Web Worker) interleave solving with its
// own event loop, read progress and stop at any time, without callbacks.
struct PvSession
{
    using Clock = std::chrono::steady_clock;

    ProblemData const &data;
    Engine engine;
    PenaltyManager pm;
    CostEvaluator costEval;
    SolutionPtr init, best, curr;
    RingBuffer history;
    int64_t iters = 0;
    size_t itersNoImprovement = 0;
    double setupSeconds = 0;
    double loopSeconds = 0;

    int64_t *trace = nullptr;  // optional, see PvSolveOptions
    int64_t traceCapacity = 0;
    // Called after every iteration; return true to stop the current step().
    std::function<bool(int64_t iteration, bool newBest)> hook;

    // IteratedLocalSearchParams defaults.
    static constexpr size_t numItersNoImprovement = 150'000;
    static constexpr size_t historyLength = 300;
    static constexpr bool exhaustiveOnBest = true;

    PvSession(ProblemData const &data, uint32_t seed)
        : data(data),
          engine(data, seed),
          pm(data),
          costEval(pm.costEvaluator()),
          history(historyLength)
    {
        auto const start = Clock::now();
        engine.addDefaultOperators();

        // Initial solution: random, then an exhaustive search at max penalties.
        Solution random(data, engine.rng);
        init = engine.search(random, pm.maxCostEvaluator(), /*exhaustive=*/true);
        best = init;
        curr = init;
        setupSeconds = secondsSince(start);
    }

    static double secondsSince(Clock::time_point start)
    {
        return std::chrono::duration<double>(Clock::now() - start).count();
    }

    // Runs up to maxIterations iterations (< 0: no limit) and for at most
    // maxSeconds of wall time in this call (<= 0: no limit). Returns the number
    // of iterations done. Stopping is checked before every iteration, like
    // `while not stop(...)` in IteratedLocalSearch.run().
    int64_t step(int64_t maxIterations, double maxSeconds)
    {
        auto const start = Clock::now();
        int64_t done = 0;

        while (true)
        {
            if (maxIterations >= 0 && done >= maxIterations)
                break;
            if (maxSeconds > 0 && secondsSince(start) > maxSeconds)
                break;

            iters++;
            done++;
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

            if (trace && iters <= traceCapacity)
            {
                auto *row = trace + 6 * (iters - 1);
                row[0] = costEval.penalisedCost(*curr).get();
                row[1] = curr->isFeasible();
                row[2] = costEval.penalisedCost(*cand).get();
                row[3] = cand->isFeasible();
                row[4] = costEval.penalisedCost(*best).get();
                row[5] = best->isFeasible();
            }

            if (hook && hook(iters, newBest))
                break;
        }

        loopSeconds += secondsSince(start);
        return done;
    }

    // Cost of the best solution under zero penalties (Result.cost()); INT64_MAX
    // if it is infeasible.
    int64_t bestCost() const
    {
        if (!best->isFeasible())
            return std::numeric_limits<int64_t>::max();

        CostEvaluator zero(std::vector<double>(data.numLoadDimensions(), 0.0), 0, 0);
        return zero.penalisedCost(*best).get();
    }

    PvResult *makeResult() const
    {
        auto *res = new PvResult();
        res->iterations = iters;
        res->runtime = setupSeconds + loopSeconds;
        res->feasible = best->isFeasible();
        res->distance = best->distance().get();
        res->cost = bestCost();

        // Visits are numbered like the locations after the depots: client c is c; the pickup of shipment s is
        // numClients + 2 s and its delivery numClients + 2 s + 1 (see pyvrp_engine.h).
        auto const numClients = static_cast<int32_t>(data.numClients());
        for (auto const &route : best->routes())
        {
            std::vector<int32_t> visits;
            size_t pos = 0;
            for (auto const &activity : route)
            {
                auto const idx = static_cast<int32_t>(activity.idx());
                if (activity.isClient())
                    visits.push_back(idx);
                else if (activity.isPickup())
                    visits.push_back(numClients + 2 * idx);
                else if (activity.isDelivery())
                    visits.push_back(numClients + 2 * idx + 1);
                else if (activity.isDepot() && pos != 0 && pos + 1 != route.schedule().size())
                    visits.push_back(-1 - idx);  // a depot in the middle of the route: reload (see the header)

                ++pos;
            }

            res->routes.push_back(std::move(visits));
            res->vehicleTypes.push_back(static_cast<int32_t>(route.vehicleType()));
        }

        return res;
    }
};

namespace
{
// Shared by pv_instance_create (no shipments) and pv_instance_create_pd.
PvInstance *buildInstance(int32_t numDepots,
                          int32_t numClients,
                          int32_t numShipments,
                          int32_t numLocations,
                          int32_t numDims,
                          int64_t const *x,
                          int64_t const *y,
                          int64_t const *depotData,
                          int64_t const *clientData,
                          int64_t const *delivery,
                          int64_t const *pickup,
                          int64_t const *clientExtra,
                          int64_t const *shipmentData,
                          int32_t numVehicleTypes,
                          int64_t const *vehicleTypes,
                          int64_t const *vehicleExtra,
                          int64_t const *capacity,
                          int64_t const *dist,
                          int64_t const *dur)
{
    size_t const nd = numDepots, nc = numClients, nl = numLocations;
    size_t const dims = numDims;
    if (nl < nd + nc)
        throw std::invalid_argument("numLocations < numDepots + numClients");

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
    constexpr size_t unset = std::numeric_limits<size_t>::max();
    std::vector<std::vector<size_t>> groupMembers;  // clients of every group, in the order of their position
    for (size_t i = 0; i != nc; ++i)
    {
        std::vector<Load> del, pick;
        for (size_t d = 0; d != dims; ++d)
        {
            del.emplace_back(delivery ? delivery[i * dims + d] : 0);
            pick.emplace_back(pickup ? pickup[i * dims + d] : 0);
        }

        // Optional clients (prize = cost of not visiting, required = 0) and release times (see PV_CL_EXTRA).
        Cost const prize = clientExtra ? Cost(clientExtra[PV_CL_EXTRA * i + 0]) : Cost(0);
        bool const required = clientExtra ? clientExtra[PV_CL_EXTRA * i + 1] != 0 : true;
        Duration const release = clientExtra ? Duration(clientExtra[PV_CL_EXTRA * i + 2]) : Duration(0);

        // Mutually exclusive client groups (GVRP): the group of the client, or -1.
        std::optional<size_t> group;
        if (clientExtra && clientExtra[PV_CL_EXTRA * i + 3] >= 0)
        {
            group = static_cast<size_t>(clientExtra[PV_CL_EXTRA * i + 3]);
            if (*group >= nc)
                throw std::invalid_argument("client group index out of range");
            auto const pos = static_cast<size_t>(clientExtra[PV_CL_EXTRA * i + 4]);
            if (pos >= nc)
                throw std::invalid_argument("client group position out of range");
            if (groupMembers.size() <= *group)
                groupMembers.resize(*group + 1);
            if (groupMembers[*group].size() <= pos)
                groupMembers[*group].resize(pos + 1, unset);
            if (groupMembers[*group][pos] != unset)
                throw std::invalid_argument("two clients at the same position of a group");
            groupMembers[*group][pos] = i;
        }

        clients.emplace_back(nd + i,
                             del,
                             pick,
                             Duration(clientData[3 * i + 0]),
                             Duration(clientData[3 * i + 1]),
                             Duration(clientData[3 * i + 2]),
                             release,
                             prize,
                             required,
                             group);
    }

    // PyVRP's reader makes every group required (exactly one of its clients is visited).
    std::vector<ClientGroup> groups;
    for (auto &members : groupMembers)
    {
        for (auto const client : members)
            if (client == unset)
                throw std::invalid_argument("a client group has a gap in its positions");
        groups.emplace_back(std::move(members), true);
    }

    std::vector<VehicleType> vehTypes;
    size_t numProfiles = 1;
    for (size_t t = 0; t != static_cast<size_t>(numVehicleTypes); ++t)
    {
        auto const *f = vehicleTypes + t * PV_VT_FIELDS;
        std::vector<Load> cap;
        for (size_t d = 0; d != dims; ++d)
            cap.emplace_back(capacity[t * dims + d]);

        // Reloading at depots and the routing profile (see PV_VTX_FIELDS): the vehicle may return to these depots in
        // the middle of a route, and drives on the matrices of its profile.
        std::vector<size_t> reloadDepots;
        size_t maxReloads = std::numeric_limits<size_t>::max();
        size_t profile = 0;
        if (vehicleExtra)
        {
            auto const *g = vehicleExtra + t * PV_VTX_FIELDS;
            if (g[0] != std::numeric_limits<int64_t>::max())
                maxReloads = static_cast<size_t>(g[0]);

            for (size_t d = 0; d != nd && d != 63; ++d)
                if ((g[1] >> d) & 1)
                    reloadDepots.push_back(d);

            if (g[2] < 0)
                throw std::invalid_argument("negative routing profile");
            profile = static_cast<size_t>(g[2]);
            numProfiles = std::max(numProfiles, profile + 1);
        }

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
                              Cost(f[9]),
                              profile,
                              std::nullopt,  // start late
                              std::vector<Load>{},
                              reloadDepots,
                              maxReloads);
    }

    // One pair of matrices per routing profile, one after the other in `dist` and `dur`.
    std::vector<Matrix<Distance>> distMats;
    std::vector<Matrix<Duration>> durMats;
    for (size_t p = 0; p != numProfiles; ++p)
    {
        std::vector<Distance> distValues;
        std::vector<Duration> durValues;
        distValues.reserve(nl * nl);
        durValues.reserve(nl * nl);
        for (size_t i = p * nl * nl; i != (p + 1) * nl * nl; ++i)
        {
            distValues.emplace_back(dist[i]);
            durValues.emplace_back(dur[i]);
        }

        distMats.emplace_back(std::move(distValues), nl, nl);
        durMats.emplace_back(std::move(durValues), nl, nl);
    }

    // Shipments (pickup and delivery pairs). shipmentData: numShipments * (8 + numDims) values,
    // pickupLocation, deliveryLocation, pickup tw early/late/service, delivery tw early/late/service, amount.
    // Their locations come after the clients (location index >= numDepots + numClients).
    std::vector<Shipment> shipments;
    size_t const sw = 8 + dims;
    for (size_t i = 0; i != static_cast<size_t>(numShipments); ++i)
    {
        auto const *f = shipmentData + i * sw;
        if (f[0] < static_cast<int64_t>(nd + nc) || f[1] < static_cast<int64_t>(nd + nc)
            || f[0] >= static_cast<int64_t>(nl) || f[1] >= static_cast<int64_t>(nl))
            throw std::invalid_argument("shipment location out of range");
        std::vector<Load> amount;
        for (size_t d = 0; d != dims; ++d)
            amount.emplace_back(f[8 + d]);
        shipments.emplace_back(static_cast<size_t>(f[0]),
                               static_cast<size_t>(f[1]),
                               Duration(f[2]),
                               Duration(f[3]),
                               Duration(f[4]),
                               Duration(f[5]),
                               Duration(f[6]),
                               Duration(f[7]),
                               std::move(amount));
    }

    auto *inst = new PvInstance();
    inst->data = std::make_unique<ProblemData>(std::move(locations),
                                               std::move(clients),
                                               std::move(depots),
                                               std::move(vehTypes),
                                               std::move(distMats),
                                               std::move(durMats),
                                               std::move(groups),
                                               std::move(shipments));
    return inst;
}
}  // namespace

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
    return buildInstance(numDepots, numClients, 0, numDepots + numClients, numDims, x, y, depotData, clientData,
                         delivery, pickup, nullptr, nullptr, numVehicleTypes, vehicleTypes, nullptr, capacity, dist,
                         dur);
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

PvInstance *pv_instance_create_pd(int32_t numDepots,
                                  int32_t numClients,
                                  int32_t numShipments,
                                  int32_t numLocations,
                                  int32_t numDims,
                                  int64_t const *x,
                                  int64_t const *y,
                                  int64_t const *depotData,
                                  int64_t const *clientData,
                                  int64_t const *delivery,
                                  int64_t const *pickup,
                                  int64_t const *shipmentData,
                                  int32_t numVehicleTypes,
                                  int64_t const *vehicleTypes,
                                  int64_t const *capacity,
                                  int64_t const *dist,
                                  int64_t const *dur)
try
{
    return buildInstance(numDepots, numClients, numShipments, numLocations, numDims, x, y, depotData, clientData,
                         delivery, pickup, nullptr, shipmentData, numVehicleTypes, vehicleTypes, nullptr, capacity,
                         dist, dur);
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

PvInstance *pv_instance_create_x(int32_t numDepots,
                                 int32_t numClients,
                                 int32_t numShipments,
                                 int32_t numLocations,
                                 int32_t numDims,
                                 int64_t const *x,
                                 int64_t const *y,
                                 int64_t const *depotData,
                                 int64_t const *clientData,
                                 int64_t const *delivery,
                                 int64_t const *pickup,
                                 int64_t const *clientExtra,
                                 int64_t const *shipmentData,
                                 int32_t numVehicleTypes,
                                 int64_t const *vehicleTypes,
                                 int64_t const *vehicleExtra,
                                 int64_t const *capacity,
                                 int64_t const *dist,
                                 int64_t const *dur)
try
{
    return buildInstance(numDepots, numClients, numShipments, numLocations, numDims, x, y, depotData, clientData,
                         delivery, pickup, clientExtra, shipmentData, numVehicleTypes, vehicleTypes, vehicleExtra,
                         capacity, dist, dur);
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
    PvSession session(*inst->data, opts->seed);
    session.trace = opts->trace;
    session.traceCapacity = opts->maxIterations >= 0 ? opts->maxIterations : 0;

    auto const start = PvSession::Clock::now();
    if (opts->progress)
        session.hook = [&](int64_t iteration, bool newBest)
        {
            if (!newBest
                && !(opts->progressEvery > 0
                     && iteration % opts->progressEvery == 0))
                return false;

            auto const cost
                = session.best->isFeasible()
                      ? session.costEval.penalisedCost(*session.best).get()
                      : std::numeric_limits<int64_t>::max();
            return opts->progress(iteration,
                                  cost,
                                  PvSession::secondsSince(start),
                                  opts->progressUser)
                   != 0;
        };

    session.step(opts->maxIterations, opts->maxSeconds);
    return session.makeResult();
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

PvSession *pv_session_create(PvInstance const *inst, uint32_t seed)
try
{
    return new PvSession(*inst->data, seed);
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

int64_t pv_session_step(PvSession *s, int64_t maxIterations, double maxSeconds)
try
{
    return s->step(maxIterations, maxSeconds);
}
catch (std::exception const &e)
{
    lastError = e.what();
    return -1;
}
catch (...)
{
    lastError = "unknown error";
    return -1;
}

int64_t pv_session_iterations(PvSession const *s) { return s->iters; }
int32_t pv_session_best_feasible(PvSession const *s) { return s->best->isFeasible(); }
int64_t pv_session_best_cost(PvSession const *s) { return s->bestCost(); }
double pv_session_runtime(PvSession const *s) { return s->setupSeconds + s->loopSeconds; }
PvResult *pv_session_result(PvSession const *s) { return s->makeResult(); }
void pv_session_free(PvSession *s) { delete s; }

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
