"""Independent numerical checks of equations; does not compile Modelica."""
import math, random
random.seed(24)
g=9.81
for _ in range(1000):
    theta=random.uniform(-math.pi,math.pi); L=random.uniform(.05,3); w=random.uniform(-9,9)
    alpha=-g/L*math.sin(theta)
    for r in [0,L,random.random()*L]:
        c,s=math.cos(theta),math.sin(theta)
        ax=r*(alpha*c-w*w*s); ay=r*(alpha*s+w*w*c)
        fx=c*ax+s*(ay+g); fy=-s*ax+c*(ay+g)
        assert abs(fx-(r*alpha+g*s))<1e-10
        assert abs(fy-(r*w*w+g*c))<1e-10
        if r==0: assert abs(math.hypot(fx,fy)-g)<1e-10
        if r==L: assert abs(fx)<1e-10
for ratio in [.01,.1,.25,.49,.5]:
    w=2*math.pi*ratio; d=2-math.cos(w); a=1/(d+math.sqrt(d*d-1))
    H=(1-a)/abs(1-a*complex(math.cos(w),-math.sin(w)))
    assert abs(H-1/math.sqrt(2))<1e-12
from fractions import Fraction as F
from bisect import bisect_left
for freq,phase in [(104,F(0)),(208,F(0)),(80,F(3,1000)),(50,F(0)),(50,F(1,1000))]:
    ticks=[phase+F(k,freq) for k in range(2*freq+2)]
    for k in range(100):
        t=F(k,50); index=bisect_left(ticks,t)-1
        if index>=0:
            age=t-ticks[index]
            assert 0<age<=F(1,freq)
        else:
            assert t<=phase
assert bisect_left([F(k,50) for k in range(5)],F(1,50))-1==0
print('PASS: 3000 vector projection cases, 5 digital filter cutoff cases, 500 independent exact-rational clock-age cases (left-limit semantics).')
print('Modelica compilation and ClockSmokeTest: not run (requires OpenModelica).')
