import { randomUUID } from 'node:crypto'
import { normalizeMeegoHost } from '../../shared/meego/meego-links'
import type {
  MeegoConnectionStatus,
  MeegoResult,
  MeegoSignInChallenge,
  MeegoSignInResult,
  MeegoTodoAction,
  MeegoTodoPage,
  MeegoTypeFilter,
  MeegoWorkItemDetail,
  MeegoWorkItemRef
} from '../../shared/meego/meego-types'
import { MEEGO_DEFAULT_HOST } from '../../shared/meego/meego-types'
import {
  clearStoredMeegoCredential,
  getStoredMeegoCredentialError,
  getStoredMeegoMetadata,
  saveMeegoCredential
} from './meego-credential-store'
import { callMeegoTool, MeegoAuthExpiredError } from './meego-mcp-client'
import { readMeegoTodo } from './meego-todo-list'
import {
  pollMeegoDeviceToken,
  startMeegoDeviceSignIn,
  type MeegoDeviceChallenge
} from './meego-oauth'
import {
  findRows,
  isRow,
  mapMeegoComments,
  mapMeegoDescription,
  mapMeegoOwners,
  mapMeegoWorkItem
} from './meego-work-item-mapping'

const MAX_PENDING_SIGN_INS = 4
/** Renderer timers drift; a poll this early still counts as on time. */
const POLL_JITTER_MS = 1000

const pendingSignIns = new Map<
  string,
  { host: string; challenge: MeegoDeviceChallenge; lastPollAt: number }
>()

export async function getMeegoStatus(): Promise<MeegoConnectionStatus> {
  const metadata = await getStoredMeegoMetadata()
  return {
    connected: metadata !== null,
    host: metadata?.host ?? null,
    accountName: metadata?.accountName ?? null,
    error: getStoredMeegoCredentialError()
  }
}

export async function startMeegoSignIn(hostInput: string | null): Promise<MeegoSignInChallenge> {
  const host = normalizeMeegoHost(hostInput ?? MEEGO_DEFAULT_HOST)
  if (!host) {
    throw new Error('Enter a Meego domain, such as project.feishu.cn.')
  }
  const challenge = await startMeegoDeviceSignIn(host)
  // Abandoned dialogs leave attempts behind; keep only the newest few.
  while (pendingSignIns.size >= MAX_PENDING_SIGN_INS) {
    const oldest = pendingSignIns.keys().next().value
    if (oldest === undefined) {
      break
    }
    pendingSignIns.delete(oldest)
  }
  const attemptId = randomUUID()
  pendingSignIns.set(attemptId, { host, challenge, lastPollAt: 0 })
  return {
    attemptId,
    host,
    userCode: challenge.userCode,
    verificationUrl: challenge.verificationUrl,
    expiresAt: challenge.expiresAt
  }
}

/** One poll of the token endpoint; the renderer paces calls by the server's interval. */
export async function pollMeegoSignIn(attemptId: string): Promise<MeegoSignInResult> {
  const attempt = pendingSignIns.get(attemptId)
  if (!attempt) {
    return { status: 'expired' }
  }
  // Callers may poll faster than the server allows after a slow_down; answer locally instead.
  if (Date.now() - attempt.lastPollAt < attempt.challenge.intervalMs - POLL_JITTER_MS) {
    return { status: 'pending' }
  }
  attempt.lastPollAt = Date.now()
  try {
    const result = await pollMeegoDeviceToken(attempt.challenge)
    if (result.status === 'pending') {
      if (result.slowDown) {
        attempt.challenge.intervalMs += 5000
      }
      return { status: 'pending' }
    }
    pendingSignIns.delete(attemptId)
    if (result.status !== 'granted') {
      return { status: result.status }
    }
    await saveMeegoCredential({ host: attempt.host, accountName: null, secret: result.secret })
    return { status: 'connected', connection: await getMeegoStatus() }
  } catch (error) {
    pendingSignIns.delete(attemptId)
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

export function cancelMeegoSignIn(attemptId: string): void {
  pendingSignIns.delete(attemptId)
}

export async function disconnectMeego(): Promise<void> {
  pendingSignIns.clear()
  await clearStoredMeegoCredential()
}

async function connectedHost(): Promise<string> {
  const metadata = await getStoredMeegoMetadata()
  if (!metadata) {
    throw new Error('Meego is not connected.')
  }
  return metadata.host
}

/** Clears a sign-in the server no longer accepts so the UI falls back to "Connect". */
async function withAuthReset<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof MeegoAuthExpiredError) {
      await clearStoredMeegoCredential().catch(() => {})
    }
    throw error
  }
}

export function listMeegoTodo(
  action: MeegoTodoAction,
  page: number,
  workItemType: MeegoTypeFilter | null = null
): Promise<MeegoTodoPage> {
  return withAuthReset(async () => readMeegoTodo(await connectedHost(), action, page, workItemType))
}

export function getMeegoWorkItem(ref: MeegoWorkItemRef): Promise<MeegoWorkItemDetail> {
  return withAuthReset(async () => {
    const host = await connectedHost()
    const brief = await callMeegoTool('get_workitem_brief', {
      project_key: ref.projectKey,
      work_item_id: ref.workItemId,
      fields: ['description']
    })
    const row = isRow(brief.json) ? brief.json : (findRows(brief.json)[0] ?? {})
    const merged = { ...(isRow(row.work_item_attribute) ? row.work_item_attribute : {}), ...row }
    const item = mapMeegoWorkItem(
      {
        work_item_id: ref.workItemId,
        project_key: ref.projectKey,
        ...(ref.workItemTypeKey ? { work_item_type_key: ref.workItemTypeKey } : {}),
        ...merged
      },
      host
    )
    if (!item) {
      throw new Error(`Meego work item ${ref.workItemId} was not found.`)
    }
    const comments = await callMeegoTool('list_workitem_comments', {
      project_key: ref.projectKey,
      work_item_id: ref.workItemId,
      page_num: 1
    })
      .then((result) => mapMeegoComments(result.json))
      .catch(() => [])
    return {
      ...item,
      description: mapMeegoDescription(merged) ?? descriptionFromFields(merged),
      owners: mapMeegoOwners(merged),
      comments
    }
  })
}

/** get_workitem_brief answers requested fields as work_item_fields: [{ key, name, value }]. */
function descriptionFromFields(row: Record<string, unknown>): string | null {
  const fields = Array.isArray(row.work_item_fields) ? row.work_item_fields : row.fields
  if (!Array.isArray(fields)) {
    return null
  }
  for (const field of fields) {
    if (isRow(field) && (field.key ?? field.field_key) === 'description') {
      return mapMeegoDescription({ description: field.value ?? field.field_value })
    }
  }
  return null
}

export function addMeegoComment(ref: MeegoWorkItemRef, content: string): Promise<void> {
  const body = content.trim()
  if (!body) {
    return Promise.reject(new Error('Comment is empty.'))
  }
  return withAuthReset(async () => {
    await callMeegoTool('add_comment', {
      project_key: ref.projectKey,
      work_item_id: ref.workItemId,
      content: body
    })
  })
}

export async function meegoResult<T>(run: () => Promise<T>): Promise<MeegoResult<T>> {
  try {
    return { ok: true, data: await run() }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      ...(error instanceof MeegoAuthExpiredError ? { authExpired: true } : {})
    }
  }
}
