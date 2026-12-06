within PendulumAltIMU;
block EncoderQuantizer "Clocked encoder counts and timestamp"
  parameter Integer PPR(min=1)=1000;
  Modelica.Blocks.Interfaces.RealInput u[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[5] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Integer count;
equation
  count=integer(floor(u[1]/(2*Modelica.Constants.pi)*PPR+0.5));
  y={360.0*count/PPR,u[1]*180/Modelica.Constants.pi,u[2]*180/Modelica.Constants.pi,count*1.0,sample(time)};
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Encoder ADC",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="counts + time",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}));
end EncoderQuantizer;
