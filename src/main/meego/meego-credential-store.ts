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

// Plaintext metadata lets status reads skip keychain prompts; tokens live in the encrypted file.
export type MeegoStoredMetadata = {
  version: 1
  host: string
  accountName: string | null
  updatedAt: string
}

export type MeegoStoredSecret = {
  clientId: string
  clientSecret: string | null
  tokenEndpoint: string
  /** RFC 8707 resource indicator: the MCP endpoint the token is for. */
  resource: string
  accessToken: string
  refreshToken: string | null
  /** Epoch ms; null when the server sent no lifetime. */
  expiresAt: number | null
}

let cachedMetadata: MeegoStoredMetadata | null = null
let metadataLoadedFromDisk = false
let cachedSecret: MeegoStoredSecret | null = null
let credentialError: string | null = null

function getOrcaDir(): string {
  return join(homedir(), '.orca')
}

function getMetadataPath(): string {
  return join(getOrcaDir(), 'meego-credential.json')
}

function getSecretPath(): string {
  return join(getOrcaDir(), 'meego-credential.enc')
}

function mutationKey(): string {
  return `${getSecretPath()}.mutation`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function parseMetadata(raw: string): MeegoStoredMetadata | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || typeof parsed.host !== 'string' || !parsed.host) {
      return null
    }
    return {
      version: 1,
      host: parsed.host,
      accountName: optionalString(parsed.accountName),
      updatedAt: optionalString(parsed.updatedAt) ?? ''
    }
  } catch {
    return null
  }
}

export function parseMeegoStoredSecret(raw: string | null): MeegoStoredSecret | null {
  if (!raw) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      !isRecord(parsed) ||
      typeof parsed.clientId !== 'string' ||
      typeof parsed.tokenEndpoint !== 'string' ||
      typeof parsed.resource !== 'string' ||
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken
    ) {
      return null
    }
    return {
      clientId: parsed.clientId,
      clientSecret: optionalString(parsed.clientSecret),
      tokenEndpoint: parsed.tokenEndpoint,
      resource: parsed.resource,
      accessToken: parsed.accessToken,
      refreshToken: optionalString(parsed.refreshToken),
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null
    }
  } catch {
    return null
  }
}

async function loadMetadata(): Promise<MeegoStoredMetadata | null> {
  if (!metadataLoadedFromDisk) {
    const path = getMetadataPath()
    cachedMetadata = (await credentialFileExists(path))
      ? parseMetadata(await readFile(path, 'utf-8').catch(() => ''))
      : null
    metadataLoadedFromDisk = true
  }
  return cachedMetadata
}

export function getStoredMeegoMetadata(): Promise<MeegoStoredMetadata | null> {
  return inCredentialFileOrder(mutationKey(), loadMetadata)
}

export function getStoredMeegoCredentialError(): string | null {
  return credentialError
}

/** May prompt for keychain access on first read; throws CredentialDecryptionError when denied. */
export function loadStoredMeegoSecret(): Promise<MeegoStoredSecret | null> {
  return inCredentialFileOrder(mutationKey(), async () => {
    if (cachedSecret) {
      return cachedSecret
    }
    const path = getSecretPath()
    if (!(await credentialFileHasContent(path))) {
      return null
    }
    try {
      cachedSecret = parseMeegoStoredSecret(
        await readStoredCredentialToken('Meego', await readFile(path))
      )
      credentialError = null
      return cachedSecret
    } catch (error) {
      if (error instanceof CredentialDecryptionError) {
        credentialError = error.message
      }
      throw error
    }
  })
}

export function saveMeegoCredential(input: {
  host: string
  accountName: string | null
  secret: MeegoStoredSecret
}): Promise<void> {
  return inCredentialFileOrder(mutationKey(), async () => {
    await mkdir(getOrcaDir(), { recursive: true })
    await writeEncryptedCredential('Meego', getSecretPath(), JSON.stringify(input.secret))
    const metadata: MeegoStoredMetadata = {
      version: 1,
      host: input.host,
      accountName: input.accountName,
      updatedAt: new Date().toISOString()
    }
    await writeCredentialFileAtomic(
      getMetadataPath(),
      Buffer.from(JSON.stringify(metadata, null, 2), 'utf-8')
    )
    cachedMetadata = metadata
    metadataLoadedFromDisk = true
    cachedSecret = input.secret
    credentialError = null
  })
}

/** Persists refreshed tokens only while the sign-in they came from is still the saved one. */
export function updateMeegoSecret(
  previous: MeegoStoredSecret,
  next: MeegoStoredSecret
): Promise<boolean> {
  return inCredentialFileOrder(mutationKey(), async () => {
    if (cachedSecret !== previous) {
      return false
    }
    await writeEncryptedCredential('Meego', getSecretPath(), JSON.stringify(next))
    cachedSecret = next
    return true
  })
}

export function updateMeegoAccountName(accountName: string | null): Promise<void> {
  return inCredentialFileOrder(mutationKey(), async () => {
    const metadata = await loadMetadata()
    if (!metadata || metadata.accountName === accountName) {
      return
    }
    const next = { ...metadata, accountName, updatedAt: new Date().toISOString() }
    await writeCredentialFileAtomic(
      getMetadataPath(),
      Buffer.from(JSON.stringify(next, null, 2), 'utf-8')
    )
    cachedMetadata = next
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
export function clearStoredMeegoCredential(): Promise<void> {
  return inCredentialFileOrder(mutationKey(), async () => {
    try {
      await unlinkIfPresent(getSecretPath())
      await unlinkIfPresent(getMetadataPath())
    } finally {
      cachedMetadata = null
      metadataLoadedFromDisk = true
      cachedSecret = null
      credentialError = null
    }
  })
}
