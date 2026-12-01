import { cancelUnreadResponseBody } from '../lib/unread-response-body'
import {
  codebaseAuthHeaders,
  getCodebaseAuthConfig,
  resolveCodebaseToken,
  type CodebaseAuthSource
} from './codebase-auth'

const DEFAULT_TIMEOUT_MS = 8000

export type CodebaseApiErrorKind =
  | 'auth_required'
  | 'not_found'
  | 'rejected'
  | 'timeout'
  | 'unavailable'
  | 'unconfirmed'

export class CodebaseApiError extends Error {
  readonly kind: CodebaseApiErrorKind
  readonly status: number | null
  readonly code: string | null

  constructor(
    message: string,
    kind: CodebaseApiErrorKind,
    options: { status?: number | null; code?: string | null } = {}
  ) {
    super(message)
    this.name = 'CodebaseApiError'
    this.kind = kind
    this.status = options.status ?? null
    this.code = options.code ?? null
  }
}

type CodebaseEnvelope<T> = {
  ResponseMetadata?: {
    RequestId?: string
    Action?: string
    Error?: { Code?: string | null; Message?: string | null } | null
  }
  Result?: T
}

/** Codebase's action API lives under the web origin; the remote host is enough to address it. */
export function codebaseApiUrl(webBaseUrl: string, action: string): URL {
  const url = new URL(`${webBaseUrl.replace(/\/+$/, '')}/api/v2/`)
  url.searchParams.set('Action', action)
  return url
}

function classifyErrorCode(code: string, status: number): CodebaseApiErrorKind {
  const lower = code.toLowerCase()
  if (status === 401 || lower === 'unauthorized' || lower.includes('unauthenticated')) {
    return 'auth_required'
  }
  if (status === 404 || lower.includes('notfound') || lower.includes('not_found')) {
    return 'not_found'
  }
  if (status === 403 || lower.includes('forbidden') || lower.includes('permission')) {
    return 'auth_required'
  }
  return status >= 500 ? 'unavailable' : 'rejected'
}

async function postOnce<T>(
  url: URL,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs: number,
  mutation: boolean
): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...headers
      },
      body: JSON.stringify(body ?? {}),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError'
    // A timed-out mutation may still have been applied remotely.
    throw new CodebaseApiError(
      timedOut ? 'Codebase request timed out' : 'Could not reach Codebase',
      timedOut ? (mutation ? 'unconfirmed' : 'timeout') : 'unavailable'
    )
  }
  let envelope: CodebaseEnvelope<T>
  try {
    envelope = await response.json()
  } catch {
    await cancelUnreadResponseBody(response)
    if (response.ok && mutation) {
      throw new CodebaseApiError('Could not read the Codebase response', 'unconfirmed', {
        status: response.status
      })
    }
    throw new CodebaseApiError(
      `Codebase request failed: HTTP ${response.status}`,
      response.status === 401 ? 'auth_required' : 'unavailable',
      { status: response.status }
    )
  }
  const error = envelope.ResponseMetadata?.Error
  if (error && (error.Code || error.Message)) {
    const code = error.Code ?? 'Error'
    throw new CodebaseApiError(
      `${code}: ${error.Message ?? 'Request failed'}`,
      classifyErrorCode(code, response.status),
      { status: response.status, code }
    )
  }
  if (!response.ok) {
    throw new CodebaseApiError(
      `Codebase request failed: HTTP ${response.status}`,
      classifyErrorCode('', response.status),
      { status: response.status }
    )
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: callers type the action's documented Result shape and read every field as optional.
  return (envelope.Result ?? {}) as T
}

export type CodebaseRequestOptions = {
  timeoutMs?: number
  /** Mutations report ambiguous transport failures as 'unconfirmed' instead of retrying. */
  mutation?: boolean
  /** Probe a candidate credential instead of the configured one. */
  auth?: CodebaseAuthSource
}

/** POST one Codebase action; a command-minted token is re-minted once after a 401. */
export async function codebaseRequest<T>(
  webBaseUrl: string,
  action: string,
  body: unknown,
  options: CodebaseRequestOptions = {}
): Promise<T> {
  const auth = options.auth ?? (await getCodebaseAuthConfig())?.auth ?? null
  if (!auth) {
    throw new CodebaseApiError('Codebase is not connected', 'auth_required')
  }
  const url = codebaseApiUrl(webBaseUrl, action)
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const mutation = options.mutation === true
  const token = await mintToken(auth, false)
  try {
    return await postOnce<T>(url, body, codebaseAuthHeaders(token), timeoutMs, mutation)
  } catch (error) {
    if (
      auth.mode !== 'command' ||
      !(error instanceof CodebaseApiError) ||
      error.kind !== 'auth_required' ||
      error.status !== 401
    ) {
      throw error
    }
    const fresh = await mintToken(auth, true)
    return postOnce<T>(url, body, codebaseAuthHeaders(fresh), timeoutMs, mutation)
  }
}

async function mintToken(auth: CodebaseAuthSource, forceRefresh: boolean): Promise<string> {
  try {
    return await resolveCodebaseToken(auth, { forceRefresh })
  } catch (error) {
    throw new CodebaseApiError(
      error instanceof Error ? error.message : 'Could not get a Codebase token',
      'auth_required'
    )
  }
}

/** True when the host answers like Codebase's action API, with or without valid credentials. */
export async function probeCodebaseApi(webBaseUrl: string, timeoutMs = 4000): Promise<boolean> {
  try {
    const response = await fetch(codebaseApiUrl(webBaseUrl, 'GetUser'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{}',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (!response.headers.get('content-type')?.includes('json')) {
      await cancelUnreadResponseBody(response)
      return false
    }
    const envelope: CodebaseEnvelope<unknown> = await response.json()
    return envelope.ResponseMetadata?.Action === 'GetUser'
  } catch {
    return false
  }
}
