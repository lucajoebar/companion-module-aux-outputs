import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import { GetConfigFields, type ModuleConfig, type ModuleSecrets } from './config.js'
import { UpdateActions, type ActionsSchema } from './actions.js'
import { FEEDBACK_IDS, UpdateFeedbacks, type FeedbacksSchema } from './feedbacks.js'
import { UpdatePresets } from './presets.js'
import { UpdateVariableDefinitions, UpdateVariableValues, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { ObsLink, type LinkStatus } from './obs.js'
import { emptyState, stateSignature, targetOf, type AuxState } from './types.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: ModuleSecrets
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: VariablesSchema
}

export { UpgradeScripts }

type RequestData = Record<string, string | number | boolean>

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig // Set in init()
	state: AuxState = emptyState()
	connected = false
	pluginVersion = ''
	link!: ObsLink

	private definitionsSignature = ''
	private definitionsTimer: NodeJS.Timeout | null = null

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig, _isFirstInit: boolean, secrets: ModuleSecrets): Promise<void> {
		this.config = config
		this.updateStatus(InstanceStatus.Connecting)

		this.link = new ObsLink({
			onStatus: (status, message) => this.handleLinkStatus(status, message),
			onState: (state) => this.applyState(state),
			onPluginInfo: (info) => {
				this.pluginVersion = info.pluginVersion
			},
		})

		this.rebuildDefinitions()
		UpdateVariableValues(this)

		this.link.configure(config.host, config.port, secrets?.password ?? '')
		this.link.start()
	}

	async destroy(): Promise<void> {
		if (this.definitionsTimer) clearTimeout(this.definitionsTimer)
		this.definitionsTimer = null
		this.link?.stop()
	}

	async configUpdated(config: ModuleConfig, secrets: ModuleSecrets): Promise<void> {
		this.config = config
		this.link.configure(config.host, config.port, secrets?.password ?? '')
	}

	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	// ---- Talking to the plugin ---------------------------------------------------------------

	/** Outputs of an "all" request */
	private allTargets(): string[] {
		return this.state.auxes.map((a) => String(a.aux))
	}

	/** Sends a request that acts on one output, or on all of them when the output is "all" */
	async sendToAux(aux: string, requestType: string, data: RequestData): Promise<void> {
		const wanted = String(aux).trim()
		const targets = wanted.toLowerCase() === 'all' ? this.allTargets() : [wanted]
		for (const t of targets) {
			const target = targetOf(t)
			const address: RequestData = target.aux !== undefined ? { aux: target.aux } : { screen: target.screen ?? '' }
			try {
				await this.link.request(requestType, { ...address, ...data })
			} catch (e) {
				this.log('warn', `${requestType} failed for output "${t}": ${e instanceof Error ? e.message : String(e)}`)
			}
		}
	}

	/** Sends a request that does not act on a single output */
	async sendRaw(requestType: string, data: RequestData): Promise<void> {
		try {
			await this.link.request(requestType, data)
		} catch (e) {
			this.log('warn', `${requestType} failed: ${e instanceof Error ? e.message : String(e)}`)
		}
	}

	// ---- State from the plugin ---------------------------------------------------------------

	private handleLinkStatus(status: LinkStatus, message?: string): void {
		const wasConnected = this.connected
		this.connected = status === 'connected'
		switch (status) {
			case 'connecting':
				this.updateStatus(InstanceStatus.Connecting)
				break
			case 'connected':
				this.updateStatus(InstanceStatus.Ok)
				break
			case 'auth_failed':
				this.updateStatus(InstanceStatus.AuthenticationFailure, message)
				break
			case 'plugin_missing':
			case 'plugin_outdated':
				this.updateStatus(InstanceStatus.ConnectionFailure, message)
				break
			case 'disconnected':
				this.updateStatus(InstanceStatus.Disconnected, message)
				break
			default:
				this.updateStatus(InstanceStatus.ConnectionFailure, message)
		}
		if (wasConnected !== this.connected) {
			UpdateVariableValues(this)
			this.checkFeedbacks(...FEEDBACK_IDS)
		}
	}

	private applyState(state: AuxState): void {
		this.state = state
		this.connected = true
		if (stateSignature(state) !== this.definitionsSignature) this.scheduleDefinitions()
		UpdateVariableValues(this)
		this.checkFeedbacks(...FEEDBACK_IDS)
	}

	/** Dropdowns, variables and presets depend on the outputs, scenes and sources: rebuild them, but not too often */
	private scheduleDefinitions(): void {
		if (this.definitionsTimer) return
		this.definitionsTimer = setTimeout(() => {
			this.definitionsTimer = null
			this.rebuildDefinitions()
			UpdateVariableValues(this)
			this.checkFeedbacks(...FEEDBACK_IDS)
		}, 300)
	}

	private rebuildDefinitions(): void {
		this.definitionsSignature = stateSignature(this.state)
		UpdateActions(this)
		UpdateFeedbacks(this)
		UpdateVariableDefinitions(this)
		UpdatePresets(this) // after actions and feedbacks
	}
}
