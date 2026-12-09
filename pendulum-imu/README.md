# Pendulum + IMU

One app, four modes, for the pendulum bench "From Galileo to Arduino" with a Pololu AltIMU-10 v6 on the arm.
Published at https://ferrucci-lab.com/pendulum-imu/ (a mode can be opened directly: `#feel`, `#data`, `#fusion`, `#real`).

1. **What the board feels** — the board is placed on the pendulum (distance to the axis, orientation); the simulation
   gives the ideal physical quantities along its axes.
2. **Board data** — what the sensors deliver (output rates, internal filters, integer registers) and the conversion to
   units on the Arduino: `raw × scale` in single-precision float, as on an UNO (`Math.fround`).
3. **Sensor fusion** — the estimators of θ and ω as they would run on the Arduino, every Ts, in float: integrated
   gyroscope, accelerometer tilt (raw and compensated), complementary filter; errors against the true values.
4. **Real board** — the acquisition app (Web Serial, firmware `galileo_to_arduino_imu`), shown in a frame.
   Before any tuning, the live estimator calibrates itself as the data come: gyroscope bias at rest, axis and scale
   against the encoder, and the distance r from the axis to the sensor together with the gain and the offset of the
   radial and tangential axes of the accelerometer (running least squares; without the gain and the offset, an
   offset of a few tens of mg is taken by r·ω² and r comes out too large).
   "Auto-tune with the encoder" fits the estimator on the last 60 s of data, the encoder being the true angle
   (least squares: gyroscope axis, scale and bias; orientation, gain and offset of each accelerometer axis and one
   distance r shared by the three axes; then the τ of the complementary filter with the smallest RMS error), and
   the live estimator uses the result. It needs motion over more than ±30°.
   "Correct the bias (PI)" turns the complementary filter into a PI (Mahony) filter: K<sub>p</sub> = 1/τ and
   K<sub>i</sub> = K<sub>p</sub>²/4 (ζ = 1); the integral of the error estimates the remaining gyroscope bias, shown in
   the calibration note, and removes it. Without it a bias b leaves a constant error b·τ.

Modes 1 to 3 share one simulated pendulum sized like the bench (50 cm rod, 0.26 kg sliding weight). The weight
and the board are dragged on the drawing (length 0.10-0.50 m, start angle, board between the axis and the weight).
Nothing is plotted before "Launch": the run is then played in real time and the plots fill up; afterwards a click on
a plot moves the time cursor, and a change of setting recomputes the run in place.

Files (no build step):

- `index.html`, `app.js` — the page: modes 1 to 3 (drawing, controls, plots, CSV export) and the mode bar.
- `sim.js` — the simulation engine, without any page element: pendulum, sensor chain, Arduino conversion, estimators.
- `params.js` — the parameters of the engine and their defaults; the page sets the few it exposes.
- `bench.html` — mode 4. It also works alone; with `?embed=1` it has no header and takes the language, the theme and
  the available height from `index.html` (messages between the two pages).
- `chart-interactions.js`, `fullscreen.js`, `share-export.js`, `lib/chart.min.js` — shared modules of the site.

The CSV has one row per Arduino sample and dotted column names (`imu.acc.register.x_lsb`,
`estimator.theta.complementary_deg`, ...), so that a viewer such as unditas.com folds them into a tree.

Limits: sensor filter responses and noise are approximations of the documented nominal characteristics. The
estimators of mode 3 suppose the mounting rotation known, and start from the encoder angle (pendulum held still
before the release). Mode 4 needs the page served over http(s).
