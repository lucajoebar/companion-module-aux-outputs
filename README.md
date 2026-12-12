# companion-module-aux-outputs

🇬🇧 English · 🇮🇹 [Italiano](README.it.md)

A [Bitfocus Companion](https://bitfocus.com/companion) connection module for the [**Aux Outputs for OBS**](https://github.com/lucajoebar/aux-outputs-for-obs) plugin: one independent aux video output per connected monitor, controlled from Stream Deck or any Companion surface.

It talks to OBS through obs-websocket (built into OBS Studio 28 and later) using the plugin's `obs-aux-outputs` vendor API, and offers actions, feedbacks, variables and presets. See [companion/HELP.md](companion/HELP.md) for the full list.

- Requires Companion 5.1 or later (built with module API 2.2) and the Aux Outputs for OBS plugin 0.7.0 or later (the first version with remote control). Snapshots, identify and lock need plugin 1.0.0: with an older plugin those actions are skipped with a message in the log, everything else works.
- Reconnects by itself, keeps the state in sync through the plugin's `AuxStateChanged` event, and re-reads it every 10 seconds as a safety net.

## Install

1. Get `obs-aux-outputs-<version>.tgz` (do not extract it).
2. In Companion: *Modules > Import module package* and select the file.
3. Add a connection of this module and enter the OBS address, port and password.

## Build from source

```
npm install
npm run package      # builds and creates obs-aux-outputs-<version>.tgz
npm test             # builds and runs the tests against a mock OBS WebSocket server
```

Node.js 22 or later is required. `npm run dev` recompiles on change.

## Layout

- `src/main.ts`: the module, state handling, status
- `src/obs.ts`: connection to OBS, vendor requests, events, reconnection
- `src/types.ts`: state parsing and helpers shared by the rest
- `src/actions.ts`, `src/feedbacks.ts`, `src/variables.ts`, `src/presets.ts`: what the module offers
- `test/mock-test.mjs`: tests against a mock OBS that behaves like the plugin
- `companion/`: manifest and help shown inside Companion

Before publishing, edit `companion/manifest.json` (maintainer name and email, repository and bugs URLs).

## License

MIT
