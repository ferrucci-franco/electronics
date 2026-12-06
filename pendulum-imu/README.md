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
   "Auto-tune with the encoder" fits the estimator on the last 60 s of data, the encoder being the true angle
   (least squares: gyroscope axis, scale and bias; orientation, distance and offset of the accelerometer; then the τ
   of the complementary filter with the smallest RMS error), and the live estimator uses the result.

Files (no build step):

- `index.html`, `app.js` — the page, modes 1 to 3 (simulation, plots, estimators, CSV and Modelica export) and the mode bar.
- `bench.html` — mode 4. It also works alone; with `?embed=1` it has no header and takes the language, the theme and
  the available height from `index.html` (messages between the two pages).
- `params.js` — the 60 parameters of `modelica/PendulumAltIMU/ExamplePendulumAltIMU10.mo` (name, type, default,
  description, dialog tab). If a parameter changes in the `.mo`, change it here too: the export checks that all 60 match.
- `modelica/PendulumAltIMU/` — the Modelica package (MSL 4.0, Clocked), fetched only for "Export Modelica";
  `modelica/files.json` lists the files of the zip.
- `chart-interactions.js`, `fullscreen.js`, `share-export.js`, `lib/chart.min.js` — shared modules of the site.

The Modelica export and mode 4 need the page served over http(s) (GitHub Pages, or `python3 -m http.server` locally).

Limits: the simulation is a numerical equivalent of the Modelica equations, not an FMU, and is not bit-exact with
OpenModelica; the Modelica package has not been compiled with OpenModelica yet. Sensor filter responses and noise are
approximations of the documented nominal characteristics. The estimators of mode 3 suppose the mounting rotation
known; the integrated gyroscope starts from the encoder angle.
