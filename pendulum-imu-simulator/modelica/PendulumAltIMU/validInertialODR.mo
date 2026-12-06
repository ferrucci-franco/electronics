within PendulumAltIMU;
function validInertialODR
  input Real f;
  output Boolean valid;
algorithm
  valid := f==12.5 or f==26 or f==52 or f==104 or f==208 or f==417 or f==833 or f==1667 or f==3333 or f==6667;
end validInertialODR;
