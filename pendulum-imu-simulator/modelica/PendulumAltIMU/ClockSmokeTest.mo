within PendulumAltIMU;
model ClockSmokeTest "Regression test for independent clock domains and left-limit reads"
  ExamplePendulumAltIMU10 dut(Ts=0.02,followFirmware=false,odrAccUser=104,odrGyroUser=208,phaseMag=0.003,hostFcAcc=3);
equation
  when time>=0.005 then
    assert(not dut.accValid and not dut.pressureValid,"Host startup should be invalid before first valid read");
  end when;
  when time>=0.025 then
    assert(dut.accValid and dut.gyroValid and dut.magValid and dut.pressureValid,"All host channels must have valid data");
    assert(abs(dut.tSample-0.02)<1e-8,"Encoder not on common host clock");
    assert(abs(dut.accTimestamp-2.0/104)<1e-8,"Accelerometer timestamp");
    assert(abs(dut.gyroTimestamp-4.0/208)<1e-8,"Gyroscope timestamp");
    assert(abs(dut.magTimestamp-0.0155)<1e-8,"Shifted magnetometer timestamp");
    assert(abs(dut.pressureTimestamp)<1e-8,"Coincident pressure read must use left limit");
  end when;
  when time>=0.045 then
    assert(abs(dut.pressureTimestamp-0.02)<1e-8,"Coincident pressure clock regression");
  end when;
  annotation(experiment(StartTime=0,StopTime=0.06,Interval=0.0001,Tolerance=1e-9));
end ClockSmokeTest;
