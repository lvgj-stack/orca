import { AppState } from 'react-native'
import {
  addNetworkStateListener,
  getIpAddressAsync,
  getNetworkStateAsync,
  type NetworkState
} from 'expo-network'
import { recordSocketDeadlineAppState } from '../../transport/connection/socket-deadline-clock'
import { connectivityHandoffs } from '../../transport/connection/connectivity-handoff'
import { createNetworkChangeFilter } from './network-change-filter'

// Resume/network handoff can kill sockets without close events and suspend retry timers; nudge recovery from OS signals (#5049).
export function subscribeConnectionRevivalTriggers(
  nudge: (reason: 'app-resume' | 'network-change') => void
): () => void {
  recordSocketDeadlineAppState(AppState.currentState)
  let wasBackgrounded = AppState.currentState === 'background'
  const appStateSub = AppState.addEventListener('change', (next) => {
    recordSocketDeadlineAppState(next)
    if (next === 'background') {
      wasBackgrounded = true
    } else if (next === 'active' && wasBackgrounded) {
      wasBackgrounded = false
      nudge('app-resume')
    }
  })
  // Android repeats the callback every few seconds for capability churn on one network; each nudge
  // runs a one-miss liveness probe, so only a real move may reach the clients.
  const networkChanges = createNetworkChangeFilter(readNetworkIdentity, () => {
    console.log('[net] network changed — nudging clients')
    nudge('network-change')
  })
  void getNetworkStateAsync().then(
    (state) => networkChanges.seed(state),
    () => {}
  )
  const networkSub = addNetworkStateListener((state) => {
    // Offline reports too: a later online one is then a restoration, which Relay redials at once.
    connectivityHandoffs.note(state)
    networkChanges.observe(state)
  })
  return () => {
    appStateSub.remove()
    networkSub.remove()
    networkChanges.stop()
  }
}

// Wi-Fi roaming can replace the TCP path without changing the reported type, so the address joins it.
async function readNetworkIdentity(state: NetworkState): Promise<string> {
  const ip = await getIpAddressAsync().catch(() => 'unknown')
  return `${state.type ?? 'unknown'}|${state.isInternetReachable === true ? 'online' : 'limited'}|${ip}`
}
