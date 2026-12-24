import type { ClientModule } from 'claude-code'

import { LINK_W, READOUT_W, STEP_MS, WORDS, linkCells, shortAge } from './readout'
import type { ReadoutProps } from './readout'

type Local = { step: number }
const stops = new WeakMap<object, () => void>()

/** The readout beside the prompt. It ticks only while busy, and holds still for reduced motion. */
const Readout: ClientModule<ReadoutProps & { narrow: boolean }, Local> = (props, surface) => {
  const { Box, Text } = surface.elements
  const c = props.colors
  const moves = props.mode === 'busy' && !surface.isMotionReduced
  const stop = stops.get(surface)
  if (moves && !stop) stops.set(surface, surface.every(STEP_MS, () => surface.setState({ step: (surface.state?.step ?? 0) + 1 })))
  else if (!moves && stop) {
    stop()
    stops.delete(surface)
  }
  const step = moves ? (surface.state?.step ?? 0) : Math.floor(LINK_W / 2)
  const age = props.since === null ? '' : ` ${shortAge(Date.now() - props.since, moves)}`
  return (
    <Box flexDirection="column" width={props.narrow ? LINK_W : READOUT_W}>
      <Box flexDirection="row">
        {linkCells(props.mode, step, c).map((cell, i) => <Text key={`c-${i}`} color={cell.c}>{cell.t}</Text>)}
      </Box>
      {props.narrow ? null : (
        <Box flexDirection="row">
          <Text key="word" color={props.mode === 'idle' ? c.muted : c.accent} bold>{WORDS[props.mode]}</Text>
          {age ? <Text key="age" color={c.text}>{age}</Text> : null}
        </Box>
      )}
    </Box>
  )
}

export default Readout
