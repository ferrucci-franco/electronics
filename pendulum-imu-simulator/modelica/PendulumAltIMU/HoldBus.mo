within PendulumAltIMU;
block HoldBus "Vector zero-order hold using standard MSL Hold blocks"
  parameter Integer n(min=1)=1;
  parameter Real y_start[n]=zeros(n);
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Modelica.Clocked.RealSignals.Sampler.Hold zoh[n](y_start=y_start) annotation(Placement(transformation(extent={{-24,-24},{24,24}},origin={0,0})));
equation
  connect(u,zoh.u) annotation(Line(points={{-110,0},{-26.4,0}},color={0,0,127},thickness=0.5));
  connect(zoh.y,y) annotation(Line(points={{26.4,0},{110,0}},color={0,0,127},thickness=0.5));
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Hold[n]",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="MSL ZOH",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-125,-65},{125,65}})),Documentation(info="<html><p>Array of native Modelica.Clocked Hold blocks; converts the clocked vector to a held continuous-time vector. Start values apply before the first tick.</p></html>"));
end HoldBus;
