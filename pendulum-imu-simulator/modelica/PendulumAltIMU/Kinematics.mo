within PendulumAltIMU;
block Kinematics "Mass kinematics and energies"
  parameter Real L=1; parameter Real g=9.81; parameter Real m=1;
  final parameter Real d2r=Modelica.Constants.pi/180;
  Modelica.Blocks.Interfaces.RealInput theta annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,60}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,60})));
  Modelica.Blocks.Interfaces.RealInput omega annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealInput alpha annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,-60}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,-60})));
  Modelica.Blocks.Interfaces.RealOutput state[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Real theta_deg; Real omega_deg_s; Real alpha_deg_s2;
  Real Ekin; Real Epot; Real Etot;
  Real x(unit="m"); Real y(unit="m");
  Real vx(unit="m/s"); Real vy(unit="m/s");
  Real ax(unit="m/s2"); Real ay(unit="m/s2");
  Real vTangential(unit="m/s");
  Real aTangential(unit="m/s2"); Real aCentripetal(unit="m/s2");
equation
  state={theta,omega,alpha};
  theta_deg=theta/d2r; omega_deg_s=omega/d2r; alpha_deg_s2=alpha/d2r;
  x=L*sin(theta); y=-L*cos(theta);
  vTangential=L*omega;
  aTangential=L*alpha; aCentripetal=L*omega^2;
  vx=L*cos(theta)*omega; vy=L*sin(theta)*omega;
  ax=L*(cos(theta)*alpha-sin(theta)*omega^2);
  ay=L*(sin(theta)*alpha+cos(theta)*omega^2);
  Ekin=0.5*m*(L*omega)^2;
  Epot=m*g*L*(1-cos(theta)); Etot=Ekin+Epot;

  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Kinematics",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="x, v, a, E",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-110,-100},{110,100}},preserveAspectRatio=true)));
end Kinematics;
