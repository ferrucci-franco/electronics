within PendulumAltIMU;
block RegisterADC "Independent ODR, discrete LPF, noise and ADC"
  parameter Integer n(min=1)=3;
  parameter Real Ts(min=1e-9)=0.01;
  parameter Real fc(min=0)=0 "Optional discrete equivalent bandwidth";
  parameter Boolean digitalEquivalent=false "Use sampled one-pole equivalent instead of continuous equivalent";
  final parameter Boolean useDiscrete=digitalEquivalent and fc>0 and fc<=0.5/Ts;
  final parameter Real pole=discretePole(if useDiscrete then fc else 0,Ts);
  parameter Real q(min=1e-12)=1 "Physical units per LSB";
  parameter Real lo=-32768;
  parameter Real hi=32767;
  parameter Integer minCode=-32768;
  parameter Integer maxCode=32767;
  parameter Real sigma[n]=zeros(n);
  parameter Boolean enableNoise=false;
  parameter Boolean quantize=true;
  parameter Integer seed=12345;
  Modelica.Blocks.Interfaces.RealInput u[n] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={-110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={-110,0})));
  Modelica.Blocks.Interfaces.RealOutput packet[5*n+2] annotation(Placement(transformation(extent={{-10,-10},{10,10}},origin={110,0}),iconTransformation(extent={{-10,-10},{10,10}},origin={110,0})));
  Real sampled[n]; Real filterRegister[n](each start=0); Real noisy[n]; Real y[n];
  Integer raw[n]; Real tRegister; Integer updateCount(start=-1);
protected
  Integer rng[n](each start=1); Integer rngMid[n]; Real noise[n];
equation
  sampled=u;
  tRegister=sample(time);
  updateCount=previous(updateCount)+1;
  filterRegister=if firstTick() or not useDiscrete then sampled else pole*previous(filterRegister)+(1-pole)*sampled;
  for i in 1:n loop
    rngMid[i]=nextRandom(if firstTick() then 1+mod(seed+7919*i,2147483646) else previous(rng[i]));
    rng[i]=nextRandom(rngMid[i]);
    noise[i]=if enableNoise then sqrt(-2*log(rngMid[i]/2147483647.0))*cos(2*Modelica.Constants.pi*rng[i]/2147483647.0) else 0;
    noisy[i]=filterRegister[i]+sigma[i]*noise[i];
    raw[i]=max(minCode,min(maxCode,integer(floor(max(lo,min(hi,noisy[i]))/q+0.5))));
    y[i]=if quantize then raw[i]*q else max(lo,min(hi,noisy[i]));
  end for;
  packet=cat(1,y,{raw[i]*1.0 for i in 1:n},{tRegister},sampled,filterRegister,noisy,{updateCount*1.0});
  annotation(Icon(coordinateSystem(extent={{-100,-100},{100,100}},preserveAspectRatio=false),graphics={Rectangle(extent={{-100,-100},{100,100}},lineColor={45,87,115},fillColor={239,245,250},fillPattern=FillPattern.Solid,radius=10),Text(extent={{-95,65},{95,5}},textString="ADC",textColor={45,87,115}),Text(extent={{-95,-10},{95,-70}},textString="clocked registers",textColor={65,85,105}),Text(extent={{-100,135},{100,103}},textString="%name",textColor={0,0,127})}),Diagram(coordinateSystem(extent={{-110,-100},{110,100}})));
end RegisterADC;
