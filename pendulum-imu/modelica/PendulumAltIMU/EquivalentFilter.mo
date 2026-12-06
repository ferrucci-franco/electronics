within PendulumAltIMU;
block EquivalentFilter "Continuous bandwidth-equivalent pole (MSL FirstOrder)"
  parameter Integer n(min=1)=3; parameter Real fc(min=0)=0;
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-150,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={150,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Modelica.Blocks.Continuous.FirstOrder lowPass[n](each k=1,each T=if fc>0 then 1/(2*Modelica.Constants.pi*fc) else 1,each initType=Modelica.Blocks.Types.Init.SteadyState) if fc>0 annotation(Placement(transformation(extent={{-25,-25},{25,25}},origin={0,42})));
  Modelica.Blocks.Math.Gain bypass[n](each k=1) if fc<=0 annotation(Placement(transformation(extent={{-25,-25},{25,25}},origin={0,-42})));
equation
  connect(u,lowPass.u) annotation(Line(points={{-150,0},{-85,0},{-85,42},{-30,42}},color={0,0,127}));
  connect(lowPass.y,y) annotation(Line(points={{27.5,42},{85,42},{85,0},{150,0}},color={0,0,127}));
  connect(u,bypass.u) annotation(Line(points={{-150,0},{-85,0},{-85,-42},{-30,-42}},color={0,0,127}));
  connect(bypass.y,y) annotation(Line(points={{27.5,-42},{85,-42},{85,0},{150,0}},color={0,0,127}));
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Equivalent LPF",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="continuous / bypass",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-165,-100},{165,100}},preserveAspectRatio=true)), Documentation(info="<html><p>One standard Modelica.Blocks.Continuous.FirstOrder per axis, initialized at steady state. T=1/(2*pi*fc). If fc=0 a unity Gain is used instead. These are bandwidth-equivalent sensor filters, not proprietary internal coefficients.</p></html>"));
end EquivalentFilter;
