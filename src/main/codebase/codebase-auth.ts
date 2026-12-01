import { Buffer } from 'node:buffer'
import { tokenizeCustomCommandTemplate } from '../../shared/source-control/ai/generation/commit-message-prompt'
import {
  parseCodebaseHosts,
  type CodebaseAuthMode,
  type CodebaseCredentialSource
} from '../../shared/codebase/codebase-credentials'
import { resolveCommandOnLocalPath } from '../ipc/command-path/command-path-resolver'
import { execLocalPreflightCommandOrThrow } from '../ipc/preflight/preflight-command-exec'
import { getStoredCodebaseMetadata, loadStoredCodebaseToken } from './codebase-credential-store'

const TOKEN_COMMAND_TIMEOUT_MS = 20_000
// Tokens without a readable expiry are re-minted on this cadence, and immediately after a 401.
const OPAQUE_COMMAND_TOKEN_TTL_MS = 10 * 60_000
const EXPIRY_SAFETY_MARGIN_MS = 60_000

export type CodebaseAuthSource =
  | { mode: 'token'; token: string }
  | { mode: 'command'; command: string }

export type CodebaseAuthConfig = {
  source: Exclude<CodebaseCredentialSource, 'none'>
  /** Known without decrypting anything, so status reads and remote detection stay prompt-free. */
  authMode: CodebaseAuthMode | null
  /** Null when no credential is configured, or a stored token was not read (forceTokenRead: false). */
  auth: CodebaseAuthSource | null
  hosts: string[]
  account: string | null
}

function envValue(name: string): string | null {
  const value = process.env[name]?.trim() ?? ''
  return value.length > 0 ? value : null
}

function envAuthConfig(): CodebaseAuthConfig | null {
  const token = envValue('ORCA_CODEBASE_TOKEN')
  const command = envValue('ORCA_CODEBASE_TOKEN_COMMAND')
  const hosts = parseCodebaseHosts(envValue('ORCA_CODEBASE_HOSTS'))
  if (!token && !command && hosts.length === 0) {
    return null
  }
  const auth: CodebaseAuthSource | null = token
    ? { mode: 'token', token }
    : command
      ? { mode: 'command', command }
      : null
  return { source: 'environment', authMode: auth?.mode ?? null, auth, hosts, account: null }
}

/** Environment wins over the in-app credential, matching the other token-backed forges. */
export async function getCodebaseAuthConfig(
  options: { forceTokenRead?: boolean } = {}
): Promise<CodebaseAuthConfig | null> {
  const env = envAuthConfig()
  if (env) {
    return env
  }
  const metadata = await getStoredCodebaseMetadata()
  if (!metadata) {
    return null
  }
  let auth: CodebaseAuthSource | null = null
  if (metadata.authMode === 'command' && metadata.command) {
    auth = { mode: 'command', command: metadata.command }
  } else if (metadata.authMode === 'token') {
    // Status reads pass forceTokenRead: false so they never trigger a keychain prompt.
    const token = await loadStoredCodebaseToken({ force: options.forceTokenRead !== false }).catch(
      () => null
    )
    auth = token ? { mode: 'token', token } : null
  }
  return {
    source: 'stored',
    authMode: metadata.authMode === 'command' && !metadata.command ? null : metadata.authMode,
    auth,
    hosts: metadata.hosts,
    account: metadata.account
  }
}

function jwtExpiryMs(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) {
    return null
  }
  let decoded: unknown
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'))
  } catch {
    return null
  }
  const exp =
    typeof decoded === 'object' && decoded !== null && 'exp' in decoded ? decoded.exp : null
  return typeof exp === 'number' ? exp * 1000 : null
}

export function isJwtShapedToken(token: string): boolean {
  return /^eyJ[\w-]*\.[\w-]+\.[\w-]*$/.test(token) && jwtExpiryMs(token) !== null
}

/** JWTs go in Codebase's user-JWT header; anything else is a personal access token. */
export function codebaseAuthHeaders(token: string): Record<string, string> {
  return isJwtShapedToken(token)
    ? { 'X-Code-User-JWT': token }
    : { Authorization: `Bearer ${token}` }
}

