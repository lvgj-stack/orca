import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MeegoWorkItem } from '../../../../../shared/meego/meego-types'
import { normalizeMeegoHost } from '../../../../../shared/meego/meego-links'
import type { SmartNameMode } from '../../../../../shared/new-workspace/smart-workspace-source-results'
import { parseMeegoUrlIntent } from '../../../../../shared/new-workspace/smart-workspace-meego-source'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { meegoListTodo, meegoWorkItem } from '@/runtime/meego/runtime-meego-client'
import {
  LOCAL_MEEGO_TARGET,
  meegoTargetKey,
  refreshMeegoConnection,
  useMeegoConnection
} from '@/lib/work-items/meego/meego-connection-store'
import type { NormalizedWorkItemSourceSearchProps } from '../name-field/smart-workspace-name-field-model'

const LOOKUP_DEBOUNCE_MS = 200

export type MeegoUrlSourceError = 'disconnected' | 'host-not-connected' | 'read-failed'

export type MeegoSource = {
  connected: boolean
  connectedHost: string | null
  /** The Meego tab should stay put until the first status read for this host settles. */
  connectionPending: boolean
  intent: boolean
  loading: boolean
  item: MeegoWorkItem | null
  errorKind: MeegoUrlSourceError | null
  retry: () => void
  todoItems: MeegoWorkItem[]
  todoLoading: boolean
  todoError: string | null
}

type Settled<T> = { key: string; value: T }

/** Opt-in via `meegoEnabled`; reads run on the host that owns the composer's account sources. */
export function useMeegoSource(
  props: Pick<
    NormalizedWorkItemSourceSearchProps,
    'value' | 'meegoEnabled' | 'disabled' | 'textOnly' | 'sourceSelected' | 'jiraSourceContext'
  >,
  mode: SmartNameMode
): MeegoSource {
  const { value } = props
  const enabled = props.meegoEnabled === true && !props.disabled && !props.textOnly
  // A picked source shows a pill, not a lookup query.
  const lookupEnabled = !props.sourceSelected
  // Why: Meego shares Jira's account host — the workspace host, with SSH reading locally.
  const hostId = props.jiraSourceContext?.hostId
  const target = useMemo(() => ipcOrRuntimeTargetForHostId(hostId) ?? LOCAL_MEEGO_TARGET, [hostId])
  const { checked, status, contextKey } = useMeegoConnection(target)
  const connected = enabled && checked && status.connected
  const connectedHost = status.connected ? status.host : null
  const intent = useMemo(
    () => (enabled && lookupEnabled ? parseMeegoUrlIntent(mode, value, [connectedHost]) : null),
    [connectedHost, enabled, lookupEnabled, mode, value]
  )
  const [retryGeneration, setRetryGeneration] = useState(0)
  const scopeKey = `${meegoTargetKey(target)}\n${contextKey}`
  const lookupKey = intent
    ? `${scopeKey}\n${connectedHost}\n${intent.host}/${intent.space}/${intent.workItemId}\n${retryGeneration}`
    : null
  const [lookup, setLookup] = useState<Settled<{
    item: MeegoWorkItem | null
    errorKind: MeegoUrlSourceError | null
  }> | null>(null)

  useEffect(() => {
    if (!intent || !lookupKey || !checked) {
      return
    }
    let stale = false
    const settle = (item: MeegoWorkItem | null, errorKind: MeegoUrlSourceError | null): void => {
      if (!stale) {
        setLookup({ key: lookupKey, value: { item, errorKind } })
      }
    }
    if (!status.connected) {
      settle(null, 'disconnected')
      return
    }
    if (normalizeMeegoHost(status.host) !== intent.host) {
      settle(null, 'host-not-connected')
      return
    }
    const timer = window.setTimeout(() => {
      void meegoWorkItem(target, {
        projectKey: intent.space,
        workItemId: intent.workItemId,
        workItemTypeKey: intent.workItemTypeKey
      }).then((result) => {
        if (result.ok) {
          const { description: _d, owners: _o, comments: _c, ...item } = result.data
          settle(item, null)
          return
        }
        settle(null, result.authExpired ? 'disconnected' : 'read-failed')
        if (result.authExpired && !stale) {
          void refreshMeegoConnection(target, contextKey)
        }
      })
    }, LOOKUP_DEBOUNCE_MS)
    return () => {
      stale = true
      window.clearTimeout(timer)
    }
  }, [checked, contextKey, status, intent, lookupKey, target])

  const todoKey = connected && mode === 'meego' ? scopeKey : null
  const [todos, setTodos] = useState<Settled<{
    items: MeegoWorkItem[]
    error: string | null
  }> | null>(null)
  useEffect(() => {
    if (!todoKey || todos?.key === todoKey) {
      return
    }
    let stale = false
    void meegoListTodo(target, 'todo', 1).then((result) => {
      if (!stale) {
        setTodos({
          key: todoKey,
          value: result.ok
            ? { items: result.data.items, error: null }
            : { items: [], error: result.error }
        })
      }
    })
    return () => {
      stale = true
    }
  }, [target, todoKey, todos?.key])

  const retry = useCallback(() => setRetryGeneration((current) => current + 1), [])
  const settledLookup = lookup && lookup.key === lookupKey ? lookup.value : null
  const settledTodos = todos && todos.key === scopeKey ? todos.value : null
  return {
    connected,
    connectedHost,
    connectionPending: enabled && !checked,
    intent: intent !== null,
    loading: intent !== null && settledLookup === null,
    item: settledLookup?.item ?? null,
    errorKind: settledLookup?.errorKind ?? null,
    retry,
    todoItems: connected ? (settledTodos?.items ?? []) : [],
    todoLoading: todoKey !== null && settledTodos === null,
    todoError: settledTodos?.error ?? null
  }
}
