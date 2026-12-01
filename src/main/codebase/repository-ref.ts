import { createRemoteRefProbeCache } from '../git/remotes/remote-ref-probe-cache'
import { getPublicForgeProviderForHost } from '../../shared/git/remotes/public-forge-host'
import { getCodebaseAuthConfig } from './codebase-auth'
import { probeCodebaseApi } from './codebase-api-request'

export type CodebaseRepoRef = {
  host: string
  /** Codebase repository path, e.g. `group/repo`. */
  path: string
  webBaseUrl: string
}

type LocalGitExecOptions = {
  wslDistro?: string
}

const NEGATIVE_HOST_PROBE_TTL_MS = 10 * 60_000

const candidateCache = createRemoteRefProbeCache(parseCodebaseRemoteUrl)
const hostProbes = new Map<string, { isCodebase: Promise<boolean>; expiresAt: number }>()

/** @internal - exposed for tests only */
export function _resetCodebaseRepoRefCache(): void {
  candidateCache.clear()
  hostProbes.clear()
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function makeRepoRef(host: string, pathname: string, webOrigin: string): CodebaseRepoRef | null {
  const normalizedHost = host.toLowerCase()
  if (!normalizedHost || getPublicForgeProviderForHost(normalizedHost)) {
    return null
  }
  const segments = pathname
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .split('/')
    .map((segment) => decodeSegment(segment.trim()))
    .filter(Boolean)
  if (segments.length < 2) {
    return null
  }
  return { host: normalizedHost, path: segments.join('/'), webBaseUrl: webOrigin }
}

/** Parses SSH, scp-like and HTTP(S) remotes; it does not prove the host runs Codebase. */
export function parseCodebaseRemoteUrl(remoteUrl: string): CodebaseRepoRef | null {
  const trimmed = remoteUrl.trim()
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    const scpLike = trimmed.match(/^(?:[^@/:]+@)?([^:\s/]+):([^\s]+?)$/)
    return scpLike
      ? makeRepoRef(scpLike[1], scpLike[2], `https://${scpLike[1].toLowerCase()}`)
      : null
  }
  try {
    const url = new URL(trimmed)
    const protocol = url.protocol.toLowerCase()
    if (!['http:', 'https:', 'ssh:', 'git+ssh:'].includes(protocol)) {
      return null
    }
    const webOrigin =
      protocol === 'http:' || protocol === 'https:'
        ? `${protocol}//${url.host.toLowerCase()}`
        : `https://${url.hostname.toLowerCase()}`
    return makeRepoRef(url.hostname, url.pathname, webOrigin)
  } catch {
    return null
  }
}

/** Configured hosts match directly; otherwise a connected user's hosts are fingerprinted once. */
export async function isCodebaseHost(host: string, webBaseUrl: string): Promise<boolean> {
  const config = await getCodebaseAuthConfig({ forceTokenRead: false })
  if (!config) {
    // Unconfigured users never pay for a probe of their self-hosted remotes.
    return false
  }
  if (config.hosts.includes(host)) {
    return true
  }
  if (!config.authMode) {
    return false
  }
  const now = Date.now()
  const cached = hostProbes.get(webBaseUrl)
  if (cached && cached.expiresAt > now) {
    return cached.isCodebase
  }
  const isCodebase = probeCodebaseApi(webBaseUrl)
  hostProbes.set(webBaseUrl, { isCodebase, expiresAt: now + NEGATIVE_HOST_PROBE_TTL_MS })
  void isCodebase.then((positive) => {
    if (positive) {
      hostProbes.set(webBaseUrl, { isCodebase, expiresAt: Number.POSITIVE_INFINITY })
    }
  })
  return isCodebase
}

export async function getCodebaseRepoRefForRemote(
  repoPath: string,
  remoteName: string,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<CodebaseRepoRef | null> {
  const candidate = await candidateCache.get(repoPath, remoteName, connectionId, localGitOptions)
  if (!candidate) {
    return null
  }
  return (await isCodebaseHost(candidate.host, candidate.webBaseUrl)) ? candidate : null
}

export function getCodebaseRepoRef(
  repoPath: string,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<CodebaseRepoRef | null> {
  return getCodebaseRepoRefForRemote(repoPath, 'origin', connectionId, localGitOptions)
}
