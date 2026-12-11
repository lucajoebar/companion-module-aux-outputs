# Aux Outputs for OBS

Controls the **Aux Outputs for OBS** plugin for OBS Studio: one independent aux video output for each monitor or projector connected to the OBS computer, each showing a scene, a source, OBS Program, OBS Preview or black.

Up to version 0.7 the plugin was called *OBS Aux Outputs*: it is the same plugin, and this module works with both names.

## Setup

1. Install the Aux Outputs for OBS plugin in OBS Studio (OBS 33.0 or later). Snapshots, identify and lock need plugin 1.0.0 or later; with plugin 0.7.0 the other functions work and those actions are skipped with a message in the log.
2. In OBS, open *Tools > WebSocket Server Settings* and enable the server. Note the port (4455 by default) and the password, if you use one.
3. Add a connection with this module and fill in the OBS address, the port and the password.

The connection status explains problems:

- *Authentication failure*: wrong WebSocket password.
- *Connection failure* saying OBS cannot be reached: OBS is not running, the WebSocket server is off, or address/port are wrong.
- *Connection failure* saying the plugin is **not registered**: OBS answers but the Aux Outputs plugin did not register its remote control. It is not installed, not loaded, or it is a version built without remote control (before 0.7.0). Check the OBS log for the line `controllo remoto attivo`.
- *Connection failure* saying the plugin is **too old** (or that this module must be updated): plugin and module speak different versions of the remote API; update the one indicated.

## Choosing an output

Outputs are numbered in the order of the plugin's dock: first the ones with a monitor (AUX 1, AUX 2…), then the network-only ones (NET 1, NET 2…), which exist from plugin 1.1.0.

Every action and feedback has an **Output** field. Pick one from the list, or type:

- a number, such as `1`, for the output called AUX 1 (counted from the left, as in the plugin's dock)
- `all` (actions only), for every output. With *Toggle*, all outputs get the same result: all off if any is on, otherwise all on.
- the monitor id reported by the plugin, for installations where the numbers must never change

The field accepts variables and expressions, so a single button design can be reused for every output (the presets do this with a local variable).

## Actions

| Action | What it does |
|---|---|
| Set output source | Shows a scene, a source, `@program`, `@preview` or `@black` on an output |
| Output on air | Turns an output on, off, or toggles it |
| Set output scale mode | Fit, Fill, Stretch or 1:1 Center |
| All outputs off | Turns off every output that is not locked and removes the identify screens |
| Identify / test screen | Shows or hides the identify and test screen (number, name, monitor, grid, edges, color bars); an output that is off opens only for the test |
| Lock output | Locks or unlocks an output: a locked output ignores every command until unlocked |
| Recall snapshot | Restores a saved state of all outputs; locked outputs are skipped |
| Save snapshot | Saves the current state of all outputs under a name (replaces one with the same name) |
| Delete snapshot | Deletes a snapshot |
| Rename snapshot | Gives a snapshot a new name; it keeps its place in the list |
| Network output (NDI / OMT) | Sends an output to the network over NDI or OMT, stops it, or toggles it. Works without a monitor and while the output is off. NDI needs the NDI runtime (NDI Tools) on the OBS computer (plugin 1.1.0) |
| Network resolution (NDI / OMT) | Resolution of an output's NDI/OMT stream: same as canvas, same as monitor, a preset (4K, 1080p, 720p, vertical) or your own as width x height (plugin 1.2.0) |
| Refresh state from OBS | Reads the state again (done automatically every few seconds and on every change) |

## Feedbacks

| Feedback | True when |
|---|---|
| Output is on air | the output is on air |
| Output shows source | the output shows the chosen scene, source, Program, Preview or black |
| Output uses scale mode | the output uses the chosen scale mode |
| Monitor is connected | the output's monitor is plugged in (use *Inverted* to flag a missing monitor) |
| Output waiting for its monitor | the output was on air but its monitor is unplugged; it returns on air by itself |
| Output shows the identify screen | the identify and test screen is shown on the output |
| Output is locked | the output is locked |
| Output is sent over NDI / OMT | the output is being sent to the network with the chosen protocol |
| Snapshot matches the outputs | the current state of all outputs matches the snapshot (turns off as soon as something is changed by hand) |
| Snapshot was the last recalled | the snapshot was recalled or saved last, even if the outputs were changed since |

## Variables

For each output `n` (1, 2, 3…): `aux<n>_name`, `aux<n>_state` (ON AIR, OFF or WAITING), `aux<n>_source`, `aux<n>_source_label`, `aux<n>_kind`, `aux<n>_scale`, `aux<n>_monitor`, `aux<n>_resolution`, `aux<n>_identify` (1 or 0), `aux<n>_locked` (1 or 0), `aux<n>_ndi` and `aux<n>_omt` (1 or 0), `aux<n>_stream` (network name), `aux<n>_net_resolution`, `aux<n>_network_only` (1 or 0).
Snapshots: `snapshot_count`, `snapshot_last`, `snapshot_active` (the snapshot(s) matching the outputs now), and `snapshot<n>_name` for each position in the list.
General: `connected` (1 or 0), `aux_count`, `plugin_version`, `plugin_features`, `ndi_available` and `omt_available` (1 or 0).

## Presets

Ready-made buttons for every output: on air toggle, Black, Program, Preview, the four scale modes, identify, lock, NDI and OMT, and one button per scene and per source. Every button has an `aux` local variable (and the scene and source buttons have a `source` one) that can be changed to point it at a different output.

Snapshots: one button per saved snapshot, bright green while the outputs match it and dark green when it was recalled last but something changed since, plus a *Save snapshot* button (set its `snapshot` local variable to the name you want).

There are also *All off*, *All black*, *All Program* and *Identify all* buttons.

The presets are rebuilt automatically when outputs, scenes, sources or snapshots change in OBS.
