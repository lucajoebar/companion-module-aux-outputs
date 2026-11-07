import { InstanceBase, InstanceStatus, Regex } from '@companion-module/base'
import { OBSWebSocket } from 'obs-websocket-js'
import { UpdateActions } from './actions.js'
import { UpdateFeedbacks } from './feedbacks.js'
import { UpdateVariableDefinitions } from './variables.js'

const VENDOR = 'obs-aux-outputs'
const REFRESH_MS = 1000

export default class AuxMatrixInstance extends InstanceBase {
  constructor(internal) {
    super(internal)
    this.obs = new OBSWebSocket()
    this.outputs = []
    this.sources = []
    this.refreshTimer = undefined
    this.connecting = false
    this.connected = false
    this.stopping = false
  }

  async init(config) {
    this.config = config
    this.obs.on('ConnectionClosed', () => {
      this.connected = false
      this.updateStatus(InstanceStatus.Disconnected, 'OBS WebSocket disconnected')
      this.checkFeedbacks()
    })
    this.updateActions()
    this.updateFeedbacks()
    this.updateVariableDefinitions()
    this.refreshTimer = setInterval(() => this.refresh(), REFRESH_MS)
    await this.refresh()
  }

  async destroy() {
    this.stopping = true
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    this.refreshTimer = undefined
    try {
      await this.obs.disconnect()
    } catch (_error) {
      // The socket may already be closed.
    }
  }

  getConfigFields() {
    return [
      {
        type: 'textinput',
        id: 'host',
        label: 'OBS WebSocket host',
        width: 8,
        default: '127.0.0.1',
        regex: Regex.HOSTNAME,
      },
      {
        type: 'textinput',
        id: 'port',
        label: 'OBS WebSocket port',
        width: 4,
        default: '4455',
        regex: Regex.PORT,
      },
      {
        type: 'textinput',
        id: 'password',
        label: 'OBS WebSocket password',
        width: 12,
        isPassword: true,
      },
    ]
  }

  async configUpdated(config) {
    this.config = config
    this.connected = false
    try {
      await this.obs.disconnect()
    } catch (_error) {
      // Reconnect on the next poll.
    }
    await this.refresh()
  }

  async ensureConnected() {
    if (this.connected || this.connecting || this.stopping) return
    this.connecting = true
    const host = (this.config.host || '127.0.0.1').trim()
    const port = String(this.config.port || '4455').trim()
    try {
      await this.obs.connect(`ws://${host}:${port}`, this.config.password || undefined)
      this.connected = true
      this.updateStatus(InstanceStatus.Ok)
    } catch (error) {
      this.connected = false
      this.updateStatus(InstanceStatus.Disconnected, error?.message || 'Unable to connect to OBS')
    } finally {
      this.connecting = false
    }
  }

  async callVendor(requestType, requestData = {}) {
    if (!this.connected) throw new Error('Not connected to OBS WebSocket')
    const response = await this.obs.call('CallVendorRequest', {
      vendorName: VENDOR,
      requestType,
      requestData,
    })
    if (response?.result === false) throw new Error(response?.message || 'Aux Matrix request failed')
    return response?.responseData || {}
  }

  async refresh() {
    await this.ensureConnected()
    if (!this.connected || this.stopping) return
    try {
      const state = await this.callVendor('GetAuxOutputs')
      this.outputs = Array.isArray(state.outputs) ? state.outputs : []
      this.sources = Array.isArray(state.sources) ? state.sources : []
      this.updateActions()
      this.updateVariableDefinitions()
      this.updateVariableValues()
      this.checkFeedbacks()
      this.updateStatus(InstanceStatus.Ok)
    } catch (error) {
      this.updateStatus(InstanceStatus.UnknownWarning, error?.message || 'Aux Matrix API unavailable')
    }
  }

  updateActions() {
    UpdateActions(this)
  }

  updateFeedbacks() {
    UpdateFeedbacks(this)
  }

  updateVariableDefinitions() {
    UpdateVariableDefinitions(this)
  }

  async setOutputSource(screenKey, source) {
    await this.callVendor('SetAuxOutputSource', { screenKey, source })
    await this.refresh()
  }

  async setOutputScale(screenKey, scaleMode) {
    await this.callVendor('SetAuxOutputScale', { screenKey, scaleMode: Number(scaleMode) })
    await this.refresh()
  }

  async setOutputState(screenKey, state) {
    const output = this.outputs.find((item) => item.key === screenKey)
    const on = state === 'toggle' ? !output?.on : state === 'on'
    await this.callVendor('SetAuxOutputState', { screenKey, on })
    await this.refresh()
  }

  getOutputChoices() {
    return this.outputs.length
      ? this.outputs.map((output) => ({ id: output.key, label: output.name || output.key }))
      : [{ id: '', label: 'No AUX outputs discovered' }]
  }

  getSourceChoices() {
    return this.sources.length
      ? this.sources.map((source) => ({ id: source.value, label: source.label }))
      : [{ id: '', label: 'Connect to OBS to load sources' }]
  }
}
