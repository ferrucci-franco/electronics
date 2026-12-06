within PendulumAltIMU;
block PressureAverage "Optional equally-spaced boxcar approximation"
  parameter Integer n(min=1)=1; parameter Integer N(min=1)=4; parameter Real Ts=0.02;
  parameter Boolean enabled=false;
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
equation
  for j in 1:n loop
    y[j]=if enabled then (u[j]+sum(delay(u[j],(i-1)*Ts/N) for i in 2:N))/N else u[j];
  end for;
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Average",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="optional boxcar",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-110,-100},{110,100}},preserveAspectRatio=true)));
end PressureAverage;
