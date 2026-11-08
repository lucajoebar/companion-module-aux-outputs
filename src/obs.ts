import OBSWebSocket, { EventSubscription } from 'obs-websocket-js'
import { createModuleLogger } from '@companion-module/base'
import { VENDOR_NAME, parseFeatures, parseState, type AuxState } from './types.js'

const logger = createModuleLogger('ObsLink')

export type LinkStatus =
	| 'connecting'
	| 'connected'
	| 'disconnected'
	| 'plugin_missing'
	| 'plugin_outdated'
	| 'auth_failed'
	| 'error'

export interface PluginInfo {
	pluginVersion: string
	apiVersion: number
	/** Functions offered by the plugin (plugin 0.7.0 does not send them: base set) */
	features: Set<string>
}

export interface ObsLinkEvents {
	onStatus: (status: LinkStatus, message?: string) => void
	onState: (state: AuxState) => void
	onPluginInfo?: (info: PluginInfo) => void
}

/** Version of the plugin's remote API this module understands (see GetInfo in the plugin) */
export const SUPPORTED_API_VERSION = 1

const RECONNECT_MS = 5000
const RESYNC_MS = 10000
const AUTH_FAILED_CODE = 4009
const RESOURCE_NOT_FOUND_CODE = 600

type RequestData = Record<string, string | number | boolean>

interface ObsError {
	code?: number
	message?: string
}

/**
 * Why a vendor request failed with "resource not found".
 * obs-websocket answers code 600 both when no plugin registered the vendor name and when the
 * plugin is there but does not know the request; only the message tells them apart.
 */
function notFoundKind(e: ObsError): 'vendor' | 'request' | null {
	if (e.code !== RESOURCE_NOT_FOUND_CODE) return null
	return /request/i.test(e.message ?? '') ? 'request' : 'vendor'
}

const MSG_PLUGIN_MISSING =
	'OBS answered, but the Aux Outputs plugin is not registered in obs-websocket. Install or update the plugin (0.7.0 or later) and restart OBS; the OBS log should contain "controllo remoto attivo".'
const MSG_PLUGIN_OUTDATED =
	'The Aux Outputs plugin in OBS is too old for this module. Update the plugin to 0.7.0 or later and restart OBS.'

/**
 * Connection to OBS (obs-websocket 5) and to the vendor API of the Aux Outputs plugin.
 * Reconnects by itself, checks that the plugin is present and compatible, follows its state
 * events, and re-reads the full state now and then in case an event was missed.
 */
export class ObsLink {
	private obs: OBSWebSocket | null = null
	private timer: NodeJS.Timeout | null = null
	private resyncTimer: NodeJS.Timeout | null = null
	private running = false
	private connected = false
	private host = '127.0.0.1'
	private port = 4455
	private password = ''

	constructor(private readonly events: ObsLinkEvents) {}

	get isConnected(): boolean {
		return this.connected
	}

	configure(host: string, port: number, password: string): void {
		const changed = host !== this.host || port !== this.port || password !== this.password
		this.host = host
		this.port = port
		this.password = password
		if (changed && this.running) {
			this.dropConnection()
			this.schedule(0)
		}
	}

	start(): void {
		this.running = true
		this.schedule(0)
	}

	stop(): void {
		this.running = false
		this.clearTimers()
		this.dropConnection()
	}

	/** Sends a vendor request. Rejects with the plugin's error message when it answers success=false. */
	async request(requestType: string, data: RequestData = {}): Promise<Record<string, unknown>> {
		const obs = this.obs
		if (!obs || !this.connected) throw new Error('Not connected to OBS')
		return this.call(obs, requestType, data)
	}

	/** Reads the full state of all outputs */
	async refresh(): Promise<void> {
		const body = await this.request('GetState')
		const state = parseState(body)
		if (state) this.events.onState(state)
	}

	// ---------------------------------------------------------------------------------------

	private async call(obs: OBSWebSocket, requestType: string, data: RequestData): Promise<Record<string, unknown>> {
		const res = await obs.call('CallVendorRequest', {
			vendorName: VENDOR_NAME,
			requestType,
			requestData: data,
		})
		const body = (res.responseData ?? {}) as Record<string, unknown>
		if (body.success === false) throw new Error(String(body.error ?? 'Request failed'))
		return body
	}

	private clearTimers(): void {
		if (this.timer) clearTimeout(this.timer)
		if (this.resyncTimer) clearInterval(this.resyncTimer)
		this.timer = null
		this.resyncTimer = null
	}