const TOKEN_KEYS = ['jwt', 'token', 'access_token', 'accessToken'] as const

function findTokenInJson(value: unknown, depth = 0): string | null {
  if (depth > 3 || value === null || typeof value !== 'object') {
    return null
  }
  const entries = new Map<string, unknown>(Object.entries(value))
  for (const key of TOKEN_KEYS) {
    const candidate = entries.get(key)
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim()
    }
  }
  for (const nested of entries.values()) {
    const found = findTokenInJson(nested, depth + 1)
    if (found) {
      return found
    }
  }
  return null
}

/** Accepts a bare token, or JSON carrying it under jwt/token/access_token at any shallow depth. */
export function parseCodebaseTokenCommandOutput(stdout: string): string | null {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return null
  }
  if (trimmed.startsWith('{')) {
    try {
      return findTokenInJson(JSON.parse(trimmed))
    } catch {
      return null
    }
  }
  const lastLine = trimmed.split(/\r?\n/).at(-1)?.trim() ?? ''
  return /^[\w.~+/=-]+$/.test(lastLine) ? lastLine : null
}

type CachedCommandToken = { command: string; token: string; expiresAt: number }
let cachedCommandToken: CachedCommandToken | null = null
let inFlightCommand: { command: string; promise: Promise<string> } | null = null

export class CodebaseTokenCommandError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CodebaseTokenCommandError'
  }
}

async function runTokenCommand(command: string): Promise<string> {
  const tokenized = tokenizeCustomCommandTemplate(
    command,
    process.platform === 'win32' ? 'literal' : 'escape'
  )
  if (!tokenized.ok || tokenized.tokens.length === 0) {
    throw new CodebaseTokenCommandError('The Codebase token command could not be parsed.')
  }
  const [program, ...args] = tokenized.tokens
  // The runner builds the platform-correct env (persisted Windows PATH, WSL guest filtering) itself.
  const binary = (await resolveCommandOnLocalPath(program)) ?? program
  let stdout: string
  try {
    ;({ stdout } = await execLocalPreflightCommandOrThrow(binary, args, {
      timeoutMs: TOKEN_COMMAND_TIMEOUT_MS,
      terminationBarrier: true,
      configuredProxy: true
    }))
  } catch {
    throw new CodebaseTokenCommandError('The Codebase token command failed.')
  }
  const token = parseCodebaseTokenCommandOutput(stdout)
  if (!token) {
    throw new CodebaseTokenCommandError('The Codebase token command printed no token.')
  }
  return token
}

/** Coalesces concurrent mints and reuses a token until shortly before its expiry. */
export async function getCodebaseCommandToken(
  command: string,
  options: { forceRefresh?: boolean } = {}
): Promise<string> {
  const now = Date.now()
  if (
    !options.forceRefresh &&
    cachedCommandToken?.command === command &&
    cachedCommandToken.expiresAt > now
  ) {
    return cachedCommandToken.token
  }
  if (inFlightCommand?.command === command) {
    return inFlightCommand.promise
  }
  const promise = runTokenCommand(command)
    .then((token) => {
      const expiry = jwtExpiryMs(token)
      cachedCommandToken = {
        command,
        token,
        expiresAt:
          expiry !== null
            ? Math.max(now, expiry - EXPIRY_SAFETY_MARGIN_MS)
            : now + OPAQUE_COMMAND_TOKEN_TTL_MS
      }
      return token
    })
    .finally(() => {
      if (inFlightCommand?.promise === promise) {
        inFlightCommand = null
      }
    })
  inFlightCommand = { command, promise }
  return promise
}

export async function resolveCodebaseToken(
  auth: CodebaseAuthSource,
  options: { forceRefresh?: boolean } = {}
): Promise<string> {
  return auth.mode === 'token' ? auth.token : getCodebaseCommandToken(auth.command, options)
}

/** @internal - tests need a clean token cache between cases. */
export function _resetCodebaseCommandTokenCache(): void {
  cachedCommandToken = null
  inFlightCommand = null
}
