import type { CompanionInputFieldDropdown } from '@companion-module/base'
import type ModuleInstance from './main.js'
import {
	NET_CHOICES,
	NET_RESOLUTION_CHOICES,
	SCALE_CHOICES,
	auxChoices,
	snapshotChoices,
	sourceChoices,
	type AuxState,
	type NetProtocol,
	type ScaleMode,
} from './types.js'

type Mode = 'on' | 'off' | 'toggle'

export type ActionsSchema = {
	set_source: { options: { aux: string; source: string } }
	on_air: { options: { aux: string; mode: Mode } }
	scale_mode: { options: { aux: string; mode: ScaleMode } }
	all_off: { options: Record<string, never> }
	identify: { options: { aux: string; mode: Mode } }
	lock: { options: { aux: string; mode: Mode } }
	network: { options: { aux: string; protocol: NetProtocol; mode: Mode } }
	network_resolution: { options: { aux: string; resolution: string } }
	snapshot_recall: { options: { snapshot: string } }
	snapshot_save: { options: { name: string } }
	snapshot_delete: { options: { snapshot: string } }
	snapshot_rename: { options: { snapshot: string; name: string } }
	refresh_state: { options: Record<string, never> }
}

const AUX_HELP =
	'Pick an output, or type its number (for example 1). A variable or expression also works. The monitor id shown by the plugin can be used too.'

export function auxField(state: AuxState, includeAll: boolean): CompanionInputFieldDropdown<'aux'> {
	const choices = auxChoices(state, includeAll)
	return {
		id: 'aux',
		type: 'dropdown',
		label: 'Output',
		choices,
		default: choices[0].id,
		allowCustom: true,
		description: AUX_HELP,
		expressionDescription: 'An output number such as 1, "all", or a monitor id',
	}
}

export function sourceField(state: AuxState): CompanionInputFieldDropdown<'source'> {
	return {
		id: 'source',
		type: 'dropdown',
		label: 'Source',
		choices: sourceChoices(state),
		default: '@black',
		allowCustom: true,
		minChoicesForSearch: 8,
		description: 'A scene or source name, or one of @black, @program, @preview.',
		expressionDescription: 'The exact name of a scene or source, or @black / @program / @preview',
	}
}

export function snapshotField(state: AuxState): CompanionInputFieldDropdown<'snapshot'> {
	const choices = snapshotChoices(state)
	return {
		id: 'snapshot',
		type: 'dropdown',
		label: 'Snapshot',
		choices,
		default: choices[0]?.id ?? '',
		allowCustom: true,
		minChoicesForSearch: 8,
		description: 'A snapshot saved in OBS (pick it, or type its exact name).',
		expressionDescription: 'The exact name of a snapshot saved in OBS',
	}
}

function modeField(onLabel: string, offLabel: string): CompanionInputFieldDropdown<'mode', Mode> {
	return {
		id: 'mode',
		type: 'dropdown',
		label: 'Action',
		choices: [
			{ id: 'toggle', label: 'Toggle' },
			{ id: 'on', label: onLabel },
			{ id: 'off', label: offLabel },
		],
		default: 'toggle',
		disableAutoExpression: true,
	}
}

