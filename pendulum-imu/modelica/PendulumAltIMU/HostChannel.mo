within PendulumAltIMU;
block HostChannel "Asynchronous sensor-register read and clocked Arduino filter"
  parameter Integer n(min=1)=3; parameter Real Ts(min=1e-6)=0.02; parameter Real fc(min=0)=0;
  Modelica.Blocks.Interfaces.RealInput packet[3*n+1] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-222,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={222,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Modelica.Clocked.ClockSignals.Interfaces.ClockInput clock annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-150,-75},rotation=90),iconTransformation(extent={{-10,-10},{10,10}},origin={0,-110},rotation=90)));
  Modelica.Clocked.RealSignals.Sampler.SampleVectorizedAndClocked sampleHost(n=3*n+1) annotation(Placement(transformation(extent={{-24,-24},{24,24}},origin={-154,0})));
  RegisterRead read(n=n) annotation(Placement(transformation(extent={{-30,-30},{30,30}},origin={-55,0})));
  HostLowPass filter(n=n,Ts=Ts,fc=fc) annotation(Placement(transformation(extent={{-30,-30},{30,30}},origin={52,0})));
  HoldBus outputHold(n=n) annotation(Placement(transformation(extent={{-26,-22},{26,22}},origin={150,0})));
equation
  connect(packet,sampleHost.u) annotation(Line(points={{-222,0},{-178,0}},color={0,0,127},thickness=0.5));
  connect(clock,sampleHost.clock) annotation(Line(points={{-150,-75},{-154,-75},{-154,-26.4}},color={175,175,175},pattern=LinePattern.Dash,thickness=0.5));
  connect(sampleHost.y,read.packet) annotation(Line(points={{-130,0},{-88,0}},color={0,0,127},thickness=0.5));
  connect(read.clockedY,filter.u) annotation(Line(points={{-22,10.5},{19,10.5}},color={0,0,127},thickness=0.5));
  connect(read.clockedValid,filter.valid) annotation(Line(points={{-22,-10.5},{19,-10.5}},color={0,0,127},thickness=0.5));
  connect(filter.y,outputHold.u) annotation(Line(points={{85,0},{121.4,0}},color={0,0,127},thickness=0.5));
  connect(outputHold.y,y) annotation(Line(points={{178.6,0},{222,0}},color={0,0,127},thickness=0.5));
  annotation(preferredView="diagram",Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Arduino",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="sample | LPF | hold",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-235,-92},{235,75}},preserveAspectRatio=true),graphics={Text(extent={{-210,68},{210,52}},textString="HELD REGISTERS  /  HOST CLOCK PARTITION  /  DISPLAY OUTPUT",fontSize=11,textColor={53,70,91})}));
end HostChannel;
