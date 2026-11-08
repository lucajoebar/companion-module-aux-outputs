import type { CompanionPresetDefinitions, CompanionPresetSection } from '@companion-module/base'
import type { ModuleSchema } from './main.js'
import type ModuleInstance from './main.js'
import { auxCount, type AuxState, type ScaleMode } from './types.js'

// In presets Companion replaces the module id with the label of the connection when a preset is dropped on a button
const MODULE_ID = 'obs-aux-outputs'
const v = (name: string): string => `$(${MODULE_ID}:${name})`

const WHITE = 0xffffff
const BLACK = 0x000000
const RED = 0xff0000
const BLUE = 0x0000ff
const YELLOW = 0xffff00

const AUX_EXPR = { isExpression: true as const, value: '$(local:aux)' }
const SOURCE_EXPR = { isExpression: true as const, value: '$(local:source)' }
const AUX_VAR = { variableType: 'simple' as const, variableName: 'aux', startupValue: 1 }
const SOURCE_VAR = { variableType: 'simple' as const, variableName: 'source', startupValue: '' }

type Presets = CompanionPresetDefinitions<ModuleSchema>
type Structure = CompanionPresetSection<ModuleSchema>[]

function auxValues(count: number): { name: string; value: number }[] {
	return Array.from({ length: count }, (_, i) => ({ name: `AUX ${i + 1}`, value: i + 1 }))
}

