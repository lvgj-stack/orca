import { useEffect } from 'react'
import { create } from 'zustand'
import type { MeegoConnectionStatus } from '../../../../../shared/meego/meego-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { meegoStatus } from '@/runtime/meego/runtime-meego-client'

export const LOCAL_MEEGO_TARGET: RuntimeClientTarget = { kind: 'local' }

const DISCONNECTED: MeegoConnectionStatus = {
  connected: false,
  host: null,
  accountName: null,
  error: null
}

type MeegoConnectionEntry = {
  status: MeegoConnectionStatus
  /** The runtime session the status was read in; another key means "not checked yet". */
  contextKey: string | null
  checking: boolean
  readError: string | null
}

const UNCHECKED: MeegoConnectionEntry = {
  status: DISCONNECTED,
  contextKey: null,
  checking: false,
  readError: null
}

type MeegoConnectionState = {
  /** Keyed by host: each runtime keeps its own Meego sign-in. */
  entries: Record<string, MeegoConnectionEntry>
}

export const useMeegoConnectionStore = create<MeegoConnectionState>(() => ({ entries: {} }))

export function meegoTargetKey(target: RuntimeClientTarget): string {
  return target.kind === 'environment' ? `environment:${target.environmentId}` : 'local'
}

function patchEntry(target: RuntimeClientTarget, patch: Partial<MeegoConnectionEntry>): void {
  const key = meegoTargetKey(target)
  useMeegoConnectionStore.setState((state) => ({
    entries: { ...state.entries, [key]: { ...(state.entries[key] ?? UNCHECKED), ...patch } }
  }))
}

const inFlight = new Map<string, Promise<MeegoConnectionStatus>>()

/** Reads the target's sign-in status once per session; concurrent callers share the read. */
export function refreshMeegoConnection(
  target: RuntimeClientTarget,
  contextKey: string
): Promise<MeegoConnectionStatus> {
  const flightKey = `${meegoTargetKey(target)}\n${contextKey}`
  const running = inFlight.get(flightKey)
  if (running) {
    return running
  }
  patchEntry(target, { checking: true })
  const promise = meegoStatus(target)
    .then((status) => {
      patchEntry(target, { status, contextKey, checking: false, readError: null })
      return status
    })
    .catch((error: unknown) => {
      const readError = error instanceof Error ? error.message : String(error)
      patchEntry(target, { status: DISCONNECTED, contextKey, checking: false, readError })
      return DISCONNECTED
    })
    .finally(() => inFlight.delete(flightKey))
  inFlight.set(flightKey, promise)
  return promise
}

export function setMeegoConnectionStatus(
  target: RuntimeClientTarget,
  contextKey: string,
  status: MeegoConnectionStatus
): void {
  patchEntry(target, { status, contextKey, readError: null })
}

/** The target's Meego sign-in, read once per runtime session. */
export function useMeegoConnection(target: RuntimeClientTarget): MeegoConnectionEntry & {
  checked: boolean
  contextKey: string
  refresh: () => Promise<MeegoConnectionStatus>
} {
  const contextKey = useEnvironmentRuntimeContextKey(runtimeTargetEnvironmentId(target))
  const entry = useMeegoConnectionStore((s) => s.entries[meegoTargetKey(target)]) ?? UNCHECKED
  const checked = entry.contextKey === contextKey
  useEffect(() => {
    if (!checked) {
      void refreshMeegoConnection(target, contextKey)
    }
  }, [checked, contextKey, target])
  return {
    ...entry,
    checked,
    contextKey,
    refresh: () => refreshMeegoConnection(target, contextKey)
  }
}
