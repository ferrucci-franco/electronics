within PendulumAltIMU;
function discretePole "One-pole digital LPF with exact discrete -3 dB frequency"
  input Real fc;
  input Real Ts;
  output Real a;
protected
  Real d;
algorithm
  if fc<=0 then
    a:=0;
  else
    d:=2-cos(2*Modelica.Constants.pi*fc*Ts);
    a:=1/(d+sqrt(max(0,d*d-1)));
  end if;
end discretePole;
