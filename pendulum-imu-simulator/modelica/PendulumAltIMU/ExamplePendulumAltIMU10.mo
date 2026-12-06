within PendulumAltIMU;
model ExamplePendulumAltIMU10 "Instrumented pendulum — connected block diagram"
  // Based on Unditas ExampleSimplePendulum.mo. World: X right, Y up, Z out.
  // theta=0 at the bottom, positive theta towards +X.
  parameter Real L(unit="m", min=1e-6)=1 "Pendulum length" annotation(Dialog(tab="Mechanics"));
  parameter Real b(unit="N.m.s/rad", min=0)=0 "Viscous damping (0=ideal)" annotation(Dialog(tab="Mechanics"));
  parameter Real g(unit="m/s2", min=0)=9.81 annotation(Dialog(tab="Mechanics"));
  parameter Real m(unit="kg", min=1e-6)=1 annotation(Dialog(tab="Mechanics"));
  parameter Real omega0_deg=0 "Initial angular velocity [deg/s]" annotation(Dialog(tab="Mechanics"));
  parameter Real theta0_deg=45 "Initial angle [deg]" annotation(Dialog(tab="Mechanics"));
  parameter Real rIMU(unit="m", min=0)=0.20 "Sensor distance from pivot" annotation(Dialog(tab="Mounting"));
  parameter Real roll_deg=0 "Mount rotation around nominal X [deg]" annotation(Dialog(tab="Mounting"));
  parameter Real pitch_deg=0 "Mount rotation around nominal Y [deg]" annotation(Dialog(tab="Mounting"));
  parameter Real yaw_deg=0 "Mount rotation around nominal Z [deg]" annotation(Dialog(tab="Mounting"));
  parameter Real Ts(unit="s", min=1e-6)=0.02 "Arduino acquisition period" annotation(Dialog(tab="Acquisition"));
  parameter Boolean followFirmware=true "Select inertial ODR from host rate, as in Galileo firmware" annotation(Dialog(tab="Acquisition"));
  parameter Real odrAccUser(unit="Hz")=104 "Independent accelerometer ODR if followFirmware=false" annotation(Dialog(tab="Acquisition"));
  parameter Real odrGyroUser(unit="Hz")=104 "Independent gyro ODR if followFirmware=false" annotation(Dialog(tab="Acquisition"));
  parameter Real odrMag(unit="Hz")=80 "LIS3MDL normal continuous UHP ODR" annotation(Dialog(tab="Acquisition"));
  parameter Real odrPressure(unit="Hz")=50 "LPS22DF continuous ODR" annotation(Dialog(tab="Acquisition"));
  final parameter Real firmwareODR=if Ts>=0.02 then 104 else if Ts>=0.01 then 208 else 417;
  final parameter Real odrAcc=if followFirmware then firmwareODR else odrAccUser;
  final parameter Real odrGyro=if followFirmware then firmwareODR else odrGyroUser;
  final parameter Real TsAcc=1/odrAcc;
  final parameter Real TsGyro=1/odrGyro;
  final parameter Real TsMag=1/odrMag;
  final parameter Real TsPressure=1/odrPressure;
  parameter Real phaseAcc(unit="s",min=0)=0 "Delay of first sensor tick" annotation(Dialog(tab="Acquisition"));
  parameter Real phaseGyro(unit="s",min=0)=0 annotation(Dialog(tab="Acquisition"));
  parameter Real phaseMag(unit="s",min=0)=0 annotation(Dialog(tab="Acquisition"));
  parameter Real phasePressure(unit="s",min=0)=0 annotation(Dialog(tab="Acquisition"));
  parameter Boolean enableInternalFilters=true annotation(Dialog(tab="Internal filters"));
  parameter Boolean internalDigitalEquivalent=false "Optional digital equivalent at chip ODR; default continuous equivalent" annotation(Dialog(tab="Internal filters"));
  parameter Boolean accLPF2=false "CTRL1_XL.LPF2_XL_EN; reset=false" annotation(Dialog(tab="Internal filters"));
  parameter Integer accHPCF(min=0,max=7)=0 "CTRL8_XL.HPCF_XL for low-pass path" annotation(Dialog(tab="Internal filters"));
  parameter Boolean gyroLPF1=false "CTRL4_C.LPF1_SEL_G; reset=false" annotation(Dialog(tab="Internal filters"));
  parameter Integer gyroFTYPE(min=0,max=7)=0 annotation(Dialog(tab="Internal filters"));
  parameter Real gyroBandwidthOverride(unit="Hz",min=0)=0 "Measured overall bandwidth; 0=ST table" annotation(Dialog(tab="Internal filters"));
  parameter Real magBandwidth(unit="Hz",min=0)=0 "Equivalent measured -3 dB bandwidth; 0=bypass (not specified by ST)" annotation(Dialog(tab="Internal filters"));
  parameter Integer pressureAVG(min=0,max=7)=0 "CTRL_REG1.AVG code: 0=4, ..., 7=512 averages" annotation(Dialog(tab="Internal filters"));
  parameter Boolean pressureExplicitAverage=false "Alternative illustrative boxcar instead of bandwidth-equivalent LPF0" annotation(Dialog(tab="Internal filters"));
  parameter Boolean pressureLPF1=false "CTRL_REG2.EN_LPFP; reset=false" annotation(Dialog(tab="Internal filters"));
  parameter Boolean pressureLPF9=false "CTRL_REG2.LPFP_CFG: true=ODR/9, false=ODR/4" annotation(Dialog(tab="Internal filters"));
  parameter Real hostFcAcc(unit="Hz",min=0)=0 "Optional Arduino digital LPF; 0=bypass" annotation(Dialog(tab="Arduino filters"));
  parameter Real hostFcGyro(unit="Hz",min=0)=0 annotation(Dialog(tab="Arduino filters"));
  parameter Real hostFcMag(unit="Hz",min=0)=0 annotation(Dialog(tab="Arduino filters"));
  parameter Real hostFcPressure(unit="Hz",min=0)=0 annotation(Dialog(tab="Arduino filters"));
  final parameter Integer accDiv[8]={4,10,20,45,100,200,400,800};
  final parameter Real accBW=odrAcc/(if accLPF2 then accDiv[accHPCF+1] else 2);
  final parameter Real gyroBW=if gyroBandwidthOverride>0 then gyroBandwidthOverride else gyroBandwidth(odrGyro,gyroLPF1,gyroFTYPE);
  final parameter Real pressureBW=odrPressure/(if pressureLPF1 then (if pressureLPF9 then 9 else 4) else 2);
  final parameter Integer pressureN=integer(4*2^pressureAVG);
  parameter Integer encoderPPR(min=1)=1000 "Effective counts per revolution" annotation(Dialog(tab="Environment and encoder"));
  parameter Real Bworld_uT[3]={25, -20, 10} "Illustrative magnetic field, world XYZ [uT]" annotation(Dialog(tab="Environment and encoder"));
  parameter Real pPivot_hPa=1013.25 "Absolute pressure at pivot [hPa]" annotation(Dialog(tab="Environment and encoder"));
  parameter Real Tair_K(min=1)=298.15 "Isothermal air temperature [K]" annotation(Dialog(tab="Environment and encoder"));
  parameter Real Rair=287.05 "Specific gas constant [J/(kg.K)]" annotation(Dialog(tab="Environment and encoder"));

  // Selectable full scales of the actual sensors.
  parameter Integer accRange_g=2 "2,4,8,16 g" annotation(Dialog(tab="Ranges and quantization"));
  parameter Integer gyroRange_dps=250 "125,250,500,1000,2000 deg/s" annotation(Dialog(tab="Ranges and quantization"));
  parameter Integer magRange_G=4 "4,8,12,16 gauss" annotation(Dialog(tab="Ranges and quantization"));
  parameter Boolean quantize=true "Apply digital quantization" annotation(Dialog(tab="Ranges and quantization"));
  parameter Boolean enableNoise=false "Add independent reproducible sampled noise" annotation(Dialog(tab="Calibration and noise"));
  parameter Real accBias_g[3]={0,0,0} annotation(Dialog(tab="Calibration and noise"));
  parameter Real gyroBias_dps[3]={0,0,0} annotation(Dialog(tab="Calibration and noise"));
  parameter Real magBias_uT[3]={0,0,0} annotation(Dialog(tab="Calibration and noise"));
  parameter Real pressureBias_hPa=0 annotation(Dialog(tab="Calibration and noise"));
  parameter Real accGain[3]={1,1,1} annotation(Dialog(tab="Calibration and noise"));
  parameter Real gyroGain[3]={1,1,1} annotation(Dialog(tab="Calibration and noise"));
  parameter Real magGain[3]={1,1,1} annotation(Dialog(tab="Calibration and noise"));
  parameter Real pressureGain=1 annotation(Dialog(tab="Calibration and noise"));
  parameter Real gyroDrift_dps_s[3]={0,0,0} "Optional linear drift of rate bias" annotation(Dialog(tab="Calibration and noise"));
  // Illustrative RMS noise values, not a calibrated device noise model.
  parameter Real sigmaAcc_g[3]={0.001,0.001,0.001} annotation(Dialog(tab="Calibration and noise"));
  parameter Real sigmaGyro_dps[3]={0.03,0.03,0.03} annotation(Dialog(tab="Calibration and noise"));
  parameter Real sigmaMag_uT[3]={0.3,0.3,0.3} annotation(Dialog(tab="Calibration and noise"));
  parameter Real sigmaPressure_hPa=0.005 annotation(Dialog(tab="Calibration and noise"));
  parameter Integer seed(min=1,max=2147300000)=12345 annotation(Dialog(tab="Calibration and noise"));

  final parameter Real pi=Modelica.Constants.pi;
  final parameter Real d2r=pi/180;
  final parameter Real g0=9.80665 "Standard gravity for sensor units";
  final parameter Real rx=roll_deg*d2r;
  final parameter Real ry=pitch_deg*d2r;
  final parameter Real rz=yaw_deg*d2r;
  // Q maps sensor coordinates to nominal tangential/inward/normal frame.
  final parameter Real Q[3,3]=[cos(rz),-sin(rz),0;sin(rz),cos(rz),0;0,0,1]*
    [cos(ry),0,sin(ry);0,1,0;-sin(ry),0,cos(ry)]*
    [1,0,0;0,cos(rx),-sin(rx);0,sin(rx),cos(rx)];
  final parameter Real qAcc=if accRange_g==2 then 0.000061 else if accRange_g==4 then 0.000122 else if accRange_g==8 then 0.000244 else 0.000488;
  final parameter Real qGyro=0.00875*gyroRange_dps/250;
  final parameter Real qMag=100.0/(if magRange_G==4 then 6842 else if magRange_G==8 then 3421 else if magRange_G==12 then 2281 else 1711);
  final parameter Real qP=1.0/4096;

  // Original model outputs, plus continuous kinematics.
  Real theta(unit="rad");
  Real omega(unit="rad/s");
  Real alpha(unit="rad/s2");
  Real theta_deg; Real omega_deg_s; Real alpha_deg_s2;
  Real Ekin; Real Epot; Real Etot;
  Real x(unit="m"); Real y(unit="m");
  Real vx(unit="m/s"); Real vy(unit="m/s");
  Real ax(unit="m/s2"); Real ay(unit="m/s2");
  Real vTangential(unit="m/s");
  Real aTangential(unit="m/s2"); Real aCentripetal(unit="m/s2");
  Real xIMU(unit="m"); Real yIMU(unit="m");
  Real vTangentialIMU(unit="m/s");
  Real aTangentialIMU(unit="m/s2"); Real aCentripetalIMU(unit="m/s2");
  Real aIMUworld[3](each unit="m/s2");
  Real vIMUworld[3](each unit="m/s");
  Real gWorld[3](each unit="m/s2");
  Real Rbody[3,3]; Real Rimu[3,3];
  Real gIMU[3](each unit="m/s2");
  Real aIMU[3](each unit="m/s2") "Kinematic acceleration in sensor frame";
  Real fIMU[3](each unit="m/s2") "Specific force: a-g, in sensor frame";
  Real omegaIMU[3](each unit="rad/s");
  Real alphaIMU[3](each unit="rad/s2");
  // Physical sensor inputs (continuous truth, in usual engineering units).
  Real accTrue_g[3]; Real gyroTrue_dps[3]; Real magTrue_uT[3]; Real pressureTrue_hPa;
  // Continuous analog-equivalent signals, before noise and digitization.
  Real accReal_g[3]; Real gyroReal_dps[3]; Real magReal_uT[3]; Real pressureReal_hPa;
  // Sampled ideal values and digital outputs (zero-order hold).
  Real accSampleTrue_g[3]; Real gyroSampleTrue_dps[3];
  Real magSampleTrue_uT[3]; Real pressureSampleTrue_hPa;
  Real accDigital_g[3]; Real gyroDigital_dps[3];
  Real magDigital_uT[3]; Real pressureDigital_hPa;
  Integer accRaw[3]; Integer gyroRaw[3];
  Integer magRaw[3]; Integer pressureRaw;
  Real tSample(unit="s");
  Boolean accValid,gyroValid,magValid,pressureValid "True once a valid register has been read";
  Integer accUpdateCount,gyroUpdateCount,magUpdateCount,pressureUpdateCount;
  Real thetaSample_deg; Real omegaSample_dps;
  Integer encoderCount;
  Real encoder_deg;

  Real pressureLPF0Input_hPa "Optional boxcar input; timing approximation";
  Real accFiltered_g[3]; Real gyroFiltered_dps[3]; Real magFiltered_uT[3]; Real pressureFiltered_hPa;
  Real accTimestamp; Real gyroTimestamp; Real magTimestamp; Real pressureTimestamp;
  Real accAge; Real gyroAge; Real magAge; Real pressureAge;
  Real accReadAge; Real gyroReadAge; Real magReadAge; Real pressureReadAge;
  Real accHostFiltered_g[3]; Real gyroHostFiltered_dps[3]; Real magHostFiltered_uT[3]; Real pressureHostFiltered_hPa;
  final parameter Real hostAacc=discretePole(hostFcAcc,Ts);
  final parameter Real hostAgyro=discretePole(hostFcGyro,Ts);
  final parameter Real hostAmag=discretePole(hostFcMag,Ts);
  final parameter Real hostAp=discretePole(hostFcPressure,Ts);
  Modelica.Clocked.ClockSignals.Clocks.PeriodicRealClock accClock(period=TsAcc) annotation(Placement(transformation(extent={{-17,-13},{17,13}},origin={115,106})));
  Modelica.Clocked.ClockSignals.Clocks.PeriodicRealClock gyroClock(period=TsGyro) annotation(Placement(transformation(extent={{-17,-13},{17,13}},origin={115,16})));
  Modelica.Clocked.ClockSignals.Clocks.PeriodicRealClock magClock(period=TsMag) annotation(Placement(transformation(extent={{-17,-13},{17,13}},origin={115,-74})));
  Modelica.Clocked.ClockSignals.Clocks.PeriodicRealClock pressureClock(period=TsPressure) annotation(Placement(transformation(extent={{-17,-13},{17,13}},origin={115,-164})));
  Modelica.Clocked.ClockSignals.Clocks.PeriodicRealClock arduinoClock(period=Ts) annotation(Placement(transformation(extent={{-18,-12},{18,12}},origin={205,215})));
  PendulumDynamics mechanics(L=L,b=b,g=g,m=m,theta0_deg=theta0_deg,omega0_deg=omega0_deg) annotation(Placement(transformation(extent={{-44,-32},{44,32}},origin={-260,0})));
  Mounting mounting(rIMU=rIMU,g=g,Q=Q,Bworld_uT=Bworld_uT,pPivot_hPa=pPivot_hPa,Tair_K=Tair_K,Rair=Rair) annotation(Placement(transformation(extent={{-44,-135},{44,135}},origin={-125,0})));
  SensorChannel acc(n=3,Ts=TsAcc,phase=phaseAcc,fc=if enableInternalFilters then accBW else 0,digitalEquivalent=internalDigitalEquivalent,q=qAcc,lo=-accRange_g,hi=accRange_g,sigma=sigmaAcc_g,enableNoise=enableNoise,quantize=quantize,seed=seed,gain=accGain,bias=accBias_g,drift=zeros(3)) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={30,135})));
  HostChannel accHost(n=3,Ts=Ts,fc=hostFcAcc) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={205,135})));
  SensorChannel gyro(n=3,Ts=TsGyro,phase=phaseGyro,fc=if enableInternalFilters then gyroBW else 0,digitalEquivalent=internalDigitalEquivalent,q=qGyro,lo=-gyroRange_dps,hi=gyroRange_dps,sigma=sigmaGyro_dps,enableNoise=enableNoise,quantize=quantize,seed=seed+1000,gain=gyroGain,bias=gyroBias_dps,drift=gyroDrift_dps_s) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={30,45})));
  HostChannel gyroHost(n=3,Ts=Ts,fc=hostFcGyro) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={205,45})));
  SensorChannel mag(n=3,Ts=TsMag,phase=phaseMag,fc=if enableInternalFilters then magBandwidth else 0,digitalEquivalent=internalDigitalEquivalent,q=qMag,lo=-100*magRange_G,hi=100*magRange_G,sigma=sigmaMag_uT,enableNoise=enableNoise,quantize=quantize,seed=seed+2000,gain=magGain,bias=magBias_uT,drift=zeros(3)) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={30,-45})));
  HostChannel magHost(n=3,Ts=Ts,fc=hostFcMag) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={205,-45})));
  SensorChannel pressure(n=1,Ts=TsPressure,phase=phasePressure,fc=if not enableInternalFilters then 0 else if pressureExplicitAverage and not pressureLPF1 then 0 else pressureBW,digitalEquivalent=internalDigitalEquivalent,q=qP,lo=260,hi=1260,sigma={sigmaPressure_hPa},enableNoise=enableNoise,quantize=quantize,seed=seed+3000,gain={pressureGain},bias={pressureBias_hPa},drift=zeros(1),minCode=-8388608,maxCode=8388607,averageEnabled=enableInternalFilters and pressureExplicitAverage,averageN=pressureN) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={30,-135})));
  HostChannel pressureHost(n=1,Ts=Ts,fc=hostFcPressure) annotation(Placement(transformation(extent={{-50,-21},{50,21}},origin={205,-135})));
  Encoder encoder(PPR=encoderPPR,Ts=Ts) annotation(Placement(transformation(extent={{-44,-21},{44,21}},origin={-125,-215})));
  Modelica.Blocks.Interfaces.RealOutput accOut[3] annotation(Placement(transformation(extent={{-6,-6},{6,6}},origin={290,135})));
  Modelica.Blocks.Interfaces.RealOutput gyroOut[3] annotation(Placement(transformation(extent={{-6,-6},{6,6}},origin={290,45})));
  Modelica.Blocks.Interfaces.RealOutput magOut[3] annotation(Placement(transformation(extent={{-6,-6},{6,6}},origin={290,-45})));
  Modelica.Blocks.Interfaces.RealOutput pressureOut[1] annotation(Placement(transformation(extent={{-6,-6},{6,6}},origin={290,-135})));
  Modelica.Blocks.Interfaces.RealOutput encoderOut annotation(Placement(transformation(extent={{-6,-6},{6,6}},origin={290,-215})));
