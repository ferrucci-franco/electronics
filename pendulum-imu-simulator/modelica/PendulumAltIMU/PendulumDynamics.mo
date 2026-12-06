within PendulumAltIMU;
block PendulumDynamics "Two integrators with nonlinear feedback"
  parameter Real L=1; parameter Real b=0; parameter Real g=9.81; parameter Real m=1;
  parameter Real theta0_deg=45; parameter Real omega0_deg=0;
  Modelica.Blocks.Interfaces.RealOutput state[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={190,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  AngularAcceleration acceleration(L=L,g=g,b=b,m=m) annotation(Placement(transformation(extent={{-27,-23},{27,23}},origin={-105,0})));
  Modelica.Blocks.Continuous.Integrator velocity(initType=Modelica.Blocks.Types.Init.InitialState,y_start=omega0_deg*Modelica.Constants.pi/180) annotation(Placement(transformation(extent={{-19,-19},{19,19}},origin={-30,0})));
  Modelica.Blocks.Continuous.Integrator angle(initType=Modelica.Blocks.Types.Init.InitialState,y_start=theta0_deg*Modelica.Constants.pi/180) annotation(Placement(transformation(extent={{-19,-19},{19,19}},origin={40,0})));
  Kinematics kin(L=L,g=g,m=m) annotation(Placement(transformation(extent={{-27,-31},{27,31}},origin={130,0})));
equation
  connect(acceleration.alpha,velocity.u) annotation(Line(points={{-75,0},{-53,0}}, color={0,0,127}, thickness=0.5));
  connect(velocity.y,angle.u) annotation(Line(points={{-9,0},{17,0}}, color={0,0,127}, thickness=0.5));
  connect(angle.y,acceleration.theta) annotation(Line(points={{61,0},{75,0},{75,66},{-154,66},{-154,10},{-135,10}}, color={0,0,127}, thickness=0.5));
  connect(velocity.y,acceleration.omega) annotation(Line(points={{-9,0},{1,0},{1,-63},{-152,-63},{-152,-10},{-135,-10}}, color={0,0,127}, thickness=0.5));
  connect(angle.y,kin.theta) annotation(Line(points={{61,0},{82,0},{82,19},{100,19}}, color={0,0,127}, thickness=0.5));
  connect(velocity.y,kin.omega) annotation(Line(points={{-9,0},{3,0},{3,-33},{90,-33},{90,0},{100,0}}, color={0,0,127}, thickness=0.5));
  connect(acceleration.alpha,kin.alpha) annotation(Line(points={{-75,0},{-65,0},{-65,-48},{94,-48},{94,-19},{100,-19}}, color={0,0,127}, thickness=0.5));
  connect(kin.state,state) annotation(Line(points={{160,0},{190,0}}, color={0,0,127}, thickness=0.5));
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Pendulum",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="nonlinear dynamics",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-180,-90},{200,90}},preserveAspectRatio=true), graphics={Text(extent={{-166,86},{164,72}},textString="NONLINEAR FEEDBACK  |  alpha -> omega -> theta",fontSize=11,textColor={53,70,91})}));
end PendulumDynamics;
