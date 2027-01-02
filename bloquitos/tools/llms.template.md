# Bloquitos: guide for AI assistants

> Bloquitos ({{SITE}}) draws and simulates block diagrams of dynamic systems in the browser. A diagram is one JSON object. You write the JSON; the person opens it in the app. No API key, no server.

This guide is generated from the code of the app ({{DATE}}): the tables below are what the app accepts today.

## How to deliver a diagram

1. **Text** (works everywhere): give the JSON in a code block. The person copies your answer and, in the app, presses the AI button (two sparkles, in the top bar) > Paste the answer. The JSON may be in the middle of your message.
2. **File**: save the JSON as `name.bloquitos.json`. In the app: the AI button > Open a file (or Menu > Open a file).
3. **Link** (one tap; it can be pasted the same way): `{{SITE}}#m=` + code, where code is
   - `z` + base64url(raw deflate(UTF-8 JSON)), no `=` padding (short), or
   - `j` + base64url(UTF-8 JSON), no `=` padding (no compression needed).

Compute the code of a link by running a program. Never write base64 by hand. If you cannot run code, give the JSON.

```python
import json, zlib, base64
def link(model):
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    raw = c.compress(json.dumps(model, ensure_ascii=False, separators=(",", ":")).encode()) + c.flush()
    return "{{SITE}}#m=z" + base64.urlsafe_b64encode(raw).decode().rstrip("=")
```

If you can run Node (18 or later), check the diagram first: download `{{SITE}}tools/check.js` and run `node check.js diagram.json`. It uses the app's own code: it prints what the app would not read, the errors by block, the range of every signal after one simulation, and the link.

When the app opens a diagram it could not read entirely, it shows the person a list of what it left out, with a button to copy it. Ask for that list if something looks wrong.

The person gets this guide from the app (the AI button > Copy the instructions). "With my diagram" adds, after the guide, the diagram that is open as JSON and what the app reports about it (errors, units that do not agree): start from those. The last line of what they paste is where they write what they want.

## Six rules that avoid most errors

1. **Everything is computed in SI, and the units are checked.** In the parameters, `[bar]`, `[L]`, `[cm²]` are converted to SI: give every parameter its unit. The app then deduces the unit of every signal, and shows in yellow (without stopping) a sum of two different quantities or a `unit` that cannot be. On the wires every signal is in SI. The `unit` of a block is the unit its signal is shown in, and also the unit of a plain number written in that block: `"C": "5"` with `"unit": "min"` puts 300 on the wire (seconds) and shows 5 min. A value that contains a parameter with a unit is in SI already. In a formula (`fn`, `ifelse`), in a gain and in the coefficients of a `tf`, everything is in SI: `u > 3` with a pressure shown in bar means 3 Pa, so write the limit as a parameter, `pmax = 3 [bar]`. Never add a factor such as 1/3600 or 60 by hand. Always write `"si": true` in `ui`: without it the app takes the file for an old one, where those numbers were not converted. When unsure leave `unit` empty: the app proposes the one it found.
2. **Every value of `p` is text**: `"k": "1/m"`, `"x0": "0"`. Exceptions: the true/false options.
3. **Every input needs exactly one wire.** An output can feed many inputs.
4. **Every loop needs an integrator** (or a delay). Otherwise it is an algebraic loop, which may be refused.
5. **Do not differentiate.** Write the system as x' = f(x, u): one `integ` per state.
6. **Use only what is in the tables below.** A block type, a kind of source or a parameter that is not there is dropped by the app, and the person is told so.

## The model

```json
{
  "app": "bloquitos", "v": 1, "name": "RC circuit", "nid": 100,
  "params": "E = 5 [V]     % input\nR = 10 [kΩ]\nC = 47 [µF]\nτ = R*C [s]",
  "blocks": [
    {"id": "u",  "type": "src",   "x": 40,  "y": 80, "p": {"kind": "echelon", "t0": "1", "before": "0", "after": "E"}, "name": "ue", "unit": "V"},
    {"id": "s",  "type": "sum",   "x": 160, "y": 80, "p": {"signs": "+-"}, "pos": [180, 270], "name": "", "unit": "V"},
    {"id": "g",  "type": "gain",  "x": 240, "y": 80, "p": {"k": "1/τ"}, "name": "", "unit": "V/s"},
    {"id": "uC", "type": "integ", "x": 350, "y": 80, "p": {"x0": "0"}, "name": "uC", "unit": "V"}
  ],
  "wires": [
    {"id": "w1", "from": ["u", 0],  "to": ["s", 0]},
    {"id": "w2", "from": ["s", 0],  "to": ["g", 0]},
    {"id": "w3", "from": ["g", 0],  "to": ["uC", 0]},
    {"id": "w4", "from": ["uC", 0], "to": ["s", 1]}
  ],
  "notes": [],
  "plots": [{"id": "p1", "type": "time", "sigs": ["u:0", "uC:0"]}],
  "sim": {"tEnd": "5", "method": "auto", "h": "0.01", "Ts": "0.1"},
  "ui": {"style": "temporel", "names": true, "values": true, "si": true}
}
```