	private schedule(delay: number): void {
		if (!this.running) return
		if (this.timer) clearTimeout(this.timer)
		this.timer = setTimeout(() => {
			this.timer = null
			void this.connectOnce()
		}, delay)
	}

	private dropConnection(): void {
		const obs = this.obs
		this.obs = null
		this.connected = false
		if (this.resyncTimer) clearInterval(this.resyncTimer)
		this.resyncTimer = null
		if (obs) {
			obs.removeAllListeners()
			obs.disconnect().catch(() => undefined)
		}
	}

	/** Gives up on this attempt, reports why, and tries again later */
	private fail(obs: OBSWebSocket, status: LinkStatus, message: string): void {
		if (this.obs !== obs) return
		this.dropConnection()
		logger.warn(message)
		this.events.onStatus(status, message)
		this.schedule(RECONNECT_MS)
	}

	private async connectOnce(): Promise<void> {
		if (!this.running) return
		this.events.onStatus('connecting')
		const obs = new OBSWebSocket()
		this.obs = obs

		obs.on('ConnectionClosed', (err) => {
			// While connecting, the failure is reported (with its real reason) by the catch below
			if (this.obs !== obs || !this.connected) return
			logger.info(`Connection to OBS closed: ${err.message}`)
			this.dropConnection()
			this.events.onStatus('disconnected', err.message)
			this.schedule(RECONNECT_MS)
		})
		obs.on('VendorEvent', (ev) => {
			if (ev.vendorName !== VENDOR_NAME || ev.eventType !== 'AuxStateChanged') return
			const state = parseState(ev.eventData)
			if (state) this.events.onState(state)
		})

		// 1) WebSocket connection. Only vendor events are needed: the rest of OBS's events are not sent.
		try {
			await obs.connect(`ws://${this.host}:${this.port}`, this.password || undefined, {
				rpcVersion: 1,
				eventSubscriptions: EventSubscription.Vendors,
			})
		} catch (e) {
			const err = e as ObsError
			if (err.code === AUTH_FAILED_CODE) this.fail(obs, 'auth_failed', 'Wrong OBS WebSocket password')
			else
				this.fail(
					obs,
					'error',
					`Cannot reach OBS at ${this.host}:${this.port} (${err.message || 'no answer'}). Is OBS running with the WebSocket server enabled?`,
				)
			return
		}
		if (this.obs !== obs) return

		// 2) Is the plugin there, and does it speak the same API?
		let info: PluginInfo
		try {
			const body = await this.call(obs, 'GetInfo', {})
			info = {
				pluginVersion: typeof body.pluginVersion === 'string' ? body.pluginVersion : '?',
				apiVersion: Number(body.apiVersion) || 0,
				features: parseFeatures(body.features),
			}
		} catch (e) {
			const kind = notFoundKind(e as ObsError)
			if (kind === 'vendor') this.fail(obs, 'plugin_missing', MSG_PLUGIN_MISSING)
			else if (kind === 'request') this.fail(obs, 'plugin_outdated', MSG_PLUGIN_OUTDATED)
			else this.fail(obs, 'error', `Cannot query the Aux Outputs plugin: ${(e as ObsError).message ?? String(e)}`)
			return
		}
		if (this.obs !== obs) return
		if (info.apiVersion !== SUPPORTED_API_VERSION) {
			const newer = info.apiVersion > SUPPORTED_API_VERSION
			this.fail(
				obs,
				'plugin_outdated',
				`Aux Outputs plugin ${info.pluginVersion} uses remote API ${info.apiVersion}, this module supports API ${SUPPORTED_API_VERSION}. ` +
					(newer ? 'Update this Companion module.' : 'Update the plugin in OBS.'),
			)
			return
		}
		logger.info(
			`Aux Outputs plugin ${info.pluginVersion} found (API ${info.apiVersion}, features: ${[...info.features].join(', ')})`,
		)
		this.events.onPluginInfo?.(info)

		// 3) Full state
		this.connected = true
		try {
			await this.refresh()
		} catch (e) {
			this.fail(obs, 'error', `Cannot read the outputs from the plugin: ${(e as ObsError).message ?? String(e)}`)
			return
		}
		if (this.obs !== obs) return

		this.events.onStatus('connected')
		this.resyncTimer = setInterval(() => {
			this.refresh().catch((e: unknown) => logger.debug(`Resync failed: ${String(e)}`))
		}, RESYNC_MS)
	}
}
