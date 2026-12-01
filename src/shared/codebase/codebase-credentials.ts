import type { SecretAtRestProtection } from '../secure-storage/secret-at-rest-protection'

// 'token' sends a saved personal access token; 'command' runs a local CLI that prints a short-lived token.
export type CodebaseAuthMode = 'token' | 'command'

// Offer Disconnect only for in-app stored credentials.
export type CodebaseCredentialSource = 'environment' | 'stored' | 'none'

export type CodebaseConnectArgs = {
  authMode: CodebaseAuthMode
  token?: string | null
  /** argv-style command line, run without a shell; its stdout is the token (raw or JSON). */
  command?: string | null
  /** Comma or whitespace separated Git remote hosts served by Codebase. */
  hosts?: string | null
}

// Never return credential secrets over IPC to the renderer.
export type CodebaseConnectionStatus = {
  configured: boolean
  credentialProtection?: SecretAtRestProtection | null
  source: CodebaseCredentialSource
  account: string | null
  authMode: CodebaseAuthMode | null
  command: string | null
  hosts: string[]
}

export const CODEBASE_CONNECT_FAILURE_COPY = {
  invalidInput: 'Invalid Codebase credentials',
  tokenRequired: 'Enter a personal access token.',
  commandRequired: 'Enter a command that prints a Codebase token.',
  hostRequired: 'Enter the Git host of your Codebase server, for example code.example.com.',
  commandFailed:
    'The token command failed or printed no token. Run it in a terminal to check it, then try again.',
  rejected: 'Codebase rejected this credential. Check the token or command, then try again.',
  unreachable: 'Could not reach Codebase. Check your connection and the host, then try again.'
} as const

export type CodebaseConnectFailureCode = keyof typeof CODEBASE_CONNECT_FAILURE_COPY

export type CodebaseConnectResult =
  | { ok: true; account: string | null }
  | { ok: false; error: string; errorCode?: string }

export function codebaseConnectFailure(
  errorCode: CodebaseConnectFailureCode
): Extract<CodebaseConnectResult, { ok: false }> {
  return { ok: false, error: CODEBASE_CONNECT_FAILURE_COPY[errorCode], errorCode }
}

/** Accepts `code.example.com`, `https://code.example.com/`, or `git@code.example.com:`; returns lowercase hosts. */
export function parseCodebaseHosts(value: string | null | undefined): string[] {
  const hosts = new Set<string>()
  for (const raw of (value ?? '').split(/[\s,]+/)) {
    const host = normalizeCodebaseHost(raw)
    if (host) {
      hosts.add(host)
    }
  }
  return [...hosts]
}

export function normalizeCodebaseHost(value: string): string | null {
  let host = value.trim().toLowerCase()
  if (!host) {
    return null
  }
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^[^@/]*@/, '')
  host = host.split(/[/:]/)[0] ?? ''
  return /^[a-z0-9.-]+$/.test(host) && host.includes('.') ? host : null
}