initial equation
  assert(L>0 and m>0 and Ts>0 and rIMU>=0,"Invalid mechanical or sampling parameters");
  assert(accRange_g==2 or accRange_g==4 or accRange_g==8 or accRange_g==16,"Invalid accelerometer range");
  assert(gyroRange_dps==125 or gyroRange_dps==250 or gyroRange_dps==500 or gyroRange_dps==1000 or gyroRange_dps==2000,"Invalid gyro range");
  assert(magRange_G==4 or magRange_G==8 or magRange_G==12 or magRange_G==16,"Invalid magnetometer range");
  assert(validInertialODR(odrAcc) and validInertialODR(odrGyro),"Unsupported high-performance ODR");
  assert(odrMag==0.625 or odrMag==1.25 or odrMag==2.5 or odrMag==5 or odrMag==10 or odrMag==20 or odrMag==40 or odrMag==80,"Only normal continuous LIS3MDL ODR supported");
  assert(odrPressure==1 or odrPressure==4 or odrPressure==10 or odrPressure==25 or odrPressure==50 or odrPressure==75 or odrPressure==100 or odrPressure==200,"Invalid LPS22DF ODR");
  assert(gyroBW>0,"Unsupported gyro LPF1 configuration; set gyroBandwidthOverride");
  assert(max({hostFcAcc,hostFcGyro,hostFcMag,hostFcPressure})<0.5/Ts,"Host filter cutoff must be below Nyquist");
