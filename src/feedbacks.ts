import type ModuleInstance from './main.js'
import { NET_CHOICES, SCALE_CHOICES, findAux, type NetProtocol, type ScaleMode } from './types.js'
import { auxField, snapshotField, sourceField } from './actions.js'

export type FeedbacksSchema = {
	on_air: { type: 'boolean'; options: { aux: string } }
	source_is: { type: 'boolean'; options: { aux: string; source: string } }
	scale_is: { type: 'boolean'; options: { aux: string; mode: ScaleMode } }
	monitor_connected: { type: 'boolean'; options: { aux: string } }
	waiting_for_monitor: { type: 'boolean'; options: { aux: string } }
	identify_on: { type: 'boolean'; options: { aux: string } }
	locked: { type: 'boolean'; options: { aux: string } }
	network_on: { type: 'boolean'; options: { aux: string; protocol: NetProtocol } }
	snapshot_active: { type: 'boolean'; options: { snapshot: string } }
	snapshot_last: { type: 'boolean'; options: { snapshot: string } }
}

export const FEEDBACK_IDS = [
	'on_air',
	'source_is',
	'scale_is',
	'monitor_connected',
	'waiting_for_monitor',
	'identify_on',
	'locked',
	'network_on',
	'snapshot_active',
	'snapshot_last',
] as const

export function UpdateFeedbacks(self: ModuleInstance): void {
	const state = self.state
	self.setFeedbackDefinitions({
		on_air: {
			name: 'Output is on air',
			description: 'True while the output is on air on its monitor.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0xff0000, color: 0xffffff },
			options: [auxField(state, false)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.onAir
			},
		},
		source_is: {
			name: 'Output shows source',
			description: 'True when the output shows the chosen scene, source, Program, Preview or black.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x0000ff, color: 0xffffff },
			options: [auxField(state, false), sourceField(state)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				if (!self.connected || !a) return false
				const wanted = feedback.options.source
				if (wanted === '@black' || wanted === '') return a.sourceKind === 'black'
				if (wanted === '@program') return a.sourceKind === 'program'
				if (wanted === '@preview') return a.sourceKind === 'preview'
				return (a.sourceKind === 'scene' || a.sourceKind === 'source') && a.source === wanted
			},
		},
		scale_is: {
			name: 'Output uses scale mode',
			description: 'True when the output uses the chosen scale mode.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x0000ff, color: 0xffffff },
			options: [
				auxField(state, false),
				{
					id: 'mode',
					type: 'dropdown',
					label: 'Scale mode',
					choices: SCALE_CHOICES,
					default: 'fit',
					disableAutoExpression: true,
				},
			],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.scale === feedback.options.mode
			},
		},
		monitor_connected: {
			name: 'Monitor is connected',
			description: 'True while the monitor of this output is connected to the computer. Use "Inverted" to flag a missing monitor.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x006600, color: 0xffffff },
			options: [auxField(state, false)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.monitorPresent
			},
		},
		waiting_for_monitor: {
			name: 'Output waiting for its monitor',
			description: 'True when the output was on air but its monitor is unplugged; it comes back on air when the monitor returns.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0xffff00, color: 0x000000 },
			options: [auxField(state, false)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.wantsOn && !a.onAir
			},
		},
		identify_on: {
			name: 'Output shows the identify screen',
			description: 'True while the identify and test screen is shown on the output.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0xffff00, color: 0x000000 },
			options: [auxField(state, false)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.identify
			},
		},
		network_on: {
			name: 'Output is sent over NDI / OMT',
			description: 'True while the output is being sent to the network with the chosen protocol.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x27ae60, color: 0xffffff },
			options: [
				auxField(state, false),
				{ id: 'protocol', type: 'dropdown', label: 'Protocol', choices: NET_CHOICES, default: 'ndi' },
			],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				const p = feedback.options.protocol === 'omt' ? 'omt' : 'ndi'
				return self.connected && !!a && a[p]
			},
		},
		locked: {
			name: 'Output is locked',
			description: 'True while the output is locked.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0xff8c00, color: 0x000000 },
			options: [auxField(state, false)],
			callback: (feedback) => {
				const a = findAux(self.state, feedback.options.aux)
				return self.connected && !!a && a.locked
			},
		},
		snapshot_active: {
			name: 'Snapshot matches the outputs',
			description:
				'True while the current state of all outputs matches this snapshot (it turns off as soon as something is changed by hand).',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x00cc00, color: 0x000000 },
			options: [snapshotField(state)],
			callback: (feedback) => {
				const s = self.state.snapshots.find((x) => x.name.toLowerCase() === String(feedback.options.snapshot).toLowerCase())
				return self.connected && !!s && s.active
			},
		},
		snapshot_last: {
			name: 'Snapshot was the last recalled',
			description: 'True for the snapshot recalled or saved last, even if the outputs were changed afterwards.',
			type: 'boolean',
			defaultStyle: { bgcolor: 0x006600, color: 0xffffff },
			options: [snapshotField(state)],
			callback: (feedback) => {
				return (
					self.connected &&
					self.state.lastSnapshot !== '' &&
					self.state.lastSnapshot.toLowerCase() === String(feedback.options.snapshot).toLowerCase()
				)
			},
		},
	})
}
