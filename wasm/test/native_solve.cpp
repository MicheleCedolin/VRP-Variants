// Native driver for the engine C API: reads an instance in the plain-text
// format written by scripts/export_instance.py, solves it, prints JSON.
//
//   native_solve <instance.txt> <seed> <maxIterations> [trace.csv] [sliced] [checkpoints=N1,N2,...]
// With "sliced" the solve runs through the session API in slices of 37
// iterations; the result must equal the single-call result.
// With "checkpoints=" (always the last argument) the solve runs through the session API and the output gets
// "checkpoints": for each listed iteration count (at most maxIterations) the best cost so far, whether it is
// feasible, and the seconds spent until then. The search does not depend on the iteration limit, so the best cost at
// checkpoint k equals the result of a run with maxIterations = k and the same seed (tested). No trace file then.
#include "../src/pyvrp_engine.h"

#include <cstdint>
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

int main(int argc, char **argv)
{
    if (argc < 4)
    {
        std::fprintf(stderr, "usage: %s instance.txt seed maxIters [trace.csv]\n",
                     argv[0]);
        return 2;
    }

    std::vector<int64_t> checkpoints;
    if (argc > 4 && std::string(argv[argc - 1]).rfind("checkpoints=", 0) == 0)
    {
        std::istringstream list(std::string(argv[argc - 1]).substr(12));
        std::string item;
        while (std::getline(list, item, ','))
        {
            auto const v = std::strtoll(item.c_str(), nullptr, 10);
            if (v <= 0)
            {
                std::fprintf(stderr, "bad checkpoint: %s\n", item.c_str());
                return 2;
            }
            checkpoints.push_back(v);
        }
        std::sort(checkpoints.begin(), checkpoints.end());
        checkpoints.erase(std::unique(checkpoints.begin(), checkpoints.end()), checkpoints.end());
        --argc;
    }

    std::ifstream in(argv[1]);
    if (!in)
    {
        std::fprintf(stderr, "cannot open %s\n", argv[1]);
        return 2;
    }

    // First line: nd nc dims nvt [ns [nx [nvx]]]; ns (number of shipments) is optional and 0 when missing; nx is the
    // number of extra fields after the pickups of every client (0, or PV_CL_EXTRA: prize, required, release time, group, position in the group);
    // nvx is the number of extra fields after the capacity of every vehicle type (0, or PV_VTX_FIELDS: maximum
    // number of reloads, reload depots, routing profile); with profiles the file holds one distance and one duration
    // matrix per profile
    int64_t nd, nc, dims, nvt, ns = 0, nx = 0, nvx = 0;
    {
        std::string first;
        std::getline(in, first);
        std::istringstream head(first);
        head >> nd >> nc >> dims >> nvt;
        if (!(head >> ns))
            ns = 0;
        if (!(head >> nx))
            nx = 0;
        if (!(head >> nvx))
            nvx = 0;
        if ((nx != 0 && nx != PV_CL_EXTRA) || (nvx != 0 && nvx != PV_VTX_FIELDS))
        {
            std::fprintf(stderr, "unsupported number of extra fields: %lld %lld\n", static_cast<long long>(nx),
                         static_cast<long long>(nvx));
            return 2;
        }
    }
    auto const nl = nd + nc + 2 * ns;

    std::vector<int64_t> x(nl), y(nl), depot(3 * nd), client(3 * nc);
    std::vector<int64_t> del(nc * dims), pick(nc * dims), extra(nc * nx);
    std::vector<int64_t> vt(nvt * PV_VT_FIELDS), cap(nvt * dims), vx(nvt * nvx);

    for (int64_t i = 0; i != nl; ++i)
        in >> x[i] >> y[i];
    for (int64_t i = 0; i != nd; ++i)
        in >> depot[3 * i] >> depot[3 * i + 1] >> depot[3 * i + 2];
    for (int64_t i = 0; i != nc; ++i)
    {
        in >> client[3 * i] >> client[3 * i + 1] >> client[3 * i + 2];
        for (int64_t d = 0; d != dims; ++d)
            in >> del[i * dims + d];
        for (int64_t d = 0; d != dims; ++d)
            in >> pick[i * dims + d];
        for (int64_t k = 0; k != nx; ++k)
            in >> extra[i * nx + k];
    }
    for (int64_t t = 0; t != nvt; ++t)
    {
        for (int k = 0; k != PV_VT_FIELDS; ++k)
            in >> vt[t * PV_VT_FIELDS + k];
        for (int64_t d = 0; d != dims; ++d)
            in >> cap[t * dims + d];
        for (int64_t k = 0; k != nvx; ++k)
            in >> vx[t * nvx + k];
    }
    std::vector<int64_t> ship(ns * (8 + dims));
    for (auto &v : ship)
        in >> v;

    // one distance and one duration matrix per routing profile (the largest profile of a vehicle type plus one)
    int64_t numProfiles = 1;
    for (int64_t t = 0; t != nvt && nvx; ++t)
        numProfiles = std::max(numProfiles, vx[t * nvx + 2] + 1);
    std::vector<int64_t> dist(numProfiles * nl * nl), dur(numProfiles * nl * nl);
    for (auto &v : dist)
        in >> v;
    for (auto &v : dur)
        in >> v;

    if (!in)
    {
        std::fprintf(stderr, "malformed instance file\n");
        return 2;
    }

    auto *inst = pv_instance_create_x(nd, nc, ns, nl, dims, x.data(), y.data(),
                                      depot.data(), client.data(), del.data(),
                                      pick.data(), nx ? extra.data() : nullptr, ship.data(), nvt, vt.data(),
                                      nvx ? vx.data() : nullptr, cap.data(), dist.data(), dur.data());
    if (!inst)
    {
        std::fprintf(stderr, "instance error: %s\n", pv_last_error());
        return 1;
    }

    PvSolveOptions opts{};
    opts.seed = static_cast<uint32_t>(std::strtoul(argv[2], nullptr, 10));
    opts.maxIterations = std::strtoll(argv[3], nullptr, 10);
    opts.maxSeconds = 0;

    std::vector<int64_t> trace;
    if (argc > 4 && std::string(argv[4]) != "-" && opts.maxIterations > 0)
    {
        trace.assign(6 * opts.maxIterations, 0);
        opts.trace = trace.data();
    }

    struct Checkpoint
    {
        int64_t iterations;
        int32_t feasible;
        int64_t cost;
        double seconds;
    };
    std::vector<Checkpoint> reached;

    PvResult *res = nullptr;
    if (!checkpoints.empty())
    {
        if (argc > 4 && std::string(argv[4]) != "-")
        {
            std::fprintf(stderr, "checkpoints and a trace file cannot be combined\n");
            return 2;
        }
        auto *session = pv_session_create(inst, opts.seed);
        if (!session)
        {
            std::fprintf(stderr, "session error: %s\n", pv_last_error());
            return 1;
        }
        int64_t done = 0;
        auto advance = [&](int64_t target) {
            while (done < target)
            {
                auto const step = pv_session_step(session, target - done, 0);
                if (step < 0)
                {
                    std::fprintf(stderr, "step error: %s\n", pv_last_error());
                    std::exit(1);
                }
                if (step == 0)
                    break;
                done += step;
            }
        };
        for (auto const cp : checkpoints)
        {
            if (cp > opts.maxIterations)
                break;
            advance(cp);
            reached.push_back({done, pv_session_best_feasible(session), pv_session_best_cost(session),
                               pv_session_runtime(session)});
        }
        advance(opts.maxIterations);
        res = pv_session_result(session);
        pv_session_free(session);
    }
    else if (argc > 5 && std::string(argv[5]) == "sliced")
    {
        auto *session = pv_session_create(inst, opts.seed);
        if (!session)
        {
            std::fprintf(stderr, "session error: %s\n", pv_last_error());
            return 1;
        }
        int64_t left = opts.maxIterations;
        while (left > 0)
        {
            auto const done = pv_session_step(session, left < 37 ? left : 37, 0);
            if (done < 0)
            {
                std::fprintf(stderr, "step error: %s\n", pv_last_error());
                return 1;
            }
            left -= done;
        }
        res = pv_session_result(session);
        pv_session_free(session);
    }
    else
        res = pv_solve(inst, &opts);

    if (!res)
    {
        std::fprintf(stderr, "solve error: %s\n", pv_last_error());
        return 1;
    }

    if (argc > 4 && std::string(argv[4]) != "-")
    {
        std::ofstream out(argv[4]);
        out << "curr_cost,curr_feas,cand_cost,cand_feas,best_cost,best_feas\n";
        for (int64_t i = 0; i != opts.maxIterations; ++i)
        {
            for (int k = 0; k != 6; ++k)
                out << trace[6 * i + k] << (k == 5 ? '\n' : ',');
        }
    }

    std::printf("{\"feasible\":%d,\"cost\":%lld,\"distance\":%lld,"
                "\"iterations\":%lld,\"runtime\":%.6f,",
                pv_result_feasible(res),
                static_cast<long long>(pv_result_cost(res)),
                static_cast<long long>(pv_result_distance(res)),
                static_cast<long long>(pv_result_iterations(res)),
                pv_result_runtime(res));
    if (!checkpoints.empty())
    {
        std::printf("\"checkpoints\":[");
        for (size_t k = 0; k != reached.size(); ++k)
            std::printf("%s{\"iterations\":%lld,\"feasible\":%d,\"cost\":%lld,\"runtime\":%.6f}", k ? "," : "",
                        static_cast<long long>(reached[k].iterations), reached[k].feasible,
                        static_cast<long long>(reached[k].cost), reached[k].seconds);
        std::printf("],");
    }
    std::printf("\"routes\":[");

    for (int32_t r = 0; r != pv_result_num_routes(res); ++r)
    {
        std::vector<int32_t> visits(pv_result_route_length(res, r));
        pv_result_route(res, r, visits.data());
        std::printf("%s[", r ? "," : "");
        for (size_t i = 0; i != visits.size(); ++i)
            std::printf("%s%d", i ? "," : "", visits[i]);
        std::printf("]");
    }
    std::printf("]}\n");

    pv_result_free(res);
    pv_instance_free(inst);
    return 0;
}
