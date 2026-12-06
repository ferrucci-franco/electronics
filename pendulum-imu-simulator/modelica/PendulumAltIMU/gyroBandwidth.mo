within PendulumAltIMU;
function gyroBandwidth "ST AN5192 table 14, DS12140 table 18; high performance UI chain"
  input Real odr;
  input Boolean lpf1;
  input Integer ftype;
  output Real fc;
protected
  constant Real rates[10]={12.5,26,52,104,208,417,833,1667,3333,6667};
  constant Real base[10]={4.2,8.3,16.6,33,66.8,135.9,295.5,1108.1,1320.7,1441.8};
  constant Real extra[7,8]=[4.2,4.2,4.2,4.2,4.2,4.2,4.1,3.9;
    8.3,8.3,8.3,8.3,8.3,8.3,7.8,6.7;
    16.6,16.6,16.6,16.6,16.7,16.8,13.4,9.7;
    33,33,33,33,33,31,19,11.5;
    67,67,67,67,62.4,43.2,23.1,12.2;
    136.6,130.5,120.3,137.1,86.7,48,24.6,12.4;
    239.2,192.4,154.2,281.8,96.6,49.4,25,12.5];
algorithm
  fc := -1;
  for i in 1:10 loop
    if odr==rates[i] then
      if not lpf1 then
        fc := base[i];
      elseif i<=7 and ftype>=0 and ftype<=7 then
        fc := extra[i,ftype+1];
      end if;
    end if;
  end for;
end gyroBandwidth;
