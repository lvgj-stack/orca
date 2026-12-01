import {
  codebaseConnectFailure,
  parseCodebaseHosts,
  type CodebaseConnectArgs,
  type CodebaseConnectionStatus,
  type CodebaseConnectResult
} from '../../shared/codebase/codebase-credentials'
import {
  _resetCodebaseCommandTokenCache,
  getCodebaseAuthConfig,
  getCodebaseCommandToken,
  type CodebaseAuthSource
} from './codebase-auth'
import { CodebaseApiError } from './codebase-api-request'
import { fetchCodebaseAccount } from './client'
import {
  clearStoredCodebaseCredential,
  getCodebaseCredentialProtection,
  saveCodebaseCredential
} from './codebase-credential-store'
import { _resetCodebaseRepoRefCache } from './repository-ref'

const VERIFY_TIMEOUT_MS = 8000

function normalize(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : null
}

/** Verifies against the first host, then saves; hosts let detection skip probing those remotes. */
export async function connectCodebase(input: CodebaseConnectArgs): Promise<CodebaseConnectResult> {
  const hosts = parseCodebaseHosts(input.hosts)
  if (hosts.length === 0) {
    return codebaseConnectFailure('hostRequired')
  }
  const token = input.authMode === 'token' ? normalize(input.token) : null
  const command = input.authMode === 'command' ? normalize(input.command) : null
  if (input.authMode === 'token' && !token) {
    return codebaseConnectFailure('tokenRequired')
  }
  if (input.authMode === 'command' && !command) {
    return codebaseConnectFailure('commandRequired')
  }
  let auth: CodebaseAuthSource
  if (command) {
    try {
      // Force a fresh mint so an edited command is proven, not a cached token from the old one.
      await getCodebaseCommandToken(command, { forceRefresh: true })
    } catch {
      return codebaseConnectFailure('commandFailed')
    }
    auth = { mode: 'command', command }
  } else {
    auth = { mode: 'token', token: token! }
  }

  let account: string | null
  try {
    account = await fetchCodebaseAccount(`https://${hosts[0]}`, {
      auth,
      timeoutMs: VERIFY_TIMEOUT_MS
    })
  } catch (error) {
    return codebaseConnectFailure(
      error instanceof CodebaseApiError && error.kind === 'auth_required'
        ? 'rejected'
        : 'unreachable'
    )
  }
  await saveCodebaseCredential({ authMode: input.authMode, command, hosts, account, token })
  _resetCodebaseRepoRefCache()
  return { ok: true, account }
}

export async function disconnectCodebase(): Promise<void> {
  await clearStoredCodebaseCredential()
  _resetCodebaseCommandTokenCache()
  _resetCodebaseRepoRefCache()
}

// Status reads must avoid keychain prompts and never return secrets.
export async function getCodebaseConnectionStatus(): Promise<CodebaseConnectionStatus> {
  const config = await getCodebaseAuthConfig({ forceTokenRead: false })
  if (!config) {
    return {
      configured: false,
      source: 'none',
      credentialProtection: null,
      account: null,
      authMode: null,
      command: null,
      hosts: []
    }
  }
  return {
    configured: true,
    source: config.source,
    credentialProtection:
      config.source === 'stored' && config.authMode === 'token'
        ? await getCodebaseCredentialProtection()
        : null,
    account: config.account,
    authMode: config.authMode,
    command: config.auth?.mode === 'command' ? config.auth.command : null,
    hosts: config.hosts
  }
}
