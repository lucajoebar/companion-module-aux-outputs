export function UpdateFeedbacks(self) {
  self.setFeedbackDefinitions({
    output_on: {
      name: 'AUX output is on air',
      type: 'boolean',
      defaultStyle: { bgcolor: 0xcc0000, color: 0xffffff },
      options: [{ id: 'screenKey', type: 'dropdown', label: 'AUX output', choices: self.getOutputChoices() }],
      callback: (feedback) => self.outputs.some((output) => output.key === feedback.options.screenKey && output.on),
    },
    output_off: {
      name: 'AUX output is off air',
      type: 'boolean',
      defaultStyle: { bgcolor: 0x333333, color: 0xffffff },
      options: [{ id: 'screenKey', type: 'dropdown', label: 'AUX output', choices: self.getOutputChoices() }],
      callback: (feedback) => self.outputs.some((output) => output.key === feedback.options.screenKey && !output.on),
    },
  })
}
