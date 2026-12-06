within PendulumAltIMU;
block PacketJoin "Pack truth, register values, exact codes and timestamp"
  parameter Integer n(min=1)=3;
  Modelica.Blocks.Interfaces.RealInput truth[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,45}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,45})));
  Modelica.Blocks.Interfaces.RealInput registerData[2*n+1] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,-45}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,-45})));
  Modelica.Blocks.Interfaces.RealOutput packet[3*n+1] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
equation
  packet=cat(1,truth,registerData);
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false), graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={27,93,125},fillColor={235,243,248},fillPattern=FillPattern.Solid,radius=12),Text(extent={{-94,62},{94,-12}},textString="Packet",textColor={27,93,125}),Text(extent={{-94,-28},{94,-78}},textString="truth + registers",textColor={65,85,105}),Text(extent={{-100,138},{100,106}},textString="%name",textColor={0,0,127})}), Diagram(coordinateSystem(extent={{-110,-100},{110,100}},preserveAspectRatio=true)));
end PacketJoin;
