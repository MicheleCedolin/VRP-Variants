// Minimal stand-in for <spdlog/spdlog.h>.
//
// PyVRP's pyvrp/cpp/logging.h only needs the SPDLOG_LEVEL_* constants when all
// logging is compiled out (we build with -DPYVRP_LOG_LEVEL=6, i.e. OFF), so the
// real spdlog is not needed for the browser build. Values match spdlog's.
#ifndef VRPVARIANTS_SPDLOG_STUB_H
#define VRPVARIANTS_SPDLOG_STUB_H

#define SPDLOG_LEVEL_TRACE 0
#define SPDLOG_LEVEL_DEBUG 1
#define SPDLOG_LEVEL_INFO 2
#define SPDLOG_LEVEL_WARN 3
#define SPDLOG_LEVEL_ERROR 4
#define SPDLOG_LEVEL_CRITICAL 5
#define SPDLOG_LEVEL_OFF 6

#endif
