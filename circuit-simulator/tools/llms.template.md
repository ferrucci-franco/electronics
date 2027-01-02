# Circuit simulator: guide for AI assistants

The circuit simulator ({{SITE}}) draws and simulates electric circuits in the browser: analog circuits (DC, and in time when there are capacitors or inductors), digital sheets (logic blocks) and electrotechnics sheets (AC power, single-phase and three-phase). It has no AI of its own: a person copies this guide to you, tells you what they want, and brings your answer back to the app. This guide is written from the code of the app ({{DATE}}).

## How to deliver a circuit

- Answer with **one** block of JSON (```json … ```) that holds the whole circuit. The person copies your answer and presses, in the app, the AI button (two sparkles, in the top bar) > Paste the answer. The app finds the block in the middle of your text.
- Or give a `.json` file with the same content: AI button > Open a file… (or File > Open file…).
- Always the whole circuit, never only what changed. One circuit in an answer.
- Do not write a link (`#c=…`): only the app makes them.
- The app answers with a list of what it could not read and of what is wrong in the circuit; the person may paste it to you. Put it right and give the whole circuit again.
- If you can run code: `node tools/check.js circuit.json` ({{SITE}}tools/check.js, with the `js/` folder of the app beside it) reads and solves a circuit exactly as the app does, and prints what is wrong or the main results.

## Seven rules that avoid most errors

1. Write the circuit **by nodes**, as below: the parts and, for each terminal of each part, the name of the node it is on. No coordinates and no wires: the app places the parts and draws the wires.
2. Every terminal gets a node. A node that only one terminal names is connected to nothing: the app reports it (it is usually a misspelt name).
3. The ground is the node `GND`. An analog circuit needs it: it is the reference of the voltages. There is no ground part to write.
4. Values are numbers in base units: Ω, F, H, V, A, Hz, s, W — `4700`, `1e-6`. (A string such as `"4.7k"` or `"1u"` is read too.) Percentages are numbers from 0 to 100, angles are in degrees.
5. Only the types of the tables below, with the names of values and terminals exactly as written there (capitals matter). If the circuit needs a part that is not in the tables (a transformer, a relay, a 555, a thyristor…), say so instead of inventing a type.
6. One kind of sheet for a circuit: `analog`, `digital` or `power`. Their parts do not mix.
7. Each part has a short name of its own (`R1`, `C1`, `V1`, `U1`…): the app shows it, and other parts refer to it (`ctrl`, `link`).

## A circuit, by nodes

```json
{
  "app": "circuit-simulator",
  "version": 1,
  "kind": "analog",
  "title": "Voltage divider",
  "parts": [
    {"type": "vsource", "name": "V1", "V": 12, "pins": {"+": "in", "-": "GND"}},
    {"type": "resistor", "name": "R1", "R": 1000, "pins": {"1": "in", "2": "out"}},
    {"type": "resistor", "name": "R2", "R": 2000, "pins": {"1": "out", "2": "GND"}}
  ],
  "tags": ["out"]
}
```

- `app` and `version`: always these two.
- `kind`: `analog` (the default), `digital` or `power`.
- `title`: the name of the tab (40 characters at most).
- `parts`: the list of the parts. A part has its `type`, its `name`, its values (those of the table; one left out keeps its default) and `pins`: for each terminal, the node it is on.
- A node is any short name you choose (`in`, `out`, `n1`, `vcc`…; 12 characters at most), the same name on every terminal that is joined to it. `GND` is the ground.
- `tags` (optional): the nodes whose name is written on the drawing. The others keep their name in the results.
- `notes` (optional): text cards beside the circuit, see below.

The app draws the circuit as a textbook does: the ground as a rail at the bottom, what goes to ground upright on it, what is in series on a row above, from the first source to the right. The person can then move anything.

## Analog sheet (`"kind": "analog"`)

A circuit without capacitor or inductor is solved as a DC circuit (at each instant, when a source varies). With a capacitor or an inductor it is simulated in time, from the initial values `V0` and `I0`, or shown in its steady state.

{{ANALOG}}

- Two-terminal parts without polarity have the terminals `1` and `2`. For the others the names say which is which: `+` and `-`, `A` (anode) and `K` (cathode), `in` and `out`.
- A source that varies: `{"type": "vsource", "name": "V1", "V": 0, "wave": "sine", "amp": 5, "f": 50, "pins": {"+": "in", "-": "GND"}}` is 5 V of amplitude around 0 V at 50 Hz. A square wave from 0 to 5 V: `"V": 5, "lo": 0, "wave": "square", "f": 1000`.
- A dependent source reads a sensor through its name: put a `vsense` (across two nodes) or an `isense` (in series) where the controlling quantity is, name it, and give that name in `ctrl`.
- A transistor that switches a load, a rectifier, a chopper: the switches with `"drive": "clk"` open and close by themselves, no gate circuit is needed.
- The op-amp has no supply terminals: its limits are `Vpos` and `Vneg`.
- Meters are optional: the app shows the voltage and the current of every part anyway.

