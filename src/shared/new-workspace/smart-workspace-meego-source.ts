import type { MeegoWorkItem } from '../meego/meego-types'
import {
  isPublicMeegoHost,
  normalizeMeegoHost,
  parseMeegoWorkItemUrl,
  type MeegoWorkItemUrlParts
} from '../meego/meego-links'
import type { SmartNameMode, SmartWorkspaceSourceRow } from './smart-workspace-source-results'
import { isSmartWorkspaceSourceQueryWithinLimit } from './smart-workspace-source-query'

/** A pasted Meego URL on a public host or a connected tenant; the Meego tab claims any detail URL. */
export function parseMeegoUrlIntent(
  mode: SmartNameMode,
  value: string,
  connectedHosts: readonly (string | null | undefined)[]
): MeegoWorkItemUrlParts | null {
  if ((mode !== 'smart' && mode !== 'meego') || !isSmartWorkspaceSourceQueryWithinLimit(value)) {
    return null
  }
  const parts = parseMeegoWorkItemUrl(value)
  if (!parts) {
    return null
  }
  return mode === 'meego' ||
    isPublicMeegoHost(parts.host) ||
    connectedHosts.some((host) => normalizeMeegoHost(host) === parts.host)
    ? parts
    : null
}

/** Case-insensitive name or exact-id match; an empty query keeps every item. */
export function filterMeegoWorkItems(
  items: readonly MeegoWorkItem[],
  query: string
): MeegoWorkItem[] {
  const needle = query.trim().toLowerCase().replace(/^#/, '')
  if (!needle) {
    return items.slice()
  }
  return items.filter((item) => item.id === needle || item.name.toLowerCase().includes(needle))
}

/** Rows for the Meego tab or a resolved Meego URL, filtered by the typed query. */
export function buildMeegoSourceRows(
  items: readonly MeegoWorkItem[],
  query: string
): Extract<SmartWorkspaceSourceRow, { kind: 'meego' }>[] {
  return filterMeegoWorkItems(items, query).map((item) => ({
    kind: 'meego',
    value: `meego-${item.projectKey ?? ''}-${item.id}`,
    item
  }))
}