- `blocks`: `id` (any short text, unique), `type`, `x`, `y`, `p` (its parameters), `name` (of its output signal; may be empty), `unit` (rule 1), `flip` (true: input on the right, output on the left), `off` (true: the block is disabled, drawn in grey and not computed; whoever reads its output reads 0. Leave it out unless asked).
- A `fn` or `ifelse` block may carry `view`, how its curve is looked at in its editor (never simulated; leave it out unless asked): `{"x": 1, "r": {"1": [0, 5]}, "v": {"0": 2.5}}` puts input u2 along x from 0 to 5 and holds u1 at 2.5 (inputs count from 0). What is not given comes from the simulation: the range the input covered, the value of a held input at the instant shown.
- `wires`: `[block id, port number]`, ports count from 0. Routes are drawn by the app.
- `plots[0].sigs`: signals to draw, `"block:output"`. One vertical axis per unit, three at most. Phase plane: add `"px": "id:0", "py": "id:0"`. Use only `plots[0]`.
- `plots[0].du` (optional): the unit a signal is shown in on the plots, when it is not the one of its block: `"du": {"qe:0": "L/min"}`. It must measure the same quantity. Only the plots change.
- `sweep` (optional, beside `plots`): one simulation for each value of a parameter, the curves drawn together. `"sweep": {"on": true, "key": "R", "mode": "plage", "from": 1, "to": 10, "n": 5, "log": false}` takes `n` values (2 to 20) from `from` to `to`, evenly spaced (`"log": true`: on a logarithmic scale); `"sweep": {"on": true, "key": "R", "mode": "liste", "txt": "1; 2; 5"}` takes those of the list (20 at most, separated by semicolons). `key` is a parameter of the diagram given by a number, not by an expression; the values are in the unit of its line (with `R = 10 [kΩ]`, 5 means 5 kΩ). Up to four parameters, every combination of their values being one simulation: the others go in `"more"`, each written as the first without `"on"`, `"sweep": {"on": true, "key": "R", "mode": "plage", "from": 1, "to": 10, "n": 4, "more": [{"key": "C", "mode": "liste", "txt": "0.5; 1; 2"}]}` (4 × 3 = 12 simulations). Keep the product small: past 100 simulations the app waits for the person to press « Simuler », and it refuses more than 512 (256 on a phone). Use it when the person wants to compare values.
- `sim.tEnd`: a plain number of seconds, as text. `method`: `auto` (use this), `radau` (stiff systems), `rk4`, `euler` (these two use the step `h`). `Ts`: period of the sampled blocks.
- `nid`: any number larger than those used in your ids.
- `ui.style`: `temporel` (∫), `laplace` (1/s) or `din`. `"si": true`: rule 1, always. `"units": false` in `ui` turns the checking of units off (not the conversions). `"wu"` writes the unit of each signal on its wire: `"block"` (as the block shows it) or `"si"` (as it travels); leave it out for none.

## Placing the blocks

The app does not arrange a diagram: you give every `x` and `y`.

- `x`, `y` = top left corner, multiples of 10. y goes down. Blocks are 60 × 40 (sum: 40 × 40, `ss`: 140 × 60 or more; blocks with n > 1 inputs are taller, 20 × (n + 1)).
- Main path from left to right, 110 to 130 between the x of two blocks. Feedback blocks on a lower line, 90 below, with `"flip": true`.
- `sum`: `pos` gives the angle of each input: 180 left, 270 bottom, 90 top. 0 is the output.
- Put the notes below or to the right of the diagram, never on it.

## Blocks

`in > out` are numbers of ports. The defaults are shown: a parameter you leave out takes its default.

{{BLOCKS}}

A saturation or a dead zone is symmetric by default (`sym: true`: the lower limit is `-hi`, and `lo` is ignored). Give `"sym": false` with `lo` and `hi` for two different limits. (A file that gives `lo` without `sym` is read as not symmetric.)

