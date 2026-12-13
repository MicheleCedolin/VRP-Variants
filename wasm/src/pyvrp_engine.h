// C API of the VRP-Variants engine.
//
// The engine is a faithful C++ port of the PyVRP v0.14.1 solver loop
// (pyvrp/solve.py, IteratedLocalSearch.py, PenaltyManager.py, RingBuffer.py)
// on top of the unmodified PyVRP C++ core (pyvrp::ProblemData, Solution,
// search::LocalSearch and the default operator set). All numbers are
// integers (int64), exactly as in PyVRP: scale and round your data first.
//
// Index conventions
//   * Locations are ordered: depots first (0 .. numDepots-1), then clients.
//   * Client i (0-based) sits at location numDepots + i.
//   * Routes are returned as visit indices (the start and end depot of a route are implicit): the 0-based client
//     index, or for shipments numClients + 2 s (pickup of shipment s) and numClients + 2 s + 1 (its delivery).
//     A visit to a depot in the middle of a route (the vehicle returns to reload, see PV_VTX_FIELDS) is the negative
//     number -1 - d for depot d.
#ifndef VRPV_ENGINE_H
#define VRPV_ENGINE_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct PvInstance PvInstance;
typedef struct PvResult PvResult;
typedef struct PvSession PvSession;

// Number of int64 fields per vehicle type in `vehicleTypes` (see below).
#define PV_VT_FIELDS 10
// vehicleTypes[t * PV_VT_FIELDS + k]:
//   0 numAvailable     1 startDepot     2 endDepot      3 fixedCost
//   4 twEarly          5 twLate         6 shiftDuration 7 maxDistance
//   8 unitDistanceCost 9 unitDurationCost
// Use INT64_MAX for "unbounded" (twLate, shiftDuration, maxDistance).

// Builds an instance, or returns NULL (see pv_last_error()).
//   x, y             : (numDepots + numClients) coordinates (informational)
//   depotData        : numDepots * 3  -> twEarly, twLate, serviceDuration
//   clientData       : numClients * 3 -> serviceDuration, twEarly, twLate
//   delivery, pickup : numClients * numDims loads (pickup may be NULL)
//   vehicleTypes     : numVehicleTypes * PV_VT_FIELDS
//   capacity         : numVehicleTypes * numDims
//   dist, dur        : (numDepots+numClients)^2, row-major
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
                               int64_t const *dur);

// Same, for problems with pickup and delivery pairs (shipments, PDPTW).
//   numLocations     : depots + clients + 2 * numShipments (one pickup and one delivery location per shipment,
//                      after the clients); x, y, dist and dur have numLocations (squared) entries
//   shipmentData     : numShipments * (8 + numDims) values:
//                      pickupLocation, deliveryLocation, pickup twEarly, twLate, serviceDuration,
//                      delivery twEarly, twLate, serviceDuration, amount[0 .. numDims-1]
// Shipments are required (no prize). Routes returned for such an instance number their visits like the locations
// after the depots: client c is c, the pickup of shipment s is numClients + 2 s and its delivery numClients + 2 s + 1.
// (For this numbering, put the locations of shipment s at numDepots + numClients + 2 s and + 1.)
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
                                  int64_t const *dur);

// Number of int64 fields per client in `clientExtra` of pv_instance_create_x():
//   0 prize (cost of leaving the client unvisited)   1 required (1: must be visited, 0: optional)
//   2 release time (a trip that serves the client cannot leave the depot before it)
//   3 group (-1: none; otherwise the index of a client group; the clients of a group are mutually exclusive: exactly
//     one of them is visited, as for the groups of PyVRP's reader, so a client in a group has required = 0; the groups
//     are numbered 0 .. largest index)
//   4 position of the client in its group (0, 1, ...; the order of the clients in the group is that of PyVRP's reader,
//     which the search can depend on when alternatives tie); ignored for a client without a group
// A client with required = 0 may be left out of every route; the solution cost then includes its prize
// (cost = distance + fixed vehicle costs + prizes of the clients that are not visited), as in PyVRP.
#define PV_CL_EXTRA 5

