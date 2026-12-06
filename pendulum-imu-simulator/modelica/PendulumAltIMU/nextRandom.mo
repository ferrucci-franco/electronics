within PendulumAltIMU;
function nextRandom "Park-Miller PRNG, Schrage method"
  input Integer s;
  output Integer y;
protected
  Integer t;
algorithm
  t:=16807*mod(s,127773)-2836*div(s,127773);
  y:=if t>0 then t else t+2147483647;
end nextRandom;
