import { mkdir, readFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { credentialFileExists, inCredentialFileOrder } from '../credentials/credential-file-io'
import {
  CredentialDecryptionError,
  credentialFileHasContent,
  readStoredCredentialToken,
  writeCredentialFileAtomic,
  writeEncryptedCredential
} from '../credentials/integration-credential-file'
import { readCredentialFileProtection } from '../credentials/credential-file-protection'
import type { CodebaseAuthMode } from '../../shared/codebase/codebase-credentials'
import type { SecretAtRestProtection } from '../../shared/secure-storage/secret-at-rest-protection'

// Plaintext metadata lets status reads and command-mode auth avoid keychain prompts.
export type CodebaseStoredMetadata = {
  version: 1
  authMode: CodebaseAuthMode
  command: string | null
  hosts: string[]
  account: string | null
  updatedAt: string
}

export type CodebaseCredentialSaveInput = Omit<CodebaseStoredMetadata, 'version' | 'updatedAt'> & {
  token: string | null
}

let cachedMetadata: CodebaseStoredMetadata | null = null
let metadataLoadedFromDisk = false
let cachedToken: string | null = null
let credentialError: string | null = null

function getOrcaDir(): string {
  return join(homedir(), '.orca')
}

function getMetadataPath(): string {
  return join(getOrcaDir(), 'codebase-credential.json')
}

function getSecretPath(): string {
  return join(getOrcaDir(), 'codebase-credential.enc')
}

function mutationKey(): string {
  return `${getSecretPath()}.mutation`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function parseMetadata(raw: string): CodebaseStoredMetadata | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed) || (parsed.authMode !== 'token' && parsed.authMode !== 'command')) {
    return null
  }
  return {
    version: 1,
    authMode: parsed.authMode,
    command: optionalString(parsed.command),
    hosts: Array.isArray(parsed.hosts)
      ? parsed.hosts.filter((host): host is string => typeof host === 'string')
      : [],
    account: optionalString(parsed.account),
    updatedAt: optionalString(parsed.updatedAt) ?? ''
  }
}

async function loadMetadata(): Promise<CodebaseStoredMetadata | null> {
  if (!metadataLoadedFromDisk) {
    const path = getMetadataPath()
    cachedMetadata = (await credentialFileExists(path))
      ? parseMetadata(await readFile(path, 'utf-8').catch(() => ''))
      : null
    metadataLoadedFromDisk = true
  }
  return cachedMetadata
}

export function getStoredCodebaseMetadata(): Promise<CodebaseStoredMetadata | null> {
  return inCredentialFileOrder(mutationKey(), loadMetadata)
}

export function getStoredCodebaseCredentialError(): string | null {
  return credentialError
}

export function getCodebaseCredentialProtection(): Promise<SecretAtRestProtection | null> {
  return readCredentialFileProtection(getSecretPath())
}

/** Without force, read memory only; forced decryption may prompt and can throw CredentialDecryptionError. */
export function loadStoredCodebaseToken(options: { force?: boolean } = {}): Promise<string | null> {
  return inCredentialFileOrder(mutationKey(), async () => {
    if (cachedToken !== null || !options.force) {
      return cachedToken
    }
    const path = getSecretPath()
    if (!(await credentialFileHasContent(path))) {
      return null
    }
    try {
      cachedToken = (await readStoredCredentialToken('Codebase', await readFile(path))) || null
      credentialError = null
      return cachedToken
    } catch (error) {
      if (error instanceof CredentialDecryptionError) {
        credentialError = error.message
        throw error
      }
      return null
    }
  })
}

export function saveCodebaseCredential(input: CodebaseCredentialSaveInput): Promise<void> {
  return inCredentialFileOrder(mutationKey(), async () => {
    await mkdir(getOrcaDir(), { recursive: true })
    await (input.token
      ? writeEncryptedCredential('Codebase', getSecretPath(), input.token)
      : unlinkIfPresent(getSecretPath()))
    const metadata: CodebaseStoredMetadata = {
      version: 1,
      authMode: input.authMode,
      command: input.command,
      hosts: input.hosts,
      account: input.account,
      updatedAt: new Date().toISOString()
    }
    await writeCredentialFileAtomic(
      getMetadataPath(),
      Buffer.from(JSON.stringify(metadata, null, 2), 'utf-8')
    )
    cachedMetadata = metadata
    metadataLoadedFromDisk = true
    cachedToken = input.token
    credentialError = null
  })
}

async function unlinkIfPresent(path: string): Promise<void> {
  try {
    await unlink(path)
  } catch (error) {
    if (!isRecord(error) || error.code !== 'ENOENT') {
      throw error
    }
  }
}

// Surface failed deletes so credentials cannot silently reappear on relaunch.
export function clearStoredCodebaseCredential(): Promise<void> {
  return inCredentialFileOrder(mutationKey(), async () => {
    try {
      await unlinkIfPresent(getSecretPath())
      await unlinkIfPresent(getMetadataPath())
    } finally {
      cachedMetadata = null
      metadataLoadedFromDisk = true
      cachedToken = null
      credentialError = null
    }
  })
}
