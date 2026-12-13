# Provenance of the latency engine

`llrp_fast.cpp` and `poolsp.hpp` are copied **unchanged** from
https://github.com/MicheleCedolin/Latency-Location-Routing-Problem (directory `cpp/src`, commit
`cabfde8a66af8caad9017712738ad077239c92c8`), the GRASP + RVND solver of the latency location-routing problem
(MIT licence, same author as this repository).

| File | SHA-256 |
|---|---|
| `llrp_fast.cpp` | `d74a5e2b9555030363a8daddc7cb7de5bb181844398278dd9c8e42894d072d4b` |
| `poolsp.hpp` | `4b8913965084483c4b5c1081a24efe7abbc5eedd6b45b651146957f154875cc3` |

`latency_cli.cpp` is new: it compiles the original `main` under another name (`-Dmain=llrp_cli_main`) and exposes it to
JavaScript as `latency_run("<command line>")`, so that the browser runs exactly the code of the command-line solver.
CI checks the hashes above.