An RC low-pass filter fed by a square wave:

```json
{
  "app": "circuit-simulator",
  "version": 1,
  "kind": "analog",
  "title": "RC low-pass",
  "parts": [
    {"type": "vsource", "name": "V1", "V": 5, "lo": 0, "wave": "square", "f": 100, "pins": {"+": "in", "-": "GND"}},
    {"type": "resistor", "name": "R1", "R": 1000, "pins": {"1": "in", "2": "out"}},
    {"type": "capacitor", "name": "C1", "C": 1e-6, "pins": {"1": "out", "2": "GND"}}
  ],
  "tags": ["in", "out"]
}
```

An inverting amplifier of gain −10:

```json
{
  "app": "circuit-simulator",
  "version": 1,
  "kind": "analog",
  "title": "Inverting amplifier",
  "parts": [
    {"type": "vsource", "name": "Vin", "V": 0, "wave": "sine", "amp": 0.5, "f": 100, "pins": {"+": "in", "-": "GND"}},
    {"type": "resistor", "name": "R1", "R": 1000, "pins": {"1": "in", "2": "inv"}},
    {"type": "resistor", "name": "Rf", "R": 10000, "pins": {"1": "inv", "2": "out"}},
    {"type": "opamp", "name": "U1", "pins": {"+": "GND", "-": "inv", "out": "out"}},
    {"type": "resistor", "name": "RL", "R": 2000, "pins": {"1": "out", "2": "GND"}}
  ],
  "tags": ["in", "out"]
}
```

## Digital sheet (`"kind": "digital"`)

Logic blocks only. A signal is 0 or 1; a bus is a number of 1 to 16 bits (`bits`). No ground, no supply, no delays.

{{DIGITAL}}

- A node is driven by exactly one output; any number of inputs read it. Two outputs on one node is an error.
- An input must be driven, except those said optional in the table.
- The widths must agree: an output of 4 bits goes to inputs of 4 bits. To go from single wires to a bus, or back, use `dsplit`.
- The terminals of a gate are `in1`, `in2`… and `out`; a block with one input has `in`.
- Optional, beside `parts`: `"radix"`: how the numbers are shown (`hex`, `dec`, `sdec`, `bin`); `"chrono": 1`: the timing diagram is open.

A half adder:

```json
{
  "app": "circuit-simulator",
  "version": 1,
  "kind": "digital",
  "title": "Half adder",
  "parts": [
    {"type": "din", "name": "A", "pins": {"out": "a"}},
    {"type": "din", "name": "B", "pins": {"out": "b"}},
    {"type": "dxor", "name": "X1", "pins": {"in1": "a", "in2": "b", "out": "s"}},
    {"type": "dand", "name": "A1", "pins": {"in1": "a", "in2": "b", "out": "c"}},
    {"type": "dout", "name": "S", "pins": {"in": "s"}},
    {"type": "dout", "name": "C", "pins": {"in": "c"}}
  ]
}
```

## Electrotechnics sheet (`"kind": "power"`)

AC circuits in steady state, read in RMS values and powers (P, Q, S, power factor). The sheet has one network: `"ac": {"f": 50, "V": 230, "U": 400}` (frequency, phase voltage, line voltage; optional, these are the defaults). Every source runs at that frequency.

{{POWER}}

- Also on these sheets, as on an analog sheet: {{POWERTOO}}. Nothing else of the analog sheet (no op-amp, no transistor, no `vsource`).
- The ground is optional here: without it, the reference is the `-` of the first source (the neutral of a three-phase one).
- **Phases are read against a cosine**: a source of RMS value `Vrms` and phase `ph` is v(t) = √2·Vrms·cos(ωt + `ph`), and its phasor has the angle `ph`. Write and explain the phases this way. (The person can choose the sine in the settings of the app: the phases between signals do not change, only the instant t = 0 of the curves.) The `vsource` of an analog sheet stays a sine.
- **What cannot be written by nodes: the clamps of the power analyser.** A clamp sits on a wire of the drawing, and only a drawing says which. Write the circuit without them and tell the person to add the analyser's clamps by hand (the app shows P, Q, S of every load without any instrument).

A single-phase load with its compensation capacitor:

```json
{
  "app": "circuit-simulator",
  "version": 1,
  "kind": "power",
  "title": "Power factor correction",
  "ac": {"f": 50, "V": 230, "U": 400},
  "parts": [
    {"type": "acv", "name": "V1", "Vrms": 230, "pins": {"+": "L", "-": "N"}},
    {"type": "plate1", "name": "Z1", "Un": 230, "Pn": 2000, "cos": 0.7, "pins": {"1": "L", "2": "N"}},
    {"type": "capacitor", "name": "C1", "C": 1e-4, "pins": {"1": "L", "2": "N"}}
  ]
}
```

