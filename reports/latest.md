# wasm-build run 1

- repository commit: 38c192612523faf28d0b221c1ab3e76e2754ee12
- PyVRP: v0.14.1 (a1a9a700e104e53ba908cf81b76a3d9f7132a43c)
- job status when this step ran: failure
- gcc: g++ (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0
- emscripten: emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)
- node: n/a
- wasm bytes: n/a
- js glue bytes: n/a

## native.log (last 60 lines)
```
compile: 14s (35 translation units)
link: 1s
```

## wasm.log (last 60 lines)
```
   60 |     if (std::any_of(pickup.begin(), pickup.end(), isNegative<Load>))
      |         ^~~~~~~~~~~
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__algorithm/simd_utils.h:130:46: note: candidate function template not viable: requires single argument '__vec', but 3 arguments were provided
  130 | [[__nodiscard__]] _LIBCPP_HIDE_FROM_ABI bool __any_of(__simd_vector<_Tp, _Np> __vec) noexcept {
      |                                              ^        ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
4 errors generated.
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/VehicleType.cpp:81:14: error: no member named 'any_of' in namespace 'std'; did you mean '__any_of'?
   81 |     if (std::any_of(capacity.begin(), capacity.end(), isNegative<Load>))
      |              ^~~~~~
      |              __any_of
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__algorithm/simd_utils.h:130:46: note: '__any_of' declared here
  130 | [[__nodiscard__]] _LIBCPP_HIDE_FROM_ABI bool __any_of(__simd_vector<_Tp, _Np> __vec) noexcept {
      |                                              ^
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/VehicleType.cpp:81:9: error: no matching function for call to '__any_of'
   81 |     if (std::any_of(capacity.begin(), capacity.end(), isNegative<Load>))
      |         ^~~~~~~~~~~
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__algorithm/simd_utils.h:130:46: note: candidate function template not viable: requires single argument '__vec', but 3 arguments were provided
  130 | [[__nodiscard__]] _LIBCPP_HIDE_FROM_ABI bool __any_of(__simd_vector<_Tp, _Np> __vec) noexcept {
      |                                              ^        ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/VehicleType.cpp:105:14: error: no member named 'any_of' in namespace 'std'; did you mean '__any_of'?
  105 |     if (std::any_of(initialLoad.begin(), initialLoad.end(), isNegative<Load>))
      |              ^~~~~~
      |              __any_of
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__algorithm/simd_utils.h:130:46: note: '__any_of' declared here
  130 | [[__nodiscard__]] _LIBCPP_HIDE_FROM_ABI bool __any_of(__simd_vector<_Tp, _Np> __vec) noexcept {
      |                                              ^
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/VehicleType.cpp:105:9: error: no matching function for call to '__any_of'
  105 |     if (std::any_of(initialLoad.begin(), initialLoad.end(), isNegative<Load>))
      |         ^~~~~~~~~~~
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__algorithm/simd_utils.h:130:46: note: candidate function template not viable: requires single argument '__vec', but 3 arguments were provided
  130 | [[__nodiscard__]] _LIBCPP_HIDE_FROM_ABI bool __any_of(__simd_vector<_Tp, _Np> __vec) noexcept {
      |                                              ^        ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
4 errors generated.
In file included from /home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.cpp:1:
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.h:136:29: error: implicit instantiation of undefined template 'std::vector<pyvrp::Measure<pyvrp::MeasureType::LOAD, long long>>'
  136 |     std::vector<Load> const amount;
      |                             ^
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__fwd/vector.h:22:7: note: template is declared here
   22 | class vector;
      |       ^
In file included from /home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.cpp:1:
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.h:149:32: error: implicit instantiation of undefined template 'std::vector<pyvrp::Measure<pyvrp::MeasureType::LOAD, long long>>'
  149 |              std::vector<Load> amount = {},
      |                                ^
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__fwd/vector.h:22:7: note: template is declared here
   22 | class vector;
      |       ^
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.cpp:53:38: error: implicit instantiation of undefined template 'std::vector<pyvrp::Measure<pyvrp::MeasureType::LOAD, long long>>'
   53 |                    std::vector<Load> amount,
      |                                      ^
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__fwd/vector.h:22:7: note: template is declared here
   22 | class vector;
      |       ^
/home/runner/work/VRP-Variants/VRP-Variants/pyvrp-src/pyvrp/cpp/Shipment.cpp:81:38: error: implicit instantiation of undefined template 'std::vector<pyvrp::Measure<pyvrp::MeasureType::LOAD, long long>>'
   81 |                    std::vector<Load> amount,
      |                                      ^
/home/runner/emsdk/upstream/emscripten/cache/sysroot/include/c++/v1/__fwd/vector.h:22:7: note: template is declared here
   22 | class vector;
      |       ^
4 errors generated.
```

## smoke-test.log (last 60 lines)
```
(missing)
```
