within PendulumAltIMU;
block RegisterRead "Decode clocked host packet and hold diagnostics"
  parameter Integer n(min=1)=3;
  Modelica.Blocks.Interfaces.RealInput packet[3*n+1] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput clockedY[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,35}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,35})));
  Modelica.Blocks.Interfaces.RealOutput clockedValid annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,-35}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,-35})));
  Real truth[n]; Real y[n]; Integer raw[n]; Real stamp; Real tSample; Real readAge; Boolean valid;
protected
  Real diagnostics[3*n+2];
  HoldBus held(n=3*n+2,y_start=cat(1,zeros(3*n),{-1.0,-1.0}));
equation
  clockedY=packet[n+1:2*n];
  clockedValid=if packet[3*n+1]>=0 then 1.0 else 0.0;
  diagnostics=cat(1,packet,{sample(time)});
  held.u=diagnostics;
  truth=held.y[1:n]; y=held.y[n+1:2*n]; raw={integer(held.y[2*n+i]) for i in 1:n};
  stamp=held.y[3*n+1]; tSample=held.y[3*n+2]; valid=stamp>=0;
  readAge=if valid then tSample-stamp else -1;
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="Decode",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="clocked packet",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-125,-100},{125,100}})));
end RegisterRead;