## Notes (text cards)

`"notes": [{"title": "Voltage divider", "text": "The output is $V_{out} = V_1 \\frac{R_2}{R_1+R_2}$."}]` puts a card under the circuit. The text takes a little Markdown (`**bold**`, `- lists`) and LaTeX between `$…$` (in a line) or `$$…$$` (on its own line); in JSON every backslash is doubled. Write them in the language of the person.

## What the app does, and what it does not

- It places and wires what you write by nodes. The person can press Prettify, move the parts and redraw.
- It shows voltages, currents and powers of every part, the node voltages, the oscilloscope in time, the Thévenin equivalent, plots against a value or against time and, on an electrotechnics sheet, the phasors and the triangles (powers, impedances) as views of the window of the plots. None of these is part of what you write: the person opens them in the app.
- No transformer, no coupled inductors, no relay, no thyristor or triac, no integrated circuit other than the op-amp, no transmission line, no analog/digital mix.
- A circuit of a few dozen parts is comfortable; beyond that the drawing the app makes becomes hard to read.

## When you are given a circuit

The person may hand you their circuit, written by nodes by the app, each part with the place it has on their drawing: `"at": [x, y]` (grid units, y downwards), `"rot"` (quarter turns clockwise, 0 to 3) and sometimes `"flip": true`. Give it back whole. Keep `at`, `rot` and `flip` of the parts you do not move, so that their drawing stays as it was; a part you add needs no place (the app finds one), and the wires are always drawn again by the app. If you change the circuit deeply, drop every `at`: the app then draws it afresh.

## The other format: by position (the file of the app)

The files the app saves say where everything is, wires included. **Do not write this format** unless you are given a circuit in it and asked to keep its drawing; a language model places wires badly, and one wire that misses its terminal by one square breaks the circuit.

```json
{"app": "circuit-simulator", "version": 1, "circuit": {
  "comps": [
    {"id": "c1", "type": "vsource", "name": "V1", "x": 0, "y": 4, "rot": 1, "flip": false, "props": {"V": 12}},
    {"id": "c2", "type": "resistor", "name": "R1", "x": 6, "y": 0, "rot": 0, "flip": false, "props": {"R": 1000}},
    {"id": "c3", "type": "resistor", "name": "R2", "x": 12, "y": 4, "rot": 1, "flip": false, "props": {"R": 2000}},
    {"id": "c4", "type": "ground", "name": "", "x": 0, "y": 8, "rot": 0, "flip": false, "props": {}}
  ],
  "wires": [
    {"id": "w1", "x1": 0, "y1": 2, "x2": 0, "y2": 0}, {"id": "w2", "x1": 0, "y1": 0, "x2": 4, "y2": 0},
    {"id": "w3", "x1": 8, "y1": 0, "x2": 12, "y2": 0}, {"id": "w4", "x1": 12, "y1": 0, "x2": 12, "y2": 2},
    {"id": "w5", "x1": 0, "y1": 6, "x2": 0, "y2": 8}, {"id": "w6", "x1": 0, "y1": 8, "x2": 12, "y2": 8},
    {"id": "w7", "x1": 12, "y1": 8, "x2": 12, "y2": 6}
  ]
}}
```

- Everything is on a grid of whole numbers, x to the right, y **downwards**. A part is at `x`, `y` (its centre), turned by `rot` quarter turns clockwise (0 to 3); `flip: true` mirrors it top to bottom before the turn. Its values are in `props`. A sheet that is not analog has `"kind"` inside `circuit`.
- A wire is a straight piece from (`x1`, `y1`) to (`x2`, `y2`), horizontal or vertical. Wires are joined where one ends on the end of another, on a terminal, or anywhere on another wire. Two wires that merely cross are **not** joined.
- A terminal is connected when a wire ends exactly on it (or passes over it). Where the terminals of a part are, for a part at (0, 0); add `x` and `y`:

{{GEOMETRY}}

  (The blocks of a digital sheet change size with `bits`, `n` and `ranges`: these are the places for the default values. Where types share a line and their terminals have other names, the numbers are their place in the list of the tables above.)
- The ground is a part here (`ground`, one terminal, at its own `x`, `y`).

## Before you answer

- One ```json block, the whole circuit, `"app": "circuit-simulator"` and `"version": 1`.
- Every part: a type of the tables, a name of its own, every terminal on a node.
- No node named by one terminal only. `GND` in an analog circuit.
- Values as numbers in base units; the names of values and terminals as in the tables.
- Say in a sentence or two what the circuit does and what the person should look at (which voltage, which plot); do not describe the JSON.
