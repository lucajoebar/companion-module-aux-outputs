# OBS Aux Outputs

Controls the **OBS Aux Outputs** plugin for OBS Studio: one independent aux video output for each monitor or projector connected to the OBS computer, each showing a scene, a source, OBS Program, OBS Preview or black.

## Setup

1. Install the OBS Aux Outputs plugin in OBS Studio (version 30 or later).
2. In OBS, open *Tools > WebSocket Server Settings* and enable the server. Note the port (4455 by default) and the password, if you use one.
3. Add a connection with this module and fill in the OBS address, the port and the password.

The connection status explains problems:

- *Authentication failure*: wrong WebSocket password.
- *Connection failure* saying OBS cannot be reached: OBS is not running, the WebSocket server is off, or address/port are wrong.
- *Connection failure* saying the plugin is **not registered**: OBS answers but the Aux Outputs plugin did not register its remote control. It is not installed, not loaded, or it is a version built without remote control (before 0.7.0). Check the OBS log for the line `controllo remoto attivo`.
- *Connection failure* saying the plugin is **too old** (or that this module must be updated): plugin and module speak different versions of the remote API; update the one indicated.

## Choosing an output

Every action and feedback has an **Output** field. Pick one from the list, or type:

- a number, such as `1`, for the output called AUX 1 (counted from the left, as in the plugin's dock)
- `all` (actions only), for every output
- the monitor id reported by the plugin, for installations where the numbers must never change

The field accepts variables and expressions, so a single button design can be reused for every output (the presets do this with a local variable).

## Actions

| Action | What it does |
|---|---|
| Set output source | Shows a scene, a source, `@program`, `@preview` or `@black` on an output |
| Output on air | Turns an output on, off, or toggles it |
| Set output scale mode | Fit, Fill, Stretch or 1:1 Center |
| All outputs off | Turns every output off |
| Refresh state from OBS | Reads the state again (done automatically every few seconds and on every change) |

## Feedbacks

| Feedback | True when |
|---|---|
| Output is on air | the output is on air |
| Output shows source | the output shows the chosen scene, source, Program, Preview or black |
| Output uses scale mode | the output uses the chosen scale mode |
| Monitor is connected | the output's monitor is plugged in (use *Inverted* to flag a missing monitor) |
| Output waiting for its monitor | the output was on air but its monitor is unplugged; it returns on air by itself |

## Variables

For each output `n` (1, 2, 3…): `aux<n>_name`, `aux<n>_state` (ON AIR, OFF or WAITING), `aux<n>_source`, `aux<n>_source_label`, `aux<n>_kind`, `aux<n>_scale`, `aux<n>_monitor`, `aux<n>_resolution`.
General: `connected` (1 or 0), `aux_count` and `plugin_version`.

## Presets

Ready-made buttons for every output: on air toggle, Black, Program, Preview, the four scale modes, and one button per scene and per source. Every button has an `aux` local variable (and the scene and source buttons have a `source` one) that can be changed to point it at a different output. There are also *All off*, *All black* and *All Program* buttons.

The presets are rebuilt automatically when outputs, scenes or sources change in OBS.
