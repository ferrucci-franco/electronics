# Pendulum + IMU simulator

Nonlinear pendulum carrying a Pololu AltIMU-10 v6, simulated in the browser: mounting rotation, independent sensor
clocks, internal and Arduino filters, quantization, noise, encoder. Companion of `../pendulum-imu/` (acquisition on
the real bench). Published at https://ferrucci-lab.com/pendulum-imu-simulator/.

No build step:

- `index.html` — page and styles.
- `app.js` — simulation (RK4 landing on every clock tick), geometry and clock drawings, plots, CSV and Modelica export.
- `params.js` — the 60 parameters of `modelica/PendulumAltIMU/ExamplePendulumAltIMU10.mo` (name, type, default,
  description, dialog tab). If a parameter changes in the `.mo`, change it here too: the export checks that all 60 match.
- `modelica/PendulumAltIMU/` — the Modelica package (MSL 4.0, Clocked). The app fetches it only for "Export Modelica",
  rewrites the parameter defaults and the experiment, and adds `web-experiment.json` and `simulate_web.mos`.
  `modelica/files.json` lists the files to put in the zip: add a new file there.
- `chart-interactions.js`, `fullscreen.js`, `share-export.js`, `lib/chart.min.js` — shared modules of the site
  (skill plot-interactions), same copies as `../pendulum-imu/`.

The Modelica export needs the page served over http(s) (GitHub Pages, or `python3 -m http.server` locally); the rest
also works from `file://`.

Limits: the JavaScript simulation is a numerical equivalent of the Modelica equations, not an FMU; it is not
bit-exact with OpenModelica. The Modelica package has not been compiled with OpenModelica yet. Sensor filter
responses and noise figures are approximations of the documented nominal characteristics.
