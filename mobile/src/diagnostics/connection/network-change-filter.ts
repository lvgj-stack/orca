type ObservedNetwork = { isConnected?: boolean | null }

export type NetworkChangeFilter<State extends ObservedNetwork> = {
  /** Baseline without nudging: the network the phone is on when the listener starts. */
  seed(state: State): void
  observe(state: State): void
  stop(): void
}

// Passes an OS network callback on only when the network identity moved since the last applied
// reading, or when the phone comes back after losing connectivity.
export function createNetworkChangeFilter<State extends ObservedNetwork>(
  readIdentity: (state: State) => Promise<string>,
  onChange: () => void
): NetworkChangeFilter<State> {
  let identity: string | null = null
  // Readings can settle out of order; only the newest one may move the baseline.
  let started = 0
  let applied = 0
  let stopped = false

  const read = (state: State, nudges: boolean): void => {
    if (state.isConnected !== true) {
      started += 1
      applied = started
      identity = null
      return
    }
    const reading = ++started
    void readIdentity(state).then(
      (next) => {
        if (stopped || reading < applied) {
          return
        }
        applied = reading
        const previous = identity
        identity = next
        // A seed racing a callback must not swallow the callback's verdict, nor nudge on its own.
        if (nudges && previous !== next) {
          onChange()
        }
      },
      () => {
        if (!stopped && nudges) {
          // Unknown identity: recovery is cheaper than missing a real handoff.
          onChange()
        }
      }
    )
  }

  return {
    seed: (state) => read(state, false),
    observe: (state) => read(state, true),
    stop: () => {
      stopped = true
    }
  }
}
