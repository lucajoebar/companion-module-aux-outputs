import type ModuleInstance from './main.js'
import { DEFAULT_AUX_COUNT, auxCount, sourceLabel, stateText, type AuxState } from './types.js'

export type VariablesSchema = {
	[variableId: string]: string | number | undefined
}

/** Variables are defined for at least this many outputs, so buttons can be prepared before connecting */
function variableCount(state: AuxState): number {
	return Math.max(auxCount(state), DEFAULT_AUX_COUNT)
}

/** Snapshot name variables are defined for at least this many positions */
const SNAPSHOT_SLOTS = 10

function snapshotCount(state: AuxState): number {
	return Math.max(state.snapshots.length, SNAPSHOT_SLOTS)
}

export function UpdateVariableDefinitions(self: ModuleInstance): void {
	const defs: Record<string, { name: string }> = {
		connected: { name: 'Connected to OBS (1 or 0)' },
		aux_count: { name: 'Number of outputs' },
		plugin_version: { name: 'Version of the Aux Outputs plugin in OBS' },
		plugin_features: { name: 'Functions offered by the plugin, comma separated' },
		snapshot_count: { name: 'Number of saved snapshots' },
		snapshot_last: { name: 'Snapshot recalled or saved last' },
		snapshot_active: { name: 'Snapshot(s) matching the current state of the outputs' },
		ndi_available: { name: 'NDI runtime installed on the OBS computer (1 or 0)' },
		omt_available: { name: 'OMT available in the plugin (1 or 0)' },
	}
	for (let i = 1; i <= variableCount(self.state); i++) {
		defs[`aux${i}_name`] = { name: `AUX ${i}: name` }
		defs[`aux${i}_state`] = { name: `AUX ${i}: state (ON AIR, OFF or WAITING)` }
		defs[`aux${i}_source`] = { name: `AUX ${i}: source name (@program, @preview or empty for black)` }
		defs[`aux${i}_source_label`] = { name: `AUX ${i}: source, readable (Black, Program, Preview or the name)` }
		defs[`aux${i}_kind`] = { name: `AUX ${i}: kind of source (black, program, preview, scene or source)` }
		defs[`aux${i}_scale`] = { name: `AUX ${i}: scale mode` }
		defs[`aux${i}_monitor`] = { name: `AUX ${i}: monitor name` }
		defs[`aux${i}_resolution`] = { name: `AUX ${i}: monitor resolution` }
		defs[`aux${i}_identify`] = { name: `AUX ${i}: identify screen shown (1 or 0)` }
		defs[`aux${i}_locked`] = { name: `AUX ${i}: locked (1 or 0)` }
		defs[`aux${i}_ndi`] = { name: `AUX ${i}: sent over NDI (1 or 0)` }
		defs[`aux${i}_omt`] = { name: `AUX ${i}: sent over OMT (1 or 0)` }
		defs[`aux${i}_stream`] = { name: `AUX ${i}: NDI/OMT stream name` }
		defs[`aux${i}_net_resolution`] = { name: `AUX ${i}: NDI/OMT stream resolution (e.g. 1920x1080)` }
		defs[`aux${i}_network_only`] = { name: `AUX ${i}: network-only output without a monitor (1 or 0)` }
	}
	for (let i = 1; i <= snapshotCount(self.state); i++) {
		defs[`snapshot${i}_name`] = { name: `Snapshot ${i}: name` }
	}
	self.setVariableDefinitions(defs)
}

export function UpdateVariableValues(self: ModuleInstance): void {
	const state = self.state
	const values: VariablesSchema = {
		connected: self.connected ? 1 : 0,
		aux_count: state.auxes.length,
		plugin_version: self.pluginVersion,
		plugin_features: [...self.features].join(', '),
		snapshot_count: state.snapshots.length,
		snapshot_last: state.lastSnapshot,
		snapshot_active: state.snapshots
			.filter((s) => s.active)
			.map((s) => s.name)
			.join(', '),
		ndi_available: state.ndiAvailable ? 1 : 0,
		omt_available: state.omtAvailable ? 1 : 0,
	}
	for (let i = 1; i <= variableCount(state); i++) {
		const a = state.auxes.find((x) => x.aux === i)
		values[`aux${i}_name`] = a ? a.name : `AUX ${i}`
		values[`aux${i}_state`] = a ? stateText(a) : ''
		values[`aux${i}_source`] = a ? a.source : ''
		values[`aux${i}_source_label`] = a ? sourceLabel(a) : ''
		values[`aux${i}_kind`] = a ? a.sourceKind : ''
		values[`aux${i}_scale`] = a ? a.scale : ''
		values[`aux${i}_monitor`] = a ? a.monitor : ''
		values[`aux${i}_resolution`] = a ? a.resolution : ''
		values[`aux${i}_identify`] = a?.identify ? 1 : 0
		values[`aux${i}_locked`] = a?.locked ? 1 : 0
		values[`aux${i}_ndi`] = a?.ndi ? 1 : 0
		values[`aux${i}_omt`] = a?.omt ? 1 : 0
		values[`aux${i}_stream`] = a ? a.streamName : ''
		values[`aux${i}_net_resolution`] = a && a.netWidth ? `${a.netWidth}x${a.netHeight}` : ''
		values[`aux${i}_network_only`] = a?.virtual ? 1 : 0
	}
	for (let i = 1; i <= snapshotCount(state); i++) {
		values[`snapshot${i}_name`] = state.snapshots[i - 1]?.name ?? ''
	}
	self.setVariableValues(values)
}
