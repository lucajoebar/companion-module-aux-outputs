import type { CompanionInputFieldDropdown } from '@companion-module/base'
import type ModuleInstance from './main.js'
import { SCALE_CHOICES, auxChoices, sourceChoices, type AuxState, type ScaleMode } from './types.js'

export type ActionsSchema = {
	set_source: { options: { aux: string; source: string } }
	on_air: { options: { aux: string; mode: 'on' | 'off' | 'toggle' } }
	scale_mode: { options: { aux: string; mode: ScaleMode } }
	all_off: { options: Record<string, never> }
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
			description: 'Turn an aux output on or off, or toggle it.',
			options: [
				auxField(state, true),
				{
					id: 'mode',
					type: 'dropdown',
					label: 'Action',
					choices: [
						{ id: 'toggle', label: 'Toggle' },
						{ id: 'on', label: 'On air' },
						{ id: 'off', label: 'Off' },
					],
					default: 'toggle',
					disableAutoExpression: true,
				},
			],
			callback: async (event) => {
				const mode = event.options.mode
				await self.sendToAux(event.options.aux, 'SetOnAir', mode === 'toggle' ? {} : { onAir: mode === 'on' })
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
			description: 'Turn every aux output off.',
			options: [],
			callback: async () => {
				await self.sendRaw('AllOff', {})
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
