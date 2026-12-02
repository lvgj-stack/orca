import { MEEGO_DEFAULT_HOST } from './meego-types'

export type MeegoWorkItemUrlParts = {
  host: string
  /** The space's URL name (simple_name) or its 24-hex project key. */
  space: string
  workItemTypeKey: string
  workItemId: string
}

const PUBLIC_MEEGO_HOSTS = new Set([
  'project.feishu.cn',
  'meegle.com',
  'www.meegle.com',
  'project.larksuite.com'
])

/** Public SaaS hosts only; self-hosted tenants are recognized through the connected host. */
export function isPublicMeegoHost(host: string): boolean {
  return PUBLIC_MEEGO_HOSTS.has(host.toLowerCase())
}

const SPACE_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/
const TYPE_SEGMENT_RE = /^[A-Za-z0-9_]+$/
const ID_SEGMENT_RE = /^\d{1,20}$/

/** Lowercase hostname from a typed host or URL; null when it cannot be a web host. */
export function normalizeMeegoHost(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) {
    return null
  }
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return null
    }
    const host = url.host.toLowerCase()
    return host.includes('.') || host.startsWith('localhost') ? host : null
  } catch {
    return null
  }
}

export function meegoOrigin(host: string | null | undefined): string {
  const normalized = normalizeMeegoHost(host) ?? MEEGO_DEFAULT_HOST
  return normalized.startsWith('localhost') || normalized.startsWith('127.0.0.1')
    ? `http://${normalized}`
    : `https://${normalized}`
}

/** `https://<host>/<space>/<type>/detail/<id>`; trailing query, hash and segments are ignored. */
export function parseMeegoWorkItemUrl(value: string): MeegoWorkItemUrlParts | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null
  }
  const segments = url.pathname.split('/').filter(Boolean)
  const detailIndex = segments.indexOf('detail')
  if (detailIndex !== 2) {
    return null
  }
  const [space, workItemTypeKey, , workItemId] = segments
  if (
    !space ||
    !workItemTypeKey ||
    !workItemId ||
    !SPACE_SEGMENT_RE.test(space) ||
    !TYPE_SEGMENT_RE.test(workItemTypeKey) ||
    !ID_SEGMENT_RE.test(workItemId)
  ) {
    return null
  }
  return { host: url.host.toLowerCase(), space, workItemTypeKey, workItemId }
}

export function buildMeegoWorkItemUrl(
  host: string | null | undefined,
  space: string,
  workItemTypeKey: string,
  workItemId: string
): string {
  return `${meegoOrigin(host)}/${encodeURIComponent(space)}/${encodeURIComponent(
    workItemTypeKey
  )}/detail/${encodeURIComponent(workItemId)}`
}

/** The detail path without its id, for reference URLs that append the id themselves. */
export function meegoWorkItemPath(
  parts: Pick<MeegoWorkItemUrlParts, 'space' | 'workItemTypeKey'>
): string {
  return `/${parts.space}/${parts.workItemTypeKey}/detail`
}
