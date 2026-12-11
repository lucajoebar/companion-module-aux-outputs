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
	identify: boolean
	locked: boolean
	/** Network-only output (NET n), without a monitor (plugin 1.1.0) */
	virtual: boolean
	/** Default name: AUX n or NET n */
	label: string
	/** Sending over NDI / OMT (plugin 1.1.0) */
	ndi: boolean
	omt: boolean
	/** Name of the NDI/OMT stream */
	streamName: string
	/** Network resolution setting: canvas, monitor or WxH, and the resulting size (plugin 1.2.0) */
	netResolution: string
	netWidth: number
	netHeight: number
}

export type NetProtocol = 'ndi' | 'omt'
export const NET_RESOLUTION_CHOICES: DropdownChoice<string>[] = [
	{ id: 'canvas', label: 'Same as canvas' },
	{ id: 'monitor', label: 'Same as monitor' },
	{ id: '3840x2160', label: '3840 × 2160' },
	{ id: '1920x1080', label: '1920 × 1080' },
	{ id: '1280x720', label: '1280 × 720' },
	{ id: '1080x1920', label: '1080 × 1920 vertical' },
	{ id: '2160x3840', label: '2160 × 3840 vertical' },
]

export const NET_CHOICES: DropdownChoice<NetProtocol>[] = [
	{ id: 'ndi', label: 'NDI' },
	{ id: 'omt', label: 'OMT' },
]

export interface SnapshotInfo {
	name: string
	index: number
	/** The current state of all outputs matches this snapshot */
	active: boolean
}

export interface AuxState {
	auxes: AuxInfo[]
	scenes: string[]
	sources: string[]
	snapshots: SnapshotInfo[]
	lastSnapshot: string
	/** NDI runtime installed on the OBS computer / OMT libraries present (plugin 1.1.0) */
	ndiAvailable: boolean
	omtAvailable: boolean
}

/**
 * Functions a plugin may offer (GetInfo "features"). Plugin 0.7.0 does not send the list:
 * it has the base set. A module action whose feature is missing is skipped with a log message.
 */
export type Feature =
	| 'outputs'
	| 'sources'
	| 'onair'
	| 'scale'
	| 'alloff'
	| 'identify'
	| 'lock'
	| 'snapshots'
	| 'hotkeys'
	| 'ndi'
	| 'omt'
	| 'netresolution'
export const BASE_FEATURES: Feature[] = ['outputs', 'sources', 'onair', 'scale', 'alloff']
/** Plugin version that introduced each feature beyond the base set, for log messages */
export const FEATURE_SINCE: Partial<Record<Feature, string>> = {
	identify: '1.0.0',
	lock: '1.0.0',
	snapshots: '1.0.0',
	hotkeys: '1.0.0',
	ndi: '1.1.0',
	omt: '1.1.0',
	netresolution: '1.2.0',
}

/** Number of outputs offered in dropdowns and presets before OBS has told us the real number */
export const DEFAULT_AUX_COUNT = 4

export function emptyState(): AuxState {
	return {
		auxes: [],
		scenes: [],
		sources: [],
		snapshots: [],
		lastSnapshot: '',
		ndiAvailable: false,
		omtAvailable: false,
	}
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
			identify: item.identify === true,
			locked: item.locked === true,
			virtual: item.virtual === true,
			label: str(item.label) || `AUX ${aux}`,
			ndi: item.ndi === true,
			omt: item.omt === true,
			streamName: str(item.streamName),
			netResolution: str(item.netResolution) || 'canvas',
			netWidth: Number(item.netWidth) || 0,
			netHeight: Number(item.netHeight) || 0,
		})
	}
	auxes.sort((a, b) => a.aux - b.aux)

	const snapshots: SnapshotInfo[] = []
	if (Array.isArray(raw.snapshots)) {
		for (const s of raw.snapshots) {
			if (!isRecord(s) || str(s.name) === '') continue
			snapshots.push({ name: str(s.name), index: Number(s.index) || snapshots.length + 1, active: s.active === true })
		}
	}
	return {
		auxes,
		scenes: names(raw.scenes),
		sources: names(raw.sources),
		snapshots,
		lastSnapshot: str(raw.lastSnapshot),
		ndiAvailable: raw.ndiAvailable === true,
		omtAvailable: raw.omtAvailable === true,
	}
}

/** Reads the feature list of GetInfo: [{"name":"identify"}, …] or ["identify", …]; missing = plugin 0.7.0 */
export function parseFeatures(raw: unknown): Set<string> {
	if (!Array.isArray(raw)) return new Set(BASE_FEATURES)
	const out = new Set<string>()
	for (const f of raw) {
		const name = isRecord(f) ? str(f.name) : str(f)
		if (name) out.add(name)
	}
	return out
}

/**
 * Toggling "all" outputs at once: if any output is on (for that property), turn all off;
 * otherwise turn all on. Toggling each output separately would leave them mixed.
 */
export function allToggleTarget(state: AuxState, field: 'onAir' | 'identify' | 'locked' | NetProtocol): boolean {
	return !state.auxes.some((a) => a[field])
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
	return JSON.stringify([
		s.auxes.map((a) => [a.aux, a.name, a.monitor, a.virtual]),
		s.scenes,
		s.sources,
		s.snapshots.map((x) => x.name),
	])
}

export function auxChoices(state: AuxState, includeAll: boolean): DropdownChoice<string>[] {
	const list: DropdownChoice<string>[] = []
	if (includeAll) list.push({ id: 'all', label: 'All outputs' })
	if (state.auxes.length === 0) {
		for (let i = 1; i <= DEFAULT_AUX_COUNT; i++) list.push({ id: String(i), label: `AUX ${i}` })
	} else {
		for (const a of state.auxes) {
			const where = a.virtual ? 'network only' : a.monitor || 'monitor missing'
			list.push({ id: String(a.aux), label: `${a.aux}: ${a.name} (${where})` })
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

export function snapshotChoices(state: AuxState): DropdownChoice<string>[] {
	return state.snapshots.map((s) => ({ id: s.name, label: `${s.index}: ${s.name}` }))
}

export function auxCount(state: AuxState): number {
	return state.auxes.length > 0 ? Math.max(...state.auxes.map((a) => a.aux)) : DEFAULT_AUX_COUNT
}
