export function UpdateVariableDefinitions(self) {
  const definitions = { aux_output_count: { name: 'Number of AUX outputs' } }
  for (const [index] of self.outputs.entries()) {
    const slot = index + 1
    definitions[`aux_${slot}_name`] = { name: `AUX ${slot} name` }
    definitions[`aux_${slot}_source`] = { name: `AUX ${slot} source` }
    definitions[`aux_${slot}_state`] = { name: `AUX ${slot} state` }
  }
  self.setVariableDefinitions(definitions)
}

export function UpdateVariableValues(self) {
  const values = { aux_output_count: String(self.outputs.length) }
  for (const [index, output] of self.outputs.entries()) {
    const slot = index + 1
    values[`aux_${slot}_name`] = output.name || output.key
    values[`aux_${slot}_source`] = output.sourceLabel || output.source || 'Black'
    values[`aux_${slot}_state`] = output.on ? 'On air' : 'Off'
  }
  self.setVariableValues(values)
}