// Number of int64 fields per vehicle type in `vehicleExtra` of pv_instance_create_x():
//   0 maxReloads (INT64_MAX: unlimited)   1 reloadDepots: bit d set = the vehicle may return to depot d in the middle
//   of a route, to unload its pickups and load the deliveries of the next trip (several trips per vehicle).
//   A vehicle type with no bit set makes one trip.
//   2 profile: index of the routing profile of the vehicle type, i.e. which pair of distance and duration matrices
//   its vehicles drive on (site-dependent vehicles: a profile makes the clients it may not serve unreachable). `dist`
//   and `dur` then hold one numLocations x numLocations matrix per profile, in the order of the profile index; the
//   number of profiles is the largest profile index plus one (1 when vehicleExtra is NULL).
#define PV_VTX_FIELDS 3

// Same as pv_instance_create_pd, with per-client extras (optional clients with prizes, release times) and per-vehicle
// extras (reloading at depots).
//   clientExtra      : numClients * PV_CL_EXTRA values (NULL: every client required, no prizes, no release times)
//   vehicleExtra     : numVehicleTypes * PV_VTX_FIELDS values (NULL: one trip per vehicle, profile 0)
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
                                 int64_t const *dur);

void pv_instance_free(PvInstance *inst);

// Called every `progressEvery` iterations and whenever a new best solution is
// found. Return non-zero to stop the search early.
typedef int32_t (*pv_progress_fn)(int64_t iteration,
                                  int64_t bestCost,  // INT64_MAX if infeasible
                                  double elapsedSeconds,
                                  void *user);

typedef struct PvSolveOptions
{
    uint32_t seed;          // RNG seed (PyVRP default: 0)
    int64_t maxIterations;  // < 0: no iteration limit
    double maxSeconds;      // <= 0: no time limit
    int64_t *trace;         // optional, maxIterations * 6 int64 (see below)
    pv_progress_fn progress;
    void *progressUser;
    int64_t progressEvery;  // <= 0: only on new best
} PvSolveOptions;

// trace[6 * i + k] for iteration i (0-based), as PyVRP's Statistics.collect:
//   0 current penalised cost   1 current feasible
//   2 candidate penalised cost 3 candidate feasible
//   4 best penalised cost      5 best feasible

// Runs the PyVRP v0.14.1 solver. Returns NULL on error (pv_last_error()).
PvResult *pv_solve(PvInstance const *inst, PvSolveOptions const *opts);

// Convenience wrapper without the options struct (for the JavaScript side):
// no progress callback; `trace` may be NULL.
PvResult *pv_solve_simple(PvInstance const *inst,
                          uint32_t seed,
                          int64_t maxIterations,
                          double maxSeconds,
                          int64_t *trace);

// ---- Sessions: the same solver, advanced in slices by the host.
// Used by the browser app: a Web Worker calls pv_session_step() for ~100 ms at a
// time, reads progress between slices and can stop whenever it wants.

// Builds the search state and the initial solution (same RNG order as pv_solve).
PvSession *pv_session_create(PvInstance const *inst, uint32_t seed);

// Runs up to maxIterations iterations (< 0: no limit) and for at most maxSeconds
// of wall time in this call (<= 0: no limit). Returns the iterations done, or -1
// on error (pv_last_error()). Calling it repeatedly gives exactly the same search
// as one long call.
int64_t pv_session_step(PvSession *s, int64_t maxIterations, double maxSeconds);

int64_t pv_session_iterations(PvSession const *s);
int32_t pv_session_best_feasible(PvSession const *s);
int64_t pv_session_best_cost(PvSession const *s);  // INT64_MAX if infeasible
double pv_session_runtime(PvSession const *s);     // seconds in create + step
PvResult *pv_session_result(PvSession const *s);   // snapshot of the best solution
void pv_session_free(PvSession *s);

void pv_result_free(PvResult *res);

int32_t pv_result_feasible(PvResult const *res);
int64_t pv_result_cost(PvResult const *res);  // INT64_MAX if infeasible
int64_t pv_result_distance(PvResult const *res);
int64_t pv_result_iterations(PvResult const *res);
double pv_result_runtime(PvResult const *res);
int32_t pv_result_num_routes(PvResult const *res);
int32_t pv_result_route_length(PvResult const *res, int32_t route);
// Copies the 0-based client indices of `route` into out (length >= route_length).
int32_t pv_result_route(PvResult const *res, int32_t route, int32_t *out);
int32_t pv_result_route_vehicle_type(PvResult const *res, int32_t route);

// Message of the last failed call on this thread ("" if none).
char const *pv_last_error(void);

#ifdef __cplusplus
}
#endif

#endif  // VRPV_ENGINE_H
