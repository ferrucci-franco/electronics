within PendulumAltIMU;
block HostLowPass "Clocked one-pole LPF, initialized on first valid packet"
  parameter Integer n(min=1)=3; parameter Real Ts(min=1e-6)=0.02; parameter Real fc(min=0)=0;
  final parameter Real a=discretePole(fc,Ts);
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,35}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,35})));
  Modelica.Blocks.Interfaces.RealInput valid annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,-35}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,-35})));
  Modelica.Blocks.Interfaces.RealOutput y[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
protected
  Real state[n](each start=0);
  Boolean haveValid(start=false);
initial equation
  assert(fc<0.5/Ts,"Host cutoff must be below Nyquist");
equation
  haveValid=previous(haveValid) or valid>0.5;
  state=if valid<0.5 then previous(state) else if not previous(haveValid) then u else a*previous(state)+(1-a)*u;
  y=state;
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Host LPF",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="clocked recursion",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-110,-100},{110,100}})));
end HostLowPass;
