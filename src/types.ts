import type { DropdownChoice } from '@companion-module/base'

/** Name under which the OBS plugin registers itself in obs-websocket */
export const VENDOR_NAME = 'obs-aux-outputs'

export type ScaleMode = 'fit' | 'fill' | 'stretch' | 'center'
export type SourceKind = 'black' | 'program' | 'preview' | 'scene' | 'source'

export const SCALE_CHOICES: DropdownChoice<ScaleMode>[] = [
	{ id: 'fit', label: 'Fit' },
	{ id: 'fill', label: 'Fill' },
	{ id: 'stretch', label: 'Stretch' },
	{ id: 'center', label: '1:1 Center' },
]

export interface AuxInfo {
	aux: number
	screen: string
	monitor: string
	resolution: string
	name: string
	source: string
	sourceKind: SourceKind
	scale: ScaleMode
	onAir: boolean
	wantsOn: boolean
	monitorPresent: boolean
}

export interface AuxState {
	auxes: AuxInfo[]
	scenes: string[]
	sources: string[]
}

/** Number of outputs offered in dropdowns and presets before OBS has told us the real number */
export const DEFAULT_AUX_COUNT = 4

export function emptyState(): AuxState {
	return { auxes: [], scenes: [], sources: [] }
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string {
	return typeof v === 'string' ? v : ''
}

const KINDS: SourceKind[] = ['black', 'program', 'preview', 'scene', 'source']
const SCALES: ScaleMode[] = ['fit', 'fill', 'stretch', 'center']

function names(v: unknown): string[] {
	if (!Array.isArray(v)) return []
	return v.map((x) => (isRecord(x) ? str(x.name) : '')).filter((n) => n !== '')
}

/** Reads the data returned by GetState (or carried by AuxStateChanged). Returns null if it is not valid. */
export function parseState(raw: unknown): AuxState | null {
	if (!isRecord(raw) || !Array.isArray(raw.auxes)) return null
	const auxes: AuxInfo[] = []
	for (const item of raw.auxes) {
		if (!isRecord(item)) continue
		const aux = Number(item.aux)
		if (!Number.isInteger(aux) || aux < 1) continue
		const kind = str(item.sourceKind) as SourceKind
		const scale = str(item.scale) as ScaleMode
		auxes.push({
			aux,
			screen: str(item.screen),
			monitor: str(item.monitor),
			resolution: str(item.resolution),
			name: str(item.name) || `AUX ${aux}`,
			source: str(item.source),
			sourceKind: KINDS.includes(kind) ? kind : 'black',
			scale: SCALES.includes(scale) ? scale : 'fit',
			onAir: item.onAir === true,
			wantsOn: item.wantsOn === true,
			monitorPresent: item.monitorPresent !== false,
		})
	}
	auxes.sort((a, b) => a.aux - b.aux)
	return { auxes, scenes: names(raw.scenes), sources: names(raw.sources) }
}

/** An output can be addressed by its number ("1") or by the monitor id returned by GetState */
export function targetOf(value: string | number): { aux?: number; screen?: string } {
	const text = String(value).trim()
	const n = Number(text)
	if (text !== '' && Number.isInteger(n) && n > 0) return { aux: n }
	return { screen: text }
}

export function findAux(state: AuxState, value: string | number): AuxInfo | undefined {
	const t = targetOf(value)
	return state.auxes.find((a) => (t.aux !== undefined ? a.aux === t.aux : a.screen === t.screen))
}

export function sourceLabel(a: Pick<AuxInfo, 'sourceKind' | 'source'>): string {
	switch (a.sourceKind) {
		case 'black':
			return 'Black'
		case 'program':
			return 'Program'
		case 'preview':
			return 'Preview'
		default:
			return a.source
	}
}

export function stateText(a: Pick<AuxInfo, 'onAir' | 'wantsOn'>): 'ON AIR' | 'WAITING' | 'OFF' {
	if (a.onAir) return 'ON AIR'
	return a.wantsOn ? 'WAITING' : 'OFF'
}

/** Changes when the shape of the data changes (outputs, names, scenes, sources): then dropdowns and presets are rebuilt */
export function stateSignature(s: AuxState): string {
	return JSON.stringify([s.auxes.map((a) => [a.aux, a.name, a.monitor]), s.scenes, s.sources])
}

export function auxChoices(state: AuxState, includeAll: boolean): DropdownChoice<string>[] {
	const list: DropdownChoice<string>[] = []
	if (includeAll) list.push({ id: 'all', label: 'All outputs' })
	if (state.auxes.length === 0) {
		for (let i = 1; i <= DEFAULT_AUX_COUNT; i++) list.push({ id: String(i), label: `AUX ${i}` })
	} else {
		for (const a of state.auxes) {
			list.push({ id: String(a.aux), label: `${a.aux}: ${a.name} (${a.monitor || 'monitor missing'})` })
		}
	}
	return list
}

export function sourceChoices(state: AuxState): DropdownChoice<string>[] {
	return [
		{ id: '@black', label: 'Black' },
		{ id: '@program', label: 'OBS Program' },
		{ id: '@preview', label: 'OBS Preview' },
		...state.scenes.map((n) => ({ id: n, label: `[Scene] ${n}` })),
		...state.sources.map((n) => ({ id: n, label: `[Source] ${n}` })),
	]
}

export function auxCount(state: AuxState): number {
	return state.auxes.length > 0 ? Math.max(...state.auxes.map((a) => a.aux)) : DEFAULT_AUX_COUNT
}