export function UpdateActions(self: ModuleInstance): void {
	const state = self.state
	self.setActionDefinitions({
		set_source: {
			name: 'Set output source',
			description: 'Choose what an aux output shows: a scene, a source, OBS Program, OBS Preview or black.',
			options: [auxField(state, true), sourceField(state)],
			callback: async (event) => {
				await self.sendToAux(event.options.aux, 'SetSource', { source: event.options.source })
			},
		},
		on_air: {
			name: 'Output on air',
			description:
				'Turn an aux output on or off, or toggle it. With "All outputs", toggle turns all off if any is on, otherwise all on.',
			options: [auxField(state, true), modeField('On air', 'Off')],
			callback: async (event) => {
				await self.sendModeToAux(event.options.aux, 'SetOnAir', 'onAir', event.options.mode, 'onAir')
			},
		},
		scale_mode: {
			name: 'Set output scale mode',
			description: 'How the picture is fitted to the monitor.',
			options: [
				auxField(state, true),
				{
					id: 'mode',
					type: 'dropdown',
					label: 'Scale mode',
					choices: SCALE_CHOICES,
					default: 'fit',
					disableAutoExpression: true,
				},
			],
			callback: async (event) => {
				await self.sendToAux(event.options.aux, 'SetScaleMode', { mode: event.options.mode })
			},
		},
		all_off: {
			name: 'All outputs off',
			description: 'Turn every output that is not locked off, and remove the identify screens.',
			options: [],
			callback: async () => {
				await self.sendRaw('AllOff', {})
			},
		},
		identify: {
			name: 'Identify / test screen',
			description:
				'Show the identify and test screen (number, name, monitor, grid, edges, color bars) on an output. An output that is off opens only for the test. Locked outputs are skipped.',
			options: [auxField(state, true), modeField('Show', 'Hide')],
			callback: async (event) => {
				if (!self.supports('identify', 'Identify')) return
				await self.sendModeToAux(event.options.aux, 'SetIdentify', 'on', event.options.mode, 'identify')
			},
		},
		lock: {
			name: 'Lock output',
			description:
				'A locked output ignores every command (Companion, panel, snapshots, hotkeys, all off) until it is unlocked.',
			options: [auxField(state, true), modeField('Lock', 'Unlock')],
			callback: async (event) => {
				if (!self.supports('lock', 'Lock')) return
				await self.sendModeToAux(event.options.aux, 'SetLock', 'locked', event.options.mode, 'locked')
			},
		},
		network: {
			name: 'Network output (NDI / OMT)',
			description:
				'Send an output to the network over NDI or OMT, stop it, or toggle it. It works without a monitor and while the output is off. NDI needs the NDI runtime on the OBS computer.',
			options: [
				auxField(state, true),
				{
					id: 'protocol',
					type: 'dropdown',
					label: 'Protocol',
					choices: NET_CHOICES,
					default: 'ndi',
				},
				modeField('Send', 'Stop'),
			],
			callback: async (event) => {
				const p = event.options.protocol === 'omt' ? 'omt' : 'ndi'
				if (!self.supports(p, p === 'ndi' ? 'NDI output' : 'OMT output')) return
				await self.sendNetworkToAux(event.options.aux, p, event.options.mode)
			},
		},
		network_resolution: {
			name: 'Network resolution (NDI / OMT)',
			description:
				'Resolution of the NDI/OMT stream of an output. Pick one or type your own as width x height (for example 1920x1080). The stream keeps running.',
			options: [
				auxField(state, true),
				{
					id: 'resolution',
					type: 'dropdown',
					label: 'Resolution',
					choices: NET_RESOLUTION_CHOICES,
					default: 'canvas',
					allowCustom: true,
					regex: '/^(canvas|monitor|\\d{2,5}\\s*[x*]\\s*\\d{2,5})$/i',
				},
			],
			callback: async (event) => {
				if (!self.supports('netresolution', 'Network resolution')) return
				await self.sendToAux(event.options.aux, 'SetNetworkResolution', {
					resolution: String(event.options.resolution).trim(),
				})
			},
		},
		snapshot_recall: {
			name: 'Recall snapshot',
			description:
				'Restore a saved state of all outputs. Locked outputs are skipped; outputs whose monitor is unplugged get it when the monitor returns.',
			options: [snapshotField(state)],
			callback: async (event) => {
				if (!self.supports('snapshots', 'Recall snapshot')) return
				await self.sendRaw('RecallSnapshot', { name: event.options.snapshot })
			},
		},
		snapshot_save: {
			name: 'Save snapshot',
			description: 'Save the current state of all outputs under this name (an existing snapshot with the same name is replaced).',
			options: [
				{
					id: 'name',
					type: 'textinput',
					label: 'Snapshot name',
					default: 'Snapshot 1',
					minLength: 1,
					useVariables: true,
				},
			],
			callback: async (event) => {
				if (!self.supports('snapshots', 'Save snapshot')) return
				await self.sendRaw('SaveSnapshot', { name: event.options.name })
			},
		},
		snapshot_delete: {
			name: 'Delete snapshot',
			description: 'Delete a saved snapshot.',
			options: [snapshotField(state)],
			callback: async (event) => {
				if (!self.supports('snapshots', 'Delete snapshot')) return
				await self.sendRaw('DeleteSnapshot', { name: event.options.snapshot })
			},
		},
		snapshot_rename: {
			name: 'Rename snapshot',
			description: 'Give a snapshot a new name. It keeps its place in the list, so buttons that recall it by position keep working.',
			options: [
				snapshotField(state),
				{
					id: 'name',
					type: 'textinput',
					label: 'New name',
					default: '',
					minLength: 1,
					useVariables: true,
				},
			],
			callback: async (event) => {
				if (!self.supports('snapshots', 'Rename snapshot')) return
				await self.sendRaw('RenameSnapshot', { name: event.options.snapshot, newName: event.options.name })
			},
		},
		refresh_state: {
			name: 'Refresh state from OBS',
			description: 'Read the state of all outputs again (done automatically every few seconds).',
			options: [],
			callback: async () => {
				await self.link.refresh()
			},
		},
	})
}
