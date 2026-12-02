import { useEffect } from 'react'
import { create } from 'zustand'
import type { MeegoConnectionStatus } from '../../../../../shared/meego/meego-types'
import { useAppStore } from '@/store/index'
import { defaultScopeSource } from '@/runtime/hosts/selection/default-creation-host'
import {
  getProviderRuntimeContextKey,
  useProviderRuntimeSessionGeneration
} from '@/runtime/hosts/observations/provider-runtime-context'
import { meegoStatus } from '@/runtime/meego/runtime-meego-client'

const DISCONNECTED: MeegoConnectionStatus = {
  connected: false,
  host: null,
  accountName: null,
  error: null
}

type MeegoConnectionState = {
  status: MeegoConnectionStatus
  /** The runtime the status was read from; a different key means "not checked yet". */
  contextKey: string | null
  checking: boolean
  readError: string | null
  refresh: () => Promise<MeegoConnectionStatus>
  setStatus: (status: MeegoConnectionStatus) => void
}

let inFlight: { key: string; promise: Promise<MeegoConnectionStatus> } | null = null

export const useMeegoConnectionStore = create<MeegoConnectionState>((set) => ({
  status: DISCONNECTED,
  contextKey: null,
  checking: false,
  readError: null,
  refresh: () => {
    const settings = useAppStore.getState().settings
    const key = getProviderRuntimeContextKey(settings)
    if (inFlight?.key === key) {
      return inFlight.promise
    }
    set({ checking: true })
    const promise = meegoStatus(defaultScopeSource(settings))
      .then((status) => {
        set({ status, contextKey: key, checking: false, readError: null })
        return status
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        set({ status: DISCONNECTED, contextKey: key, checking: false, readError: message })
        return DISCONNECTED
      })
      .finally(() => {
        if (inFlight?.promise === promise) {
          inFlight = null
        }
      })
    inFlight = { key, promise }
    return promise
  },
  setStatus: (status) =>
    set({
      status,
      contextKey: getProviderRuntimeContextKey(useAppStore.getState().settings),
      readError: null
    })
}))

/** Connection status for the current scope host, read once per runtime session. */
export function useMeegoConnection(): Pick<
  MeegoConnectionState,
  'status' | 'checking' | 'readError' | 'refresh'
> & { checked: boolean } {
  const settings = useAppStore((s) => s.settings)
  const generation = useProviderRuntimeSessionGeneration()
  const key = getProviderRuntimeContextKey(settings)
  const status = useMeegoConnectionStore((s) => s.status)
  const contextKey = useMeegoConnectionStore((s) => s.contextKey)
  const checking = useMeegoConnectionStore((s) => s.checking)
  const readError = useMeegoConnectionStore((s) => s.readError)
  const refresh = useMeegoConnectionStore((s) => s.refresh)
  const checked = contextKey === key
  useEffect(() => {
    if (!checked) {
      void useMeegoConnectionStore.getState().refresh()
    }
  }, [checked, key, generation])
  return { status, checking, readError, refresh, checked }
}
