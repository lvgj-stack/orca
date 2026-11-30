import { describe, expect, it } from 'vitest'
import { createNetworkChangeFilter } from './network-change-filter'

type State = { isConnected: boolean; id: string }

function deferredReads() {
  const pending: { id: string; resolve: (id: string) => void }[] = []
  const read = (state: State) =>
    new Promise<string>((resolve) => pending.push({ id: state.id, resolve }))
  const settle = async (index: number) => {
    const entry = pending[index]!
    entry.resolve(entry.id)
    await Promise.resolve()
    await Promise.resolve()
  }
  return { read, settle }
}

describe('createNetworkChangeFilter', () => {
  it('nudges only when the network identity moves or connectivity returns', async () => {
    const reads = deferredReads()
    let nudges = 0
    const filter = createNetworkChangeFilter<State>(reads.read, () => nudges++)

    filter.seed({ isConnected: true, id: 'wifi-a' })
    await reads.settle(0)
    // Android's repeated callbacks for the same network.
    filter.observe({ isConnected: true, id: 'wifi-a' })
    await reads.settle(1)
    filter.observe({ isConnected: true, id: 'wifi-a' })
    await reads.settle(2)
    expect(nudges).toBe(0)

    filter.observe({ isConnected: true, id: 'wifi-b' })
    await reads.settle(3)
    expect(nudges).toBe(1)

    filter.observe({ isConnected: false, id: 'none' })
    filter.observe({ isConnected: true, id: 'wifi-b' })
    await reads.settle(4)
    expect(nudges).toBe(2)
  })

  it('ignores a reading that settles after a newer one', async () => {
    const reads = deferredReads()
    let nudges = 0
    const filter = createNetworkChangeFilter<State>(reads.read, () => nudges++)

    filter.seed({ isConnected: true, id: 'wifi-a' })
    await reads.settle(0)
    filter.observe({ isConnected: true, id: 'wifi-b' })
    filter.observe({ isConnected: true, id: 'wifi-a' })
    await reads.settle(1 + 1)
    // The older wifi-b reading must not move the baseline back and nudge.
    await reads.settle(1)
    expect(nudges).toBe(0)
  })
})
