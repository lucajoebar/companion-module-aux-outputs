# OBS Aux Matrix Companion module

Control the [OBS Aux Outputs plugin](https://github.com/lucajoebar/aux-outputs-for-obs) from Bitfocus Companion over OBS WebSocket 5.

## Requirements

- OBS Studio 30 or later
- OBS WebSocket 5 enabled (included with modern OBS)
- A build of OBS Aux Outputs with its Companion vendor API enabled

Configure the OBS WebSocket host, port (default `4455`) and password in the module connection settings. The plugin API uses the vendor `obs-aux-outputs`; it is not the standard OBS WebSocket API alone.

## Actions

- Set an AUX output source (Black, Program, Preview, scene, or video source)
- Set scale mode (Fit, Fill, Stretch, 1:1 Center)
- Set output state (On air, Off, Toggle)

## Feedbacks and variables

The module provides on-air/off-air feedbacks and variables for output count, name, source, and state. Output state/source lists refresh once per second.
