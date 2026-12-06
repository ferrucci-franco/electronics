within PendulumAltIMU;
block Encoder "Reference encoder sampled by the common Arduino clock"
  parameter Integer PPR(min=1)=1000; parameter Real Ts(min=1e-6)=0.02;
  final parameter Real d2r=Modelica.Constants.pi/180;
  Modelica.Blocks.Interfaces.RealInput state[3] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-180,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput angle_deg annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={180,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Modelica.Clocked.ClockSignals.Interfaces.ClockInput clock annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-115,-70},rotation=90),iconTransformation(extent={{-10,-10},{10,10}},origin={0,-110},rotation=90)));
  Modelica.Clocked.RealSignals.Sampler.SampleVectorizedAndClocked sampleEncoder(n=3) annotation(Placement(transformation(extent={{-24,-24},{24,24}},origin={-115,0})));
  EncoderQuantizer quantizer(PPR=PPR) annotation(Placement(transformation(extent={{-32,-24},{32,24}},origin={-15,0})));
  HoldBus held(n=5,y_start={0,0,0,0,-1}) annotation(Placement(transformation(extent={{-28,-24},{28,24}},origin={85,0})));
  Real thetaSample_deg; Real omegaSample_dps; Integer count; Real tSample;
equation
  connect(state,sampleEncoder.u) annotation(Line(points={{-180,0},{-139,0}},color={0,0,127},thickness=0.5));
  connect(clock,sampleEncoder.clock) annotation(Line(points={{-115,-70},{-115,-26.4}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(sampleEncoder.y,quantizer.u) annotation(Line(points={{-91,0},{-50.2,0}},color={0,0,127},thickness=0.5));
  connect(quantizer.y,held.u) annotation(Line(points={{20.2,0},{54.2,0}},color={0,0,127},thickness=0.5));
  connect(held.y[1],angle_deg) annotation(Line(points={{115.8,0},{180,0}},color={0,0,127},thickness=0.5));
  thetaSample_deg=held.y[2]; omegaSample_dps=held.y[3]; count=integer(held.y[4]); tSample=held.y[5];
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Encoder",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="host clock",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-195,-85},{195,65}})));
end Encoder;
