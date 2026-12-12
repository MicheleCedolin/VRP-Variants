// Native reference run of the smoke test: prints the values the WebAssembly build must reproduce.
#include <cstdint>
#include <cstdio>

extern "C"
{
    int32_t pyvrp_smoke_distance();
    int32_t pyvrp_smoke_num_routes();
    int32_t pyvrp_smoke_feasible();
    int32_t pyvrp_smoke_neighbour_count();
    int32_t pyvrp_smoke_rng_first(uint32_t seed);
}

int main()
{
    std::printf("{\"distance\":%d,\"numRoutes\":%d,\"feasible\":%d,\"neighbourCount\":%d,\"rngFirstSeed1\":%d,\"rngFirstSeed42\":%d}\n",
                pyvrp_smoke_distance(),
                pyvrp_smoke_num_routes(),
                pyvrp_smoke_feasible(),
                pyvrp_smoke_neighbour_count(),
                pyvrp_smoke_rng_first(1),
                pyvrp_smoke_rng_first(42));
    return 0;
}
