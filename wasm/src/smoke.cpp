// Smoke test for the PyVRP v0.14.1 core (libpyvrp + libsearch) compiled to WebAssembly.
//
// Builds a 5-client CVRP, evaluates a fixed solution and computes neighbourhoods. Every value is
// an exact integer that is also produced by the native build, so CI can require native == WASM.
//
// This file is part of VRP-Variants (MIT); it only links against PyVRP (MIT, see THIRD_PARTY_NOTICES.md).
#include "ProblemData.h"
#include "RandomNumberGenerator.h"
#include "Solution.h"
#include "search/neighbourhood.h"

#include <cmath>
#include <cstdint>
#include <vector>

using namespace pyvrp;

namespace
{
struct Fixture
{
    // Depot at the origin and five clients; all pairwise distances used below are Pythagorean
    // triples (3-4-5, 5-12-13, ...), so rounding conventions cannot differ between builds.
    std::vector<std::pair<int, int>> xy = {{0, 0}, {3, 4}, {6, 8}, {6, 0}, {0, 5}, {12, 5}};

    ProblemData build() const
    {
        size_t const n = xy.size();
        std::vector<Location> locations;
        for (auto const &[x, y] : xy)
            locations.emplace_back(x, y);

        std::vector<Distance> dist(n * n);
        for (size_t i = 0; i != n; ++i)
            for (size_t j = 0; j != n; ++j)
            {
                double const dx = xy[i].first - xy[j].first;
                double const dy = xy[i].second - xy[j].second;
                dist[i * n + j] = static_cast<int64_t>(std::llround(std::hypot(dx, dy)));
            }
        std::vector<Duration> dur(dist.size());
        for (size_t k = 0; k != dist.size(); ++k)
            dur[k] = static_cast<int64_t>(dist[k].get());

        std::vector<Client> clients;
        for (size_t i = 1; i != n; ++i)
            clients.emplace_back(i, std::vector<Load>{1});  // location i, delivery of 1

        std::vector<Depot> depots;
        depots.emplace_back(0);

        // Three vehicles of capacity 3 (vehicle type: numAvailable, capacity).
        std::vector<VehicleType> vehicleTypes;
        vehicleTypes.emplace_back(3, std::vector<Load>{3});

        std::vector<Matrix<Distance>> distMats;
        distMats.emplace_back(std::vector<Distance>(dist), n, n);
        std::vector<Matrix<Duration>> durMats;
        durMats.emplace_back(std::vector<Duration>(dur), n, n);

        return ProblemData(std::move(locations),
                           std::move(clients),
                           std::move(depots),
                           std::move(vehicleTypes),
                           std::move(distMats),
                           std::move(durMats));
    }
};

Solution fixedSolution(ProblemData const &data)
{
    // Visits are client indices (0-based among the clients, which sit at locations 1-5):
    // depot-c0-c1-c2-depot = 5+5+8+6 = 24 and depot-c3-c4-depot = 5+12+13 = 30, total 54.
    return Solution(data, std::vector<std::vector<size_t>>{{0, 1, 2}, {3, 4}});
}
}  // namespace

extern "C"
{
    int32_t pyvrp_smoke_distance()
    {
        Fixture const f;
        auto const data = f.build();
        return static_cast<int32_t>(fixedSolution(data).distance().get());
    }

    int32_t pyvrp_smoke_num_routes()
    {
        Fixture const f;
        auto const data = f.build();
        return static_cast<int32_t>(fixedSolution(data).numRoutes());
    }

    int32_t pyvrp_smoke_feasible()
    {
        Fixture const f;
        auto const data = f.build();
        return fixedSolution(data).isFeasible() ? 1 : 0;
    }

    // Total number of neighbours over all clients, with at most three per client.
    int32_t pyvrp_smoke_neighbour_count()
    {
        Fixture const f;
        auto const data = f.build();
        search::NeighbourhoodParams const params(0.2, 3);
        auto const neighbours = search::computeNeighbours(data, params);
        int32_t total = 0;
        // In v0.14.1 neighbours are a map from Activity to the list of its neighbouring Activities.
        for (auto const &entry : neighbours)
            total += static_cast<int32_t>(entry.second.size());
        return total;
    }

    // First draw of PyVRP's xorshift generator for the given seed (reinterpreted as int32).
    int32_t pyvrp_smoke_rng_first(uint32_t seed)
    {
        RandomNumberGenerator rng(seed);
        return static_cast<int32_t>(rng());
    }
}