equation
  connect(accClock.y,acc.clock) annotation(Line(points={{133.7,106},{139,106},{139,86},{30,86},{30,111.9}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(gyroClock.y,gyro.clock) annotation(Line(points={{133.7,16},{139,16},{139,-4},{30,-4},{30,21.9}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(magClock.y,mag.clock) annotation(Line(points={{133.7,-74},{139,-74},{139,-94},{30,-94},{30,-68.1}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(pressureClock.y,pressure.clock) annotation(Line(points={{133.7,-164},{139,-164},{139,-184},{30,-184},{30,-158.1}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(arduinoClock.y,accHost.clock) annotation(Line(points={{224.8,215},{275,215},{275,96},{205,96},{205,111.9}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(arduinoClock.y,gyroHost.clock) annotation(Line(points={{224.8,215},{275,215},{275,6},{205,6},{205,21.9}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(arduinoClock.y,magHost.clock) annotation(Line(points={{224.8,215},{275,215},{275,-84},{205,-84},{205,-68.1}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(arduinoClock.y,pressureHost.clock) annotation(Line(points={{224.8,215},{275,215},{275,-174},{205,-174},{205,-158.1}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(arduinoClock.y,encoder.clock) annotation(Line(points={{224.8,215},{275,215},{275,-252},{-125,-252},{-125,-238.1}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(mechanics.state,mounting.state) annotation(Line(points={{-211.6,0},{-173.4,0}},color={0,0,127},thickness=0.5));
  connect(mechanics.state,encoder.state) annotation(Line(points={{-211.6,0},{-195,0},{-195,-215},{-173.4,-215}},color={0,0,127},thickness=0.5));
  connect(mounting.accTrue_g,acc.u) annotation(Line(points={{-76.6,101.25},{-54,101.25},{-54,135},{-25,135}},color={0,0,127},thickness=0.5));
  connect(acc.packet,accHost.packet) annotation(Line(points={{85,135},{150,135}},color={0,0,127},thickness=0.5));
  connect(accHost.y,accOut) annotation(Line(points={{260,135},{290,135}},color={0,0,127},thickness=0.5));
  connect(mounting.gyroTrue_dps,gyro.u) annotation(Line(points={{-76.6,33.75},{-48,33.75},{-48,45},{-25,45}},color={0,0,127},thickness=0.5));
  connect(gyro.packet,gyroHost.packet) annotation(Line(points={{85,45},{150,45}},color={0,0,127},thickness=0.5));
  connect(gyroHost.y,gyroOut) annotation(Line(points={{260,45},{290,45}},color={0,0,127},thickness=0.5));
  connect(mounting.magTrue_uT,mag.u) annotation(Line(points={{-76.6,-33.75},{-42,-33.75},{-42,-45},{-25,-45}},color={0,0,127},thickness=0.5));
  connect(mag.packet,magHost.packet) annotation(Line(points={{85,-45},{150,-45}},color={0,0,127},thickness=0.5));
  connect(magHost.y,magOut) annotation(Line(points={{260,-45},{290,-45}},color={0,0,127},thickness=0.5));
  connect(mounting.pressureTrue_hPa,pressure.u) annotation(Line(points={{-76.6,-101.25},{-36,-101.25},{-36,-135},{-25,-135}},color={0,0,127},thickness=0.5));
  connect(pressure.packet,pressureHost.packet) annotation(Line(points={{85,-135},{150,-135}},color={0,0,127},thickness=0.5));
  connect(pressureHost.y,pressureOut) annotation(Line(points={{260,-135},{290,-135}},color={0,0,127},thickness=0.5));
  connect(encoder.angle_deg,encoderOut) annotation(Line(points={{-76.6,-215},{290,-215}},color={0,0,127},thickness=0.5));
  theta=mechanics.kin.theta; omega=mechanics.kin.omega; alpha=mechanics.kin.alpha;
  theta_deg=mechanics.kin.theta_deg;
  omega_deg_s=mechanics.kin.omega_deg_s;
  alpha_deg_s2=mechanics.kin.alpha_deg_s2;
  Ekin=mechanics.kin.Ekin;
  Epot=mechanics.kin.Epot;
  Etot=mechanics.kin.Etot;
  x=mechanics.kin.x;
  y=mechanics.kin.y;
  vx=mechanics.kin.vx;
  vy=mechanics.kin.vy;
  ax=mechanics.kin.ax;
  ay=mechanics.kin.ay;
  vTangential=mechanics.kin.vTangential;
  aTangential=mechanics.kin.aTangential;
  aCentripetal=mechanics.kin.aCentripetal;
  xIMU=mounting.xIMU;
  yIMU=mounting.yIMU;
  vTangentialIMU=mounting.vTangentialIMU;
  aTangentialIMU=mounting.aTangentialIMU;
  aCentripetalIMU=mounting.aCentripetalIMU;
  aIMUworld=mounting.aIMUworld;
  vIMUworld=mounting.vIMUworld;
  gWorld=mounting.gWorld;
  Rbody=mounting.Rbody;
  Rimu=mounting.Rimu;
  gIMU=mounting.gIMU;
  aIMU=mounting.aIMU;
  fIMU=mounting.fIMU;
  omegaIMU=mounting.omegaIMU;
  alphaIMU=mounting.alphaIMU;
  accTrue_g=mounting.accTrue_g;
  accReal_g=acc.realSignal;
  accFiltered_g=acc.filtered;
  accSampleTrue_g=accHost.read.truth;
  accRaw=accHost.read.raw;
  accDigital_g=accHost.read.y;
  accHostFiltered_g=accHost.y;
  accTimestamp=accHost.read.stamp;
  accAge=if acc.valid then time-acc.tRegister else -1;
  accValid=accHost.read.valid;
  accUpdateCount=acc.updateCount;
  accReadAge=accHost.read.readAge;
  gyroTrue_dps=mounting.gyroTrue_dps;
  gyroReal_dps=gyro.realSignal;
  gyroFiltered_dps=gyro.filtered;
  gyroSampleTrue_dps=gyroHost.read.truth;
  gyroRaw=gyroHost.read.raw;
  gyroDigital_dps=gyroHost.read.y;
  gyroHostFiltered_dps=gyroHost.y;
  gyroTimestamp=gyroHost.read.stamp;
  gyroAge=if gyro.valid then time-gyro.tRegister else -1;
  gyroValid=gyroHost.read.valid;
  gyroUpdateCount=gyro.updateCount;
  gyroReadAge=gyroHost.read.readAge;
  magTrue_uT=mounting.magTrue_uT;
  magReal_uT=mag.realSignal;
  magFiltered_uT=mag.filtered;
  magSampleTrue_uT=magHost.read.truth;
  magRaw=magHost.read.raw;
  magDigital_uT=magHost.read.y;
  magHostFiltered_uT=magHost.y;
  magTimestamp=magHost.read.stamp;
  magAge=if mag.valid then time-mag.tRegister else -1;
  magValid=magHost.read.valid;
  magUpdateCount=mag.updateCount;
  magReadAge=magHost.read.readAge;
  pressureTrue_hPa=mounting.pressureTrue_hPa[1];
  pressureReal_hPa=pressure.realSignal[1];
  pressureFiltered_hPa=pressure.filtered[1];
  pressureSampleTrue_hPa=pressureHost.read.truth[1];
  pressureRaw=pressureHost.read.raw[1];
  pressureDigital_hPa=pressureHost.read.y[1];
  pressureHostFiltered_hPa=pressureHost.y[1];
  pressureTimestamp=pressureHost.read.stamp;
  pressureAge=if pressure.valid then time-pressure.tRegister else -1;
  pressureValid=pressureHost.read.valid;
  pressureUpdateCount=pressure.updateCount;
  pressureReadAge=pressureHost.read.readAge;
  pressureLPF0Input_hPa=pressure.filterInput[1];
  tSample=encoder.tSample; thetaSample_deg=encoder.thetaSample_deg; omegaSample_dps=encoder.omegaSample_dps;
  encoderCount=encoder.count; encoder_deg=encoder.angle_deg;
  annotation(preferredView="diagram",Diagram(coordinateSystem(extent={{-330,-290},{365,265}},preserveAspectRatio=true),graphics={Text(extent={{-310,255},{-210,240}},textString="01  MECHANICS",fontSize=12,textColor={53,70,91}),Text(extent={{-176,255},{-74,240}},textString="02  MOUNTING",fontSize=12,textColor={53,70,91}),Text(extent={{-24,255},{138,240}},textString="03  SENSOR ICs / ODR",fontSize=12,textColor={53,70,91}),Text(extent={{150,255},{265,240}},textString="04  ARDUINO",fontSize=12,textColor={53,70,91}),Text(extent={{-310,-267},{275,-282}},textString="Blue: data  |  Dashed gray: clock  |  Open blocks to inspect internals",fontSize=10,textColor={53,70,91}),Text(extent={{300,145},{359,125}},textString="acc [g]",fontSize=10,textColor={53,70,91}),Text(extent={{300,55},{359,35}},textString="gyro [deg/s]",fontSize=10,textColor={53,70,91}),Text(extent={{300,-35},{359,-55}},textString="mag [uT]",fontSize=10,textColor={53,70,91}),Text(extent={{300,-125},{359,-145}},textString="p [hPa]",fontSize=10,textColor={53,70,91}),Text(extent={{300,-205},{359,-225}},textString="angle [deg]",fontSize=10,textColor={53,70,91})}), experiment(StartTime=0,StopTime=20,Interval=0.001,Tolerance=1e-8), Documentation(info="<html><h1>Instrumented ideal pendulum — AltIMU-10 v6</h1><p><b>Graphical version:</b> Diagram View shows live Modelica connections. Open PendulumDynamics, AngularAcceleration, SensorChannel, EquivalentFilter and HostChannel to inspect the hierarchy. Standard library (MSL 4.0) supplies Integrator, Sin, Gain, Add, FirstOrder, PeriodicRealClock, ShiftSample, SampleVectorizedAndClocked and Hold. Custom equations implement geometry, chip-specific quantization and discrete filter recurrences. The output ports carry the host-filtered values and encoder.</p>
<p>Based on the <a href=\"https://github.com/ferrucci-franco/timeseries-explorer/blob/main/public/examples/ExampleSimplePendulum.mo\">Unditas ExampleSimplePendulum</a>. Open the model and use Simulation Setup to change parameters. All angles in the equations are radians; parameters ending in _deg are degrees.</p>
<h2>0. Diagram navigation</h2><p>Open ExamplePendulumAltIMU10 in Diagram View. Follow the real signal connectors from mechanics through mounting and four sensor rows to Arduino acquisition. Open PendulumDynamics, SensorChannel or HostChannel to inspect their connected internal blocks. Each packet carries continuous truth, held engineering values, raw integer codes encoded exactly as Real, and the register timestamp. All original top-level result names are retained as aliases.</p><h2>1. Geometry and mechanics</h2>
<img src=\"modelica://PendulumAltIMU/Resources/Images/geometry.png\" width=\"780\" alt=\"Pendulum geometry and reference axes\"/>
<p>World X points right, Y up, Z out of the page. The pivot is fixed at the origin. theta is zero at the lower vertical and positive towards +X. L is the point-mass distance; rIMU is the sensor distance, independent of L. The rod and sensor have no mass in the dynamics. A nonzero b adds viscous rotational friction; b=0 gives the ideal pendulum.</p>
<p>theta_dot=omega; alpha=omega_dot=-(g/L) sin(theta)-b omega/(m L^2). Position of the mass: x=L sin(theta), y=-L cos(theta). Velocity: vx=L omega cos(theta), vy=L omega sin(theta). Acceleration: ax=L (alpha cos(theta)-omega^2 sin(theta)), ay=L (alpha sin(theta)+omega^2 cos(theta)). Replace L by rIMU for sensor kinematics. Tangential speed is signed: v_t=r omega; a_t=r alpha; inward acceleration a_c=r omega^2. Ekin=0.5 m L^2 omega^2; Epot=m g L (1-cos(theta)).</p>
<h2>2. Sensor mounting and rotation</h2>
<img src=\"modelica://PendulumAltIMU/Resources/Images/mounting_angles.png\" width=\"780\" alt=\"Mounting Euler angles\"/>
<p>Nominal frame b: X tangent in the positive theta direction, Y towards pivot, Z out of page. The board is fixed to the rod. Q=Rz(yaw) Ry(pitch) Rx(roll) maps sensor coordinates to b (right-handed active rotations, intrinsic Z-Y-X or extrinsic X-Y-Z). Rimu=Rbody Q maps sensor coordinates to world; transpose(Rimu) maps world vectors into sensor axes. The three angles are fixed mounting parameters, not additional dynamic states. Rotating the board does not change the mechanical trajectory or sensor center. The sensor chips' axes are aligned on the Pololu carrier; their separate millimetric locations are neglected.</p>
<p>Specific force f=a-g, not the second derivative of position alone. At nominal mounting, f_x=rIMU alpha+g sin(theta); f_y=rIMU omega^2+g cos(theta); f_z=0. At rIMU=L and b=0, f_x=0 identically. At rIMU=0, the kinematic acceleration vanishes but the gravity projection remains. The gyro senses the projection of [0,0,omega] and does not depend on rIMU. Magnetometer: B_sensor=Rimu^T Bworld; Bworld_uT is an illustrative adjustable local field, not a calibrated Tahiti geomagnetic vector. Pressure: p=pPivot exp(-g yIMU/(Rair Tair)); stationary isothermal air; no aerodynamic or temperature-transient effects.</p>
<h2>3. Continuous truth, sensor signals and digital outputs</h2>
<img src=\"modelica://PendulumAltIMU/Resources/Images/signal_chain.png\" width=\"780\" alt=\"Sensor signal chain and clocks\"/>
<p>For each channel the model computes the exact ideal physical input (True), continuous gain and bias (Real), an equivalent filter (Filtered), periodic sampling at the chip ODR, optional independent Gaussian RMS noise, saturation, quantization and held output registers (acc.y, gyro.y, mag.y, pressure.y). Gyro bias can also drift linearly. ADC quantization uses nearest LSB and signed register limits. The continuous model does not claim to expose the actual analog pin voltages inside the MEMS.</p>
<table border=\"1\" cellpadding=\"4\"><tr><th>Chip / channel</th><th>Default range</th><th>Sensitivity at default range</th><th>Output ODR / period</th></tr><tr><td>LSM6DSO acceleration</td><td>±2 g</td><td>0.061 mg/LSB</td><td>104 Hz / 9.615 ms</td></tr><tr><td>LSM6DSO gyro</td><td>±250 deg/s</td><td>8.75 mdps/LSB</td><td>104 Hz / 9.615 ms</td></tr><tr><td>LIS3MDL magnetometer</td><td>±4 gauss</td><td>6842 LSB/gauss</td><td>80 Hz / 12.5 ms</td></tr><tr><td>LPS22DF pressure</td><td>260–1260 hPa</td><td>4096 LSB/hPa</td><td>50 Hz / 20 ms</td></tr></table>
<p>Acceleration engineering units use standard gravity g0=9.80665 m/s²; g is the local model gravity. Gyro scales: 4.375, 8.75, 17.5, 35, 70 mdps/LSB; accelerometer: 0.061, 0.122, 0.244, 0.488 mg/LSB. Magnetometer sensitivities: 6842, 3421, 2281, 1711 LSB/gauss. 1 gauss=100 µT. Actual full-scale limits, sensitivities and clock rates have manufacturing tolerances. Noise defaults are illustrative adjustable RMS values, disabled by default, not measured PSD or calibration data.</p>
<h2>4. Internal filter configuration (ST high-performance UI paths)</h2>
<p><b>Important:</b> ST publishes selectable output bandwidths, ODR and some settling/phase data but not the complete internal filter coefficients and ADC/decimation timing. This is a bandwidth-equivalent engineering model, not a bit-accurate emulator. It does not reproduce all phase delays or startup transients. By default H(s)=2 pi fc/(s+2 pi fc) has the documented nominal -3 dB cutoff. It is applied before sampling as an effective anti-alias model; this is not an assertion that the chip implements an analog RC. The optional internalDigitalEquivalent instead uses a one-pole discrete surrogate at the sensor ODR whenever fc is at or below Nyquist; no anti-alias suppression is implied in that mode. For fc above Nyquist the continuous equivalent is retained. See filterRegister for discrete filter output. Setting enableInternalFilters=false bypasses all these equivalent filters.</p>
<table border=\"1\" cellpadding=\"4\"><tr><th>Channel</th><th>Default path</th><th>Configuration and nominal bandwidth</th></tr><tr><td>Accelerometer</td><td>LPF1; LPF2 off; 52 Hz at 104 Hz</td><td>accLPF2=true selects overall ODR/{4,10,20,45,100,200,400,800} via accHPCF=0..7. LPF2 disabled: ODR/2 in high-performance mode.</td></tr><tr><td>Gyroscope</td><td>LPF2; LPF1 and HP off; 33 Hz at 104 Hz</td><td>gyroBandwidth uses DS12140 table 18 (LPF2) and AN5192 table 14 (optional LPF1 for ODR 12.5–833 Hz). gyroFTYPE=0..7. Higher ODR optional LPF1 requires measured gyroBandwidthOverride.</td></tr><tr><td>Magnetometer</td><td>UHP X/Y/Z, 80 Hz; filter bypass surrogate</td><td>ST does not publish a complete response for this configuration. magBandwidth=0 is explicitly unknown/bypassed, not an assertion of infinite physical bandwidth. Enter measured cutoff if available. Normal ODR 0.625,1.25,2.5,5,10,20,40,80 Hz.</td></tr><tr><td>Pressure</td><td>LPF0 average, AVG=4, LPF1 off; 25 Hz</td><td>pressureAVG code 0..7 selects 4..512 averages. Default LPF0 equivalent overall ODR/2. pressureLPF1=true selects overall ODR/4 or ODR/9 (pressureLPF9). Optional pressureExplicitAverage=true instead uses an illustrative equally spaced boxcar over one output period; not the true ADC clock. If LPF1 is also on, a further equivalent pole is applied and the combined cutoff is approximate. AVG affects the boxcar only in explicit mode; noise sigma must be set independently. Pressure ODR 1,4,10,25,50,75,100,200 Hz.</td></tr></table>
<p>Optional host filters are independent exact mathematical digital one-pole low-pass filters (not proprietary chip filters). With a=1/(d+sqrt(d²-1)), d=2-cos(2 pi fc Ts), the recursion y[k]=a y[k-1]+(1-a)x[k] has -3 dB at fc; fc=0 bypasses. Host cutoff must be below Nyquist. Initial state is the initial input.</p>
<h2>5. Clocks and firmware configuration</h2>
<p>Ts is Arduino acquisition (default 20 ms). TsAcc, TsGyro, TsMag, TsPressure are independently derived from nominal output data rates. Each SensorChannel has a phase parameter (0 ≤ phase &lt; Ts_sensor) and time stamp tRegister. Its first tick is shifted using MSL ShiftSample, rounded to a fraction with denominator 1000000; effectivePhase exposes the applied value. Four independent sensor clocks and a shared Arduino clock are visible in the top diagram. followFirmware=true implements the Galileo firmware ODR policy: host ≤50 Hz → 104; ≤100 Hz → 208; faster → ODR register code 6 (firmware comment 416 Hz, ST table 417 Hz). followFirmware=false allows independent inertial ODR parameters. Default mag and pressure rates reproduce the repository's configuration: LIS3MDL CTRL_REG1=0x7C, CTRL_REG4=0x0C; LPS22DF CTRL_REG1=0x28. LSM6DSO CTRL1_XL and CTRL2_G set ODR and full scale; additional filter registers assumed at reset settings.</p>
<p>Continuous filters start in steady state. Digital registers are initially invalid (timestamp -1, placeholder zeros); the first sensor tick makes them valid. At coincident clock ticks, MSL Sample reads the left limit of the held register (the prior value), not the newly written value. This models reading before updating; real hardware ordering is not guaranteed. At the host clock, accValid, gyroValid, magValid and pressureValid indicate valid data. Ignore invalid samples (ReadAge=-1). The host LPF initializes at the first valid read. The encoder uses the same Arduino clock. All clocked recurrences use previous(), not pre(). No bus contention, I²C sequential transaction latency, BDU byte tearing, actual FIFO behavior, oscillator tolerance, interrupt latency or Wi-Fi latency is simulated. Sampled values can repeat or be skipped. accTimestamp, gyroTimestamp, magTimestamp, pressureTimestamp and corresponding ReadAge give the true source time and age at host read. accAge etc. show continuous time since the most recent internal update, or -1 before it. UpdateCount starts at 0 on the first sensor tick. tSample is host timestamp. The numerical solver output interval is not Ts; it is set to 1 ms for visualization and can be reduced.</p>
<h2>6. Suggested experiments</h2>
<ol><li>rIMU=0, b=0, mounting angles zero: accTrue_g norm=g/g0; gyro Z=omega in deg/s.</li><li>rIMU=L, b=0: tangential specific force cancels; compare accTrue_g[1] to zero.</li><li>yaw_deg=90: nominal X/Y projections rotate; roll/pitch distribute gyro Z onto other axes.</li><li>Ts=0.02, then 0.007, then 0.1; compare internal timestamps and host samples. Disable followFirmware to isolate sampling effects.</li><li>Enable accLPF2 and accHPCF=4; compare continuous, filtered, and digital results. Try gyroLPF1 with gyroFTYPE=7. Enable pressureLPF1 and pressureLPF9.</li><li>Set enableNoise=true and vary ranges; compare integer registers, host values and encoder_deg. Test clipping with a short L or large initial theta.</li></ol>
<p>Recommended Unditas plots: theta_deg vs encoder_deg; omega_deg_s vs gyroDigital_dps[3]; aTangentialIMU vs aCentripetalIMU; accTrue_g[1] vs accFiltered_g[1] vs accDigital_g[1]; gyroTrue_dps[3] vs gyro.y[3] vs gyroDigital_dps[3]; magTrue_uT[1..3]; pressureTrue_hPa vs pressureDigital_hPa; accReadAge etc. Time series variables are retained as Real or discrete Real, alongside integer raw codes.</p>
<h2>7. Primary references</h2>
<p><a href=\"https://www.pololu.com/product/2863\">Pololu AltIMU-10 v6</a>; <a href=\"https://www.st.com/resource/en/datasheet/lsm6dso.pdf\">ST DS12140 LSM6DSO</a> (filter diagrams and gyro LPF2 table); <a href=\"https://www.st.com/resource/en/application_note/an5192-lsm6dso-alwayson-3axis-accelerometer-and-3axis-gyroscope-stmicroelectronics.pdf\">AN5192</a> (accelerometer/gyro bandwidth tables 10,14); <a href=\"https://www.st.com/resource/en/datasheet/lis3mdl.pdf\">LIS3MDL datasheet</a>; <a href=\"https://www.st.com/resource/en/datasheet/lps22df.pdf\">LPS22DF datasheet</a>; <a href=\"https://www.st.com/resource/en/application_note/an5699-lps22df-lowpower-and-highprecision-mems-nano-pressure-sensor-stmicroelectronics.pdf\">AN5699</a> (pressure filters and AVG); <a href=\"https://github.com/ferrucci-franco/from_galileo_to_arduino/blob/main/Arduino/galileo_to_arduino_imu/galileo_to_arduino_imu.ino\">Galileo firmware</a>.</p>
<p>Validation status: independent numerical identity and clock schedule checks included; no OpenModelica executable was available during generation. Run check.mos with omc to check and simulate the actual package.</p></html>"));
end ExamplePendulumAltIMU10;