Sources (`"type": "src"`), by `kind`. Every field of the kind has a default:

{{SOURCES}}

Weather and energy of a site (`"type": "env"`), by `q`: synthetic series, realistic but not measurements, computed from the instant. `t = 0` is the day `date` (`"2026-06-01"`: year-month-day) at the hour `hour`, in local solar time, and `t` is in seconds: give `sim.tEnd` in seconds (one day is 86400, a week 604800). Two `env` blocks with the same `lat`, `cloud`, `date`, `hour` and `seed` live the same weather (the PV production follows the irradiance, the demand follows the temperature). `city` is only a label of the window (`papeete`, `singapore`, `capeTown`, `buenosAires`, `montreal`, `paris`, `stockholm`, or `""`): the site is `lat`, `cloud` and the climate. The `"unit"` written on the block is the unit of the output: the first of its list when you write none, and the numbers follow when you write another one of the list (`"unit": "MW"` on a `pv` shows megawatts; on the wire the power is in W). The sizes (`peak`, `rated`, `dem`) stay in the unit of their line below. `sens` (demand) is what follows the temperature: `"heating"`, `"cooling"`, `"both"` or `"mild"`; `hol: true` adds public holidays. A field takes a number, a parameter or an expression, like every value.

{{ENV}}

### Boxes (subsystems)

Use boxes only when the person asks for them, or when the same group of blocks is used several times. A box is a block of type `sub`; what it holds is written once, in `defs`, beside `blocks`:

```json
{
  "app": "bloquitos", "v": 1, "name": "Two tanks", "nid": 100,
  "params": "Q = 2 [L/s]  % inflow",
  "blocks": [
    {"id": "b1", "type": "src", "x": 40, "y": 80, "p": {"kind": "echelon", "t0": "10", "before": "0", "after": "Q"}, "name": "qe", "unit": "m³/s"},
    {"id": "b2", "type": "sub", "def": "tank", "x": 190, "y": 70, "p": {"S": "0.3"}, "name": "Tank 1"},
    {"id": "b3", "type": "sub", "def": "tank", "x": 410, "y": 70, "p": {"S": "0.8"}, "name": "Tank 2"}
  ],
  "wires": [{"id": "w1", "from": ["b1", 0], "to": ["b2", 0]}, {"id": "w2", "from": ["b2", 1], "to": ["b3", 0]}],
  "defs": {
    "tank": {
      "name": "Tank", "desc": "Level of a tank that empties through a hole",
      "params": "S = 0.5 [m²]  % section\na = 5 [cm²]  % hole\ng = 9.81 [m/s²]",
      "blocks": [
        {"id": "i1", "type": "inp", "x": 20, "y": 80, "name": "qe"},
        {"id": "i2", "type": "sum", "x": 150, "y": 80, "p": {"signs": "+-"}, "pos": [180, 270], "name": ""},
        {"id": "i3", "type": "gain", "x": 240, "y": 80, "p": {"k": "1/S"}, "name": ""},
        {"id": "i4", "type": "integ", "x": 350, "y": 80, "p": {"x0": "0"}, "name": "h", "unit": "m"},
        {"id": "i5", "type": "fn", "x": 260, "y": 180, "flip": true, "p": {"f": "a*sqrt(2*g*max(u, 0))", "n": "1"}, "name": "qs", "unit": "m³/s"},
        {"id": "i6", "type": "outp", "x": 490, "y": 80, "name": "h"},
        {"id": "i7", "type": "outp", "x": 490, "y": 240, "name": "qs"}
      ],
      "wires": [
        {"id": "w1", "from": ["i1", 0], "to": ["i2", 0]}, {"id": "w2", "from": ["i2", 0], "to": ["i3", 0]},
        {"id": "w3", "from": ["i3", 0], "to": ["i4", 0]}, {"id": "w4", "from": ["i4", 0], "to": ["i6", 0]},
        {"id": "w5", "from": ["i4", 0], "to": ["i5", 0]}, {"id": "w6", "from": ["i5", 0], "to": ["i2", 1]},
        {"id": "w7", "from": ["i5", 0], "to": ["i7", 0]}
      ]
    }
  },
  "plots": [{"id": "p1", "type": "time", "sigs": ["b2:0", "b3:0"]}],
  "sim": {"tEnd": "3000", "method": "auto", "h": "0.01", "Ts": "0.1"},
  "ui": {"style": "temporel", "names": true, "values": true, "si": true}
}
```

