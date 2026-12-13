// Entry point of the WebAssembly build of the latency engine: the command line of the original solver
// (`--instance /instance.inst --seed 1 ...`) is passed as one string; output files go to the in-memory file system.
// llrp_fast.cpp is compiled with -Dmain=llrp_cli_main, so it is the unchanged command-line program.
#include <cstdlib>
#include <sstream>
#include <string>
#include <vector>

int llrp_cli_main(int argc, char **argv);

extern "C" int latency_run(const char *line) {
    std::vector<std::string> args;
    args.push_back("llrp_fast");
    std::istringstream in(line ? line : "");
    for (std::string tok; in >> tok;) args.push_back(tok);
    std::vector<char *> argv;
    for (std::string &a : args) argv.push_back(&a[0]);
    argv.push_back(nullptr);
    return llrp_cli_main(static_cast<int>(args.size()), argv.data());
}
