import type { SomeCompanionConfigField } from '@companion-module/base'

export type ModuleConfig = {
	host: string
	port: number
}

export type ModuleSecrets = {
	password: string
}

export function GetConfigFields(): SomeCompanionConfigField[] {
	return [
		{
			type: 'static-text',
			id: 'info',
			label: 'About',
			width: 12,
			value:
				'Connects to the OBS WebSocket server (OBS Studio 28 or later: Tools > WebSocket Server Settings) and controls the Aux Outputs for OBS plugin. The plugin must be installed in OBS.',
		},
		{
			type: 'textinput',
			id: 'host',
			label: 'OBS address',
			width: 8,
			default: '127.0.0.1',
			minLength: 1,
		},
		{
			type: 'number',
			id: 'port',
			label: 'WebSocket port',
			width: 4,
			min: 1,
			max: 65535,
			default: 4455,
		},
		{
			type: 'secret-text',
			id: 'password',
			label: 'WebSocket password (leave empty if authentication is off)',
			width: 12,
			default: '',
		},
	]
}
