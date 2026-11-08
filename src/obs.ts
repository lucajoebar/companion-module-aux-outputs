import OBSWebSocket from 'obs-websocket-js'
import { createModuleLogger } from '@companion-module/base'
import { VENDOR_NAME, parseState, type AuxState } from './types.js'

const logger = createModuleLogger('ObsLink')

export type LinkStatus = 'connecting' | 'connected' | 'disconnected' | 'plugin_missing' | 'auth_failed' | 'error'

export interface ObsLinkEvents {
	onStatus: (status: LinkStatus, message?: string) => void
	onState: (state: AuxState) => void
}

const RECONNECT_MS = 5000
const RESYNC_MS = 10000
const AUTH_FAILED_CODE = 4009
const RESOURCE_NOT_FOUND_CODE = 600

type RequestData = Record<string, string | number | boolean>

/**
 * Connection to OBS (obs-websocket 5) and to the vendor API of the Aux Outputs plugin.
 * Reconnects by itself, and re-reads the full state now and then in case an event was missed.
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
		const res = await obs.call('CallVendorRequest', {
			vendorName: VENDOR_NAME,
			requestType,
			requestData: data,
		})
		const body = (res.responseData ?? {}) as Record<string, unknown>
		if (body.success === false) throw new Error(String(body.error ?? 'Request failed'))
		return body
	}

	/** Reads the full state of all outputs */
	async refresh(): Promise<void> {
		const body = await this.request('GetState')
		const state = parseState(body)
		if (state) this.events.onState(state)
	}

	// ---------------------------------------------------------------------------------------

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

		try {
			await obs.connect(`ws://${this.host}:${this.port}`, this.password || undefined, { rpcVersion: 1 })
		} catch (e) {
			if (this.obs !== obs) return
			const err = e as { code?: number; message?: string }
			this.dropConnection()
			if (err.code === AUTH_FAILED_CODE) {
				this.events.onStatus('auth_failed', 'Wrong WebSocket password')
			} else {
				this.events.onStatus('error', err.message ?? 'Cannot connect to OBS')
			}
			this.schedule(RECONNECT_MS)
			return
		}
		if (this.obs !== obs) return

		this.connected = true
		try {
			await this.refresh()
		} catch (e) {
			if (this.obs !== obs) return
			const err = e as { code?: number; message?: string }
			this.dropConnection()
			if (err.code === RESOURCE_NOT_FOUND_CODE) {
				this.events.onStatus('plugin_missing', 'The Aux Outputs plugin was not found in OBS (installed and loaded?)')
			} else {
				this.events.onStatus('error', err.message ?? 'Request failed')
			}
			this.schedule(RECONNECT_MS)
			return
		}

		this.events.onStatus('connected')
		this.resyncTimer = setInterval(() => {
			this.refresh().catch((e: unknown) => logger.debug(`Resync failed: ${String(e)}`))
		}, RESYNC_MS)
	}
}
