export function UpdateActions(self) {
  const outputOptions = [
    { id: 'screenKey', type: 'dropdown', label: 'AUX output', choices: self.getOutputChoices() },
  ]
  self.setActionDefinitions({
    set_source: {
      name: 'Set output source',
      options: [
        ...outputOptions,
        { id: 'source', type: 'dropdown', label: 'Source', choices: self.getSourceChoices() },
      ],
      callback: async (event) => {
        await self.setOutputSource(event.options.screenKey, event.options.source)
      },
    },
    set_scale: {
      name: 'Set output scale mode',
      options: [
        ...outputOptions,
        {
          id: 'scaleMode',
          type: 'dropdown',
          label: 'Scale mode',
          choices: [
            { id: 0, label: 'Fit' },
            { id: 1, label: 'Fill' },
            { id: 2, label: 'Stretch' },
            { id: 3, label: '1:1 Center' },
          ],
          default: 0,
        },
      ],
      callback: async (event) => {
        await self.setOutputScale(event.options.screenKey, event.options.scaleMode)
      },
    },
    set_state: {
      name: 'Set output state',
      options: [
        ...outputOptions,
        {
          id: 'state',
          type: 'dropdown',
          label: 'State',
          choices: [
            { id: 'on', label: 'On air' },
            { id: 'off', label: 'Off' },
            { id: 'toggle', label: 'Toggle' },
          ],
          default: 'on',
        },
      ],
      callback: async (event) => {
        await self.setOutputState(event.options.screenKey, event.options.state)
      },
    },
  })
}
