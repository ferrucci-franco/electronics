within PendulumAltIMU;
block AngularAcceleration "Nonlinear gravity and viscous damping"
  parameter Real L=1; parameter Real g=9.81; parameter Real b=0; parameter Real m=1;
  Modelica.Blocks.Interfaces.RealInput theta annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-190,45}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,45})));
  Modelica.Blocks.Interfaces.RealInput omega annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-190,-45}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,-45})));
  Modelica.Blocks.Interfaces.RealOutput alpha annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={190,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Modelica.Blocks.Math.Sin sine annotation(Placement(transformation(extent={{-18,-18},{18,18}},origin={-132,45})));
  Modelica.Blocks.Math.Gain gravity(k=-g/L) annotation(Placement(transformation(extent={{-18,-18},{18,18}},origin={-55,45})));
  Modelica.Blocks.Math.Gain damping(k=-b/(m*L*L)) annotation(Placement(transformation(extent={{-18,-18},{18,18}},origin={-55,-45})));
  Modelica.Blocks.Math.Add sumAcceleration(k1=1,k2=1) annotation(Placement(transformation(extent={{-20,-20},{20,20}},origin={80,0})));
equation
  connect(theta,sine.u) annotation(Line(points={{-190,45},{-153.6,45}},color={0,0,127}));
  connect(sine.y,gravity.u) annotation(Line(points={{-112.2,45},{-76.6,45}},color={0,0,127}));
  connect(omega,damping.u) annotation(Line(points={{-190,-45},{-76.6,-45}},color={0,0,127}));
  connect(gravity.y,sumAcceleration.u1) annotation(Line(points={{-35.2,45},{20,45},{20,12},{56,12}},color={0,0,127}));
  connect(damping.y,sumAcceleration.u2) annotation(Line(points={{-35.2,-45},{20,-45},{20,-12},{56,-12}},color={0,0,127}));
  connect(sumAcceleration.y,alpha) annotation(Line(points={{102,0},{190,0}},color={0,0,127}));
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Gravity + damping",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="alpha = f(theta,w)",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-205,-90},{205,90}},preserveAspectRatio=true)), Documentation(info="<html><p>All operations use Modelica Standard Library blocks. alpha = -g/L sin(theta) - b/(m L^2) omega.</p></html>"));
end AngularAcceleration;
