import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError
} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { getMainHttpClient } from '../network/http-client'
import {
  loadStoredMeegoSecret,
  updateMeegoSecret,
  type MeegoStoredSecret
} from './meego-credential-store'
import { refreshMeegoToken } from './meego-oauth'
import { isRow } from './meego-work-item-mapping'

const CALL_DEADLINE_MS = 30_000
/** Refresh slightly early so a call never starts with a token that expires mid-flight. */
const EXPIRY_SKEW_MS = 60_000

export class MeegoNotConnectedError extends Error {
  constructor() {
    super('Meego is not connected.')
    this.name = 'MeegoNotConnectedError'
  }
}

export class MeegoAuthExpiredError extends Error {
  constructor() {
    super('Meego sign-in expired. Connect Meego again.')
    this.name = 'MeegoAuthExpiredError'
  }
}

export class MeegoToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MeegoToolError'
  }
}

export type MeegoToolResult = {
  /** Parsed JSON payload when a text block holds JSON; otherwise null. */
  json: unknown
  text: string
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof StreamableHTTPError && (error.code === 401 || error.code === 403)
}

let refreshing: Promise<MeegoStoredSecret | null> | null = null

/** One refresh at a time: Meego may rotate refresh tokens, and a spent one cannot be reused. */
function refreshShared(secret: MeegoStoredSecret): Promise<MeegoStoredSecret | null> {
  refreshing ??= (async () => {
    try {
      const next = await refreshMeegoToken(secret)
      if (next) {
        await updateMeegoSecret(secret, next)
      }
      return next
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

async function usableSecret(): Promise<MeegoStoredSecret> {
  const secret = await loadStoredMeegoSecret()
  if (!secret) {
    throw new MeegoNotConnectedError()
  }
  if (secret.expiresAt !== null && secret.expiresAt - EXPIRY_SKEW_MS <= Date.now()) {
    const next = await refreshShared(secret)
    if (!next) {
      throw new MeegoAuthExpiredError()
    }
    return next
  }
  return secret
}

async function callOnce(
  secret: MeegoStoredSecret,
  name: string,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<MeegoToolResult> {
  const client = new Client({ name: 'Orca', version: '1' }, { capabilities: {} })
  const transport = new StreamableHTTPClientTransport(new URL(secret.resource), {
    fetch: (url, init) => getMainHttpClient().fetch(String(url), init),
    requestInit: { headers: { authorization: `Bearer ${secret.accessToken}` } }
  })
  const deadline = AbortSignal.any(
    [AbortSignal.timeout(CALL_DEADLINE_MS), signal].filter((s): s is AbortSignal => !!s)
  )
  try {
    await client.connect(transport, { signal: deadline })
    const result = await client.callTool({ name, arguments: args }, undefined, {
      signal: deadline
    })
    return readToolResult(result)
  } finally {
    await client.close().catch(() => {})
  }
}

export function readToolResult(result: unknown): MeegoToolResult {
  const record = isRow(result) ? result : {}
  const blocks = Array.isArray(record.content) ? record.content : []
  const texts: string[] = []
  for (const block of blocks) {
    if (isRow(block) && block.type === 'text' && typeof block.text === 'string') {
      texts.push(block.text)
    }
  }
  const text = texts.join('\n').trim()
  if (record.isError === true) {
    throw new MeegoToolError(meegoToolErrorMessage(text))
  }
  if (record.structuredContent && typeof record.structuredContent === 'object') {
    return { json: record.structuredContent, text }
  }
  for (const candidate of texts) {
    const trimmed = candidate.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return { json: JSON.parse(trimmed), text }
      } catch {
        // Not JSON; fall through to the next block.
      }
    }
  }
  return { json: null, text }
}

/** Drops server trace lines ("logid: …") so users see only the reason. */
function meegoToolErrorMessage(text: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(logid|log_id)\s*:/i.test(line))
  return lines.join(' ').slice(0, 500) || 'Meego request failed.'
}

export async function callMeegoTool(
  name: string,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<MeegoToolResult> {
  const secret = await usableSecret()
  try {
    return await callOnce(secret, name, args, signal)
  } catch (error) {
    if (!isUnauthorized(error)) {
      throw error
    }
    const next = await refreshShared(secret)
    if (!next) {
      throw new MeegoAuthExpiredError()
    }
    try {
      return await callOnce(next, name, args, signal)
    } catch (retryError) {
      throw isUnauthorized(retryError) ? new MeegoAuthExpiredError() : retryError
    }
  }
}

/** For the sign-in flow, before the secret is saved. */
export function callMeegoToolWithSecret(
  secret: MeegoStoredSecret,
  name: string,
  args: Record<string, unknown>
): Promise<MeegoToolResult> {
  return callOnce(secret, name, args)
}
