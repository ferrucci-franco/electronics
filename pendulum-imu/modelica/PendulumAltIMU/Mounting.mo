within PendulumAltIMU;
block Mounting "Rigid board pose and ideal physical measurements"
  parameter Real rIMU=0.2; parameter Real g=9.81;
  parameter Real Q[3,3]=identity(3);
  parameter Real Bworld_uT[3]={25,-20,10};
  parameter Real pPivot_hPa=1013.25; parameter Real Tair_K=298.15; parameter Real Rair=287.05;
  final parameter Real d2r=Modelica.Constants.pi/180;
  final parameter Real g0=9.80665;
  Real theta; Real omega; Real alpha;
  Modelica.Blocks.Interfaces.RealInput state[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput accTrue_g[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,75}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,75})));
  Modelica.Blocks.Interfaces.RealOutput gyroTrue_dps[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,25}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,25})));
  Modelica.Blocks.Interfaces.RealOutput magTrue_uT[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,-25}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,-25})));
  Modelica.Blocks.Interfaces.RealOutput pressureTrue_hPa[1] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,-75}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,-75})));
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
equation
  theta=state[1]; omega=state[2]; alpha=state[3];
  // Nominal board axes: X tangent, Y inward, Z rotation axis.
  Rbody=[cos(theta),-sin(theta),0;sin(theta),cos(theta),0;0,0,1];
  Rimu=Rbody*Q;
  xIMU=rIMU*sin(theta); yIMU=-rIMU*cos(theta);
  vTangentialIMU=rIMU*omega;
  aTangentialIMU=rIMU*alpha; aCentripetalIMU=rIMU*omega^2;
  vIMUworld=Rbody*{vTangentialIMU,0,0};
  aIMUworld=Rbody*{aTangentialIMU,aCentripetalIMU,0};
  gWorld={0,-g,0};
  gIMU=transpose(Rimu)*gWorld;
  aIMU=transpose(Rimu)*aIMUworld;
  fIMU=aIMU-gIMU;
  omegaIMU=transpose(Rimu)*{0,0,omega};
  alphaIMU=transpose(Rimu)*{0,0,alpha};
  accTrue_g=fIMU/g0;
  gyroTrue_dps=omegaIMU/d2r;
  magTrue_uT=transpose(Rimu)*Bworld_uT;
  pressureTrue_hPa={pPivot_hPa*exp(-g*yIMU/(Rair*Tair_K))};
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,111,99},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="IMU geometry",textColor={27,111,99}),Text(extent={{-94,-28},{94,-78}},textString="r, roll, pitch, yaw",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-110,-100},{110,100}},preserveAspectRatio=true)));
end Mounting;
