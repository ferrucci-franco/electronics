PENDULUM + ALTIMU-10 V6 — MSL CLOCKED VERSION
Open PendulumAltIMU/package.mo in OMEdit, then ExamplePendulumAltIMU10 in Diagram View.
The five native PeriodicRealClock blocks drive the four sensor partitions and a common host/encoder partition.
Open SensorChannel to see native ShiftSample, SampleVectorizedAndClocked, ADC and HoldBus. HoldBus contains an array of MSL Hold blocks.
Open HostChannel for native host sampler, packet decoder, clocked LPF and output hold. Encoder shares arduinoClock.
All previous physical parameters, ranges, filter equivalents and signal aliases remain. Phase delays now specify the first tick, rounded to 1e-6 of the period.
At coincident ticks the host samples the left limit (old sensor register). Initial register timestamp = -1; use accValid, gyroValid, magValid, pressureValid to ignore invalid placeholder samples. Host LPF starts on first valid read.
Read Documentation for physics, sensor specs and timing assumptions; README.html is an offline copy.
Run omc check.mos from the package folder to check and simulate. OMC unavailable here; compilation and graphical rendering unverified.
