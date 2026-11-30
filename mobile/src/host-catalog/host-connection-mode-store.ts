import type { HostConnectionMode, StoredHostProfile } from './host-profile'
import { mutateStoredHosts } from './host-list-mutation-queue'

// Re-pairing refreshes credentials, not the path the user pinned.
export function withKeptConnectionMode(
  next: StoredHostProfile,
  previous: StoredHostProfile
): StoredHostProfile {
  return next.connectionMode === undefined && previous.connectionMode !== undefined
    ? { ...next, connectionMode: previous.connectionMode }
    : next
}

export async function updateHostConnectionMode(
  hostId: string,
  mode: HostConnectionMode
): Promise<void> {
  await mutateStoredHosts((hosts) => {
    const index = hosts.findIndex((host) => host.id === hostId)
    if (index === -1) {
      throw new Error('Host not found')
    }
    const { connectionMode: _previous, ...current } = hosts[index]!
    const next = hosts.slice()
    next[index] = mode === 'auto' ? current : { ...current, connectionMode: mode }
    return next
  })
}