export function BuildPresets(state: AuxState, label: string = MODULE_ID): { structure: Structure; presets: Presets } {
	const count = auxCount(state)
	const nameVar = v('aux$(local:aux)_name').replace(MODULE_ID, label)
	const stateVar = v('aux$(local:aux)_state').replace(MODULE_ID, label)
	void nameVar
	void stateVar
	const presets: Presets = {}

	// ---- On air toggle -----------------------------------------------------------------------
	presets['aux_on_air'] = {
		type: 'simple',
		name: 'Output on air (toggle)',
		style: {
			text: `${v('aux$(local:aux)_name')}\\n${v('aux$(local:aux)_state')}`,
			size: '14',
			color: WHITE,
			bgcolor: BLACK,
		},
		steps: [{ down: [{ actionId: 'on_air', options: { aux: AUX_EXPR, mode: 'toggle' } }], up: [] }],
		feedbacks: [
			{ feedbackId: 'on_air', options: { aux: AUX_EXPR }, style: { bgcolor: RED, color: WHITE } },
			{ feedbackId: 'waiting_for_monitor', options: { aux: AUX_EXPR }, style: { bgcolor: YELLOW, color: BLACK } },
		],
		localVariables: [AUX_VAR],
	}

	// ---- Black / Program / Preview -----------------------------------------------------------
	const fixedSources: { id: string; source: string; title: string }[] = [
		{ id: 'aux_black', source: '@black', title: 'BLACK' },
		{ id: 'aux_program', source: '@program', title: 'PROGRAM' },
		{ id: 'aux_preview', source: '@preview', title: 'PREVIEW' },
	]
	for (const f of fixedSources) {
		presets[f.id] = {
			type: 'simple',
			name: `Output → ${f.title.toLowerCase()}`,
			style: {
				text: `${v('aux$(local:aux)_name')}\\n${f.title}`,
				size: '14',
				color: WHITE,
				bgcolor: BLACK,
			},
			steps: [{ down: [{ actionId: 'set_source', options: { aux: AUX_EXPR, source: f.source } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'source_is',
					options: { aux: AUX_EXPR, source: f.source },
					style: { bgcolor: BLUE, color: WHITE },
				},
			],
			localVariables: [AUX_VAR],
		}
	}

	// ---- Scale modes -------------------------------------------------------------------------
	const scales: { id: string; mode: ScaleMode; title: string }[] = [
		{ id: 'aux_scale_fit', mode: 'fit', title: 'FIT' },
		{ id: 'aux_scale_fill', mode: 'fill', title: 'FILL' },
		{ id: 'aux_scale_stretch', mode: 'stretch', title: 'STRETCH' },
		{ id: 'aux_scale_center', mode: 'center', title: '1:1' },
	]
	for (const s of scales) {
		presets[s.id] = {
			type: 'simple',
			name: `Output scale: ${s.title}`,
			style: {
				text: `${v('aux$(local:aux)_name')}\\nSCALE ${s.title}`,
				size: '14',
				color: WHITE,
				bgcolor: BLACK,
			},
			steps: [{ down: [{ actionId: 'scale_mode', options: { aux: AUX_EXPR, mode: s.mode } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'scale_is',
					options: { aux: AUX_EXPR, mode: s.mode },
					style: { bgcolor: BLUE, color: WHITE },
				},
			],
			localVariables: [AUX_VAR],
		}
	}

	// ---- One button per scene / source, for each output (templated) -------------------------
	for (const kind of ['scene', 'input'] as const) {
		presets[`aux_${kind}`] = {
			type: 'simple',
			name: kind === 'scene' ? 'Output → scene' : 'Output → source',
			style: { text: '$(local:source)', size: '14', color: WHITE, bgcolor: BLACK },
			steps: [{ down: [{ actionId: 'set_source', options: { aux: AUX_EXPR, source: SOURCE_EXPR } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'source_is',
					options: { aux: AUX_EXPR, source: SOURCE_EXPR },
					style: { bgcolor: BLUE, color: WHITE },
				},
			],
			localVariables: [AUX_VAR, SOURCE_VAR],
		}
	}

	// ---- Whole system ------------------------------------------------------------------------
	presets['all_off'] = {
		type: 'simple',
		name: 'All outputs off',
		style: { text: 'ALL OFF', size: '18', color: WHITE, bgcolor: BLACK },
		steps: [{ down: [{ actionId: 'all_off', options: {} }], up: [] }],
		feedbacks: [],
	}
	presets['all_black'] = {
		type: 'simple',
		name: 'All outputs → black',
		style: { text: 'ALL\\nBLACK', size: '18', color: WHITE, bgcolor: BLACK },
		steps: [{ down: [{ actionId: 'set_source', options: { aux: 'all', source: '@black' } }], up: [] }],
		feedbacks: [],
	}
	presets['all_program'] = {
		type: 'simple',
		name: 'All outputs → Program',
		style: { text: 'ALL\\nPROGRAM', size: '18', color: WHITE, bgcolor: BLACK },
		steps: [{ down: [{ actionId: 'set_source', options: { aux: 'all', source: '@program' } }], up: [] }],
		feedbacks: [],
	}

	// ---- Structure ---------------------------------------------------------------------------
	const perAux = (id: string, name: string, presetId: string) => ({
		id,
		name,
		type: 'template' as const,
		presetId,
		templateVariableName: 'aux',
		templateValues: auxValues(count),
	})

	const structure: Structure = [
		{
			id: 'outputs',
			name: 'Outputs',
			description: 'One button for each output. Change the "aux" local variable of a button to point it at another output.',
			definitions: [
				perAux('on_air', 'On air', 'aux_on_air'),
				perAux('fixed_black', 'Black', 'aux_black'),
				perAux('fixed_program', 'Program', 'aux_program'),
				perAux('fixed_preview', 'Preview', 'aux_preview'),
				perAux('scale_fit', 'Scale: fit', 'aux_scale_fit'),
				perAux('scale_fill', 'Scale: fill', 'aux_scale_fill'),
				perAux('scale_stretch', 'Scale: stretch', 'aux_scale_stretch'),
				perAux('scale_center', 'Scale: 1:1 center', 'aux_scale_center'),
			],
		},
	]

	if (state.scenes.length > 0) {
		structure.push({
			id: 'scenes',
			name: 'Scenes',
			description: 'Send a scene to an output.',
			definitions: Array.from({ length: count }, (_, i) => ({
				id: `scenes_aux_${i + 1}`,
				name: `AUX ${i + 1}`,
				type: 'template' as const,
				presetId: 'aux_scene',
				templateVariableName: 'source',
				templateValues: state.scenes.map((n) => ({ name: n, value: n })),
				commonVariableValues: { aux: i + 1 },
			})),
		})
	}

	if (state.sources.length > 0) {
		structure.push({
			id: 'sources',
			name: 'Sources',
			description: 'Send a single source (camera, capture, media…) to an output.',
			definitions: Array.from({ length: count }, (_, i) => ({
				id: `sources_aux_${i + 1}`,
				name: `AUX ${i + 1}`,
				type: 'template' as const,
				presetId: 'aux_input',
				templateVariableName: 'source',
				templateValues: state.sources.map((n) => ({ name: n, value: n })),
				commonVariableValues: { aux: i + 1 },
			})),
		})
	}

	structure.push({
		id: 'all',
		name: 'All outputs',
		definitions: ['all_off', 'all_black', 'all_program'],
	})

	return { structure, presets }
}

export function UpdatePresets(self: ModuleInstance): void {
	const { structure, presets } = BuildPresets(self.state)
	self.setPresetDefinitions(structure, presets)
}