- Inside a def: `blocks`, `wires` and `params`, as in a diagram. Its ports are its `inp` and `outp` blocks: input 0 of the box is the first `inp` of the list, output 0 the first `outp`.
- Inside, only the parameters of that def exist, never those of the main diagram. What comes from outside goes through a value or an input.
- Every line of its `params` that is a number (not an expression) is a value of the box, given in `p` under the same name: a number, in the unit of that line, or an expression of the parameters of the diagram the box is in. Left out: the number of the line.
- Boxes with the same `def` share their interior. A def may hold other boxes, never itself.
- A signal inside a box, in `plots`: `"b2/i5:0"`.

### PID controllers

There is no need to draw a PID: two boxes of the app hold one. Name them with `lib` instead of `def`, without anything in `defs`:

```json
{"id": "b3", "type": "sub", "lib": "std/pid", "x": 300, "y": 80, "name": "PID", "p": {"Kp": "2", "Ki": "1", "Kd": "0.1", "Tf": "0.01"}}
```

- `std/pid` is continuous, `std/pidz` digital (it samples its input at the period `Ts` of the simulation). Input 0: the error e = setpoint − measurement (a `sum` with signs `+-` before it). Output 0: the command u.
- `p`: `Kp`, `Ki`, `Kd`, and `Tf`, the time constant of the filter of the derivative (more than 0 in the continuous one).
- `pid`, beside `p`, holds its choices, all optional: `{"T": true}` to give `Ti` and `Td` in `p` instead of `Ki` and `Kd`; `"P"`, `"I"`, `"D"`: false to switch a part off; `"lim": true` to limit the output between `umin` and `umax` of `p`, with an anti-windup of time `Tt` (`"aw": false` without it).

### State equations in one block (`ss`)

The quickest way to write a whole non-linear system. Inputs and outputs are the ports, in the order written.

```json
{"id": "pend", "type": "ss", "x": 200, "y": 80, "name": "", "unit": "",
 "p": {"mode": "nl", "in": "u", "out": "θ [rad], ω [rad/s]",
       "nl": "θ' = ω\nω' = -g/L*sin(θ) - b*ω + u\nθ(0) = θ0\nω(0) = 0"}}
```

Helper lines are allowed (`q = K*(h1 - h2)`), one equation per line. Linear form: `"mode": "lin"` with `"lin": "A = [0, 1; -k/m, -c/m]\nB = [0; 1/m]\nC = [1, 0]\nD = 0\nx0 = [0; 0]"`.
Prefer separate blocks when the person wants to *see* the loops, `ss` when the equations matter more.

## Parameters and expressions

- One per line, any order: `name = value [unit]   % comment`. A line with only `% title` is a section. Computed values are allowed: `ω0 = sqrt(k/m) [rad/s]`; the dimension is then checked.
- Names: Latin or Greek letters, digits, `_`. Reserved: `t`, `pi`, `π`, `e` and function names. `eps` is 2.2e-16 unless a parameter has that name.
- Units: SI and prefixes, `bar`, `atm`, `L`, `min`, `h`, `°C` (no offset: the same as K), `tr/min`, `rpm`, `%`, `bool` (a logic signal, 0 or 1); compound: `N·s/m`, `J/(kg·K)`, `L/min`.
- Operators: `+ - * / ^`, comparisons (worth 0 or 1), `AND OR XOR NOT` (`&& || !` mean the same as AND, OR, NOT). From the tightest to the loosest: comparisons, NOT, AND, XOR, OR; `!` binds tighter than comparisons, so write `NOT (u > 3)` or `!(u > 3)`. Written between or before values, not as functions. The `*` is always written: `2*x`.
- Functions: {{FUNCTIONS}}. `log` is the natural logarithm. Angles in radians.
- Protect square roots: `sqrt(max(u, 0))`.

## Notes (text cards)

`{"id": "n1", "x": 40, "y": 370, "w": 400, "title": "The model", "text": "Markdown with $LaTeX$ and $$ equations $$"}`. `title` and `text` can also be `{"fr": "…", "en": "…", "es": "…"}`. `"open": false` shows the note folded. Useful pair for teaching: "The model" (equations) and "To try" (two or three changes and what to look at). In JSON, write each LaTeX backslash twice.

## Before you answer

- Every input has one wire; every id in `wires` and `plots` exists.
- Every parameter has its unit, and no sum mixes two quantities (`check.js` lists these as warnings).
- `tEnd` is long enough to see the slowest time constant about five times.
- Initial conditions and limits are physical (no negative level, no negative absolute pressure).
- Compare one value with a hand calculation (steady state, time constant) and tell the person.
