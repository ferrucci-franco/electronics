within PendulumAltIMU;
block Calibration "Gain, offset and linear drift"
  parameter Integer n(min=1)=3;
  parameter Real gain[n]=ones(n); parameter Real bias[n]=zeros(n); parameter Real drift[n]=zeros(n);
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
equation
  for i in 1:n loop
    y[i]=gain[i]*u[i]+bias[i]+drift[i]*time;
  end for;
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Calibration",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="gain + bias + drift",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-110,-100},{110,100}},preserveAspectRatio=true)));
end Calibration;
