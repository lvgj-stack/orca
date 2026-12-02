// Meego's MCP server signs users in with OAuth: RFC 9728 resource metadata, RFC 8414 server
// metadata, RFC 7591 dynamic registration and the RFC 8628 device-code grant. Device code needs no
// loopback redirect, so it works the same from a desktop or a headless remote runtime.
import { getMainHttpClient } from '../network/http-client'
import { meegoOrigin } from '../../shared/meego/meego-links'
import type { MeegoStoredSecret } from './meego-credential-store'

const REQUEST_DEADLINE_MS = 15_000
const DEVICE_CODE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code'
const CLIENT_NAME = 'Orca'

export type MeegoAuthServer = {
  resource: string
  tokenEndpoint: string
  registrationEndpoint: string
  deviceAuthorizationEndpoint: string
}

export type MeegoDeviceChallenge = {
  server: MeegoAuthServer
  clientId: string
  clientSecret: string | null
  deviceCode: string
  userCode: string
  verificationUrl: string
  intervalMs: number
  expiresAt: number
}

export type MeegoTokenPollResult =
  | { status: 'granted'; secret: MeegoStoredSecret }
  | { status: 'pending'; slowDown: boolean }
  | { status: 'expired' }
  | { status: 'denied' }

export class MeegoOAuthError extends Error {
  constructor(
    message: string,
    readonly oauthError: string | null = null
  ) {
    super(message)
    this.name = 'MeegoOAuthError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

async function fetchJson(
  url: string,
  init: RequestInit = {}
): Promise<{ status: number; body: unknown }> {
  const response = await getMainHttpClient().fetch(url, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_DEADLINE_MS),
    headers: { accept: 'application/json', ...init.headers }
  })
  const text = await response.text()
  let body: unknown = null
  if (text.trim()) {
    try {
      body = JSON.parse(text)
    } catch {
      throw new MeegoOAuthError(`Meego returned an unexpected response (HTTP ${response.status}).`)
    }
  }
  return { status: response.status, body }
}

function sameOriginOrHttps(url: string): string {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
    throw new MeegoOAuthError('Meego advertised an insecure sign-in address.')
  }
  return parsed.toString()
}

/** Finds the MCP resource and its authorization server for a Meego host. */
export async function discoverMeegoAuthServer(host: string): Promise<MeegoAuthServer> {
  const origin = meegoOrigin(host)
  const resourceMetadata = await fetchJson(`${origin}/.well-known/oauth-protected-resource`)
  if (resourceMetadata.status !== 200 || !isRecord(resourceMetadata.body)) {
    throw new MeegoOAuthError(
      `${new URL(origin).host} does not look like a Meego server (no MCP sign-in metadata).`
    )
  }
  const resource = stringField(resourceMetadata.body, 'resource') ?? `${origin}/mcp_server/v1`
  const servers = resourceMetadata.body.authorization_servers
  const issuer =
    Array.isArray(servers) && typeof servers[0] === 'string' ? servers[0] : new URL(origin).origin
  const serverMetadata = await fetchJson(
    `${new URL(issuer).origin}/.well-known/oauth-authorization-server`
  )
  if (serverMetadata.status !== 200 || !isRecord(serverMetadata.body)) {
    throw new MeegoOAuthError('Could not read Meego sign-in settings.')
  }
  const tokenEndpoint = stringField(serverMetadata.body, 'token_endpoint')
  const registrationEndpoint = stringField(serverMetadata.body, 'registration_endpoint')
  const deviceAuthorizationEndpoint = stringField(
    serverMetadata.body,
    'device_authorization_endpoint'
  )
  if (!tokenEndpoint || !registrationEndpoint || !deviceAuthorizationEndpoint) {
    throw new MeegoOAuthError('This Meego server does not support device sign-in.')
  }
  return {
    resource: sameOriginOrHttps(resource),
    tokenEndpoint: sameOriginOrHttps(tokenEndpoint),
    registrationEndpoint: sameOriginOrHttps(registrationEndpoint),
    deviceAuthorizationEndpoint: sameOriginOrHttps(deviceAuthorizationEndpoint)
  }
}

async function registerClient(
  server: MeegoAuthServer
): Promise<{ clientId: string; clientSecret: string | null }> {
  const { status, body } = await fetchJson(server.registrationEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: CLIENT_NAME,
      grant_types: ['refresh_token', DEVICE_CODE_GRANT],
      token_endpoint_auth_method: 'none'
    })
  })
  const clientId = isRecord(body) ? stringField(body, 'client_id') : null
  if (status >= 400 || !clientId || !isRecord(body)) {
    throw new MeegoOAuthError(`Meego refused to register Orca (HTTP ${status}).`)
  }
  return { clientId, clientSecret: stringField(body, 'client_secret') }
}

function formBody(values: Record<string, string | null>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value) {
      params.set(key, value)
    }
  }
  return params.toString()
}

const FORM_HEADERS = { 'content-type': 'application/x-www-form-urlencoded' }

export async function startMeegoDeviceSignIn(host: string): Promise<MeegoDeviceChallenge> {
  const server = await discoverMeegoAuthServer(host)
  const client = await registerClient(server)
  const { status, body } = await fetchJson(server.deviceAuthorizationEndpoint, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: formBody({ client_id: client.clientId })
  })
  if (!isRecord(body)) {
    throw new MeegoOAuthError(`Meego did not start a sign-in (HTTP ${status}).`)
  }
  const deviceCode = stringField(body, 'device_code')
  const userCode = stringField(body, 'user_code')
  const verificationUrl =
    stringField(body, 'verification_uri_complete') ?? stringField(body, 'verification_uri')
  if (!deviceCode || !userCode || !verificationUrl) {
    const reason = stringField(body, 'error_description') ?? stringField(body, 'error')
    throw new MeegoOAuthError(reason ?? `Meego did not start a sign-in (HTTP ${status}).`)
  }
  const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : 600
  const interval = typeof body.interval === 'number' ? body.interval : 5
  return {
    server,
    ...client,
    deviceCode,
    userCode,
    verificationUrl: sameOriginOrHttps(verificationUrl),
    intervalMs: Math.max(1, interval) * 1000,
    expiresAt: Date.now() + expiresIn * 1000
  }
}

function secretFromTokenResponse(
  body: Record<string, unknown>,
  base: Pick<MeegoStoredSecret, 'clientId' | 'clientSecret' | 'tokenEndpoint' | 'resource'>,
  previousRefreshToken: string | null
): MeegoStoredSecret | null {
  const accessToken = stringField(body, 'access_token')
  if (!accessToken) {
    return null
  }
  const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : null
  return {
    ...base,
    accessToken,
    // Servers that do not rotate refresh tokens omit them from refresh responses.
    refreshToken: stringField(body, 'refresh_token') ?? previousRefreshToken,
    expiresAt: expiresIn ? Date.now() + expiresIn * 1000 : null
  }
}

export async function pollMeegoDeviceToken(
  challenge: MeegoDeviceChallenge
): Promise<MeegoTokenPollResult> {
  if (Date.now() >= challenge.expiresAt) {
    return { status: 'expired' }
  }
  const { status, body } = await fetchJson(challenge.server.tokenEndpoint, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: formBody({
      grant_type: DEVICE_CODE_GRANT,
      client_id: challenge.clientId,
      device_code: challenge.deviceCode,
      resource: challenge.server.resource
    })
  })
  if (!isRecord(body)) {
    throw new MeegoOAuthError(`Meego sign-in failed (HTTP ${status}).`)
  }
  const secret = secretFromTokenResponse(
    body,
    {
      clientId: challenge.clientId,
      clientSecret: challenge.clientSecret,
      tokenEndpoint: challenge.server.tokenEndpoint,
      resource: challenge.server.resource
    },
    null
  )
  if (secret) {
    return { status: 'granted', secret }
  }
  const error = stringField(body, 'error')
  if (error === 'authorization_pending') {
    return { status: 'pending', slowDown: false }
  }
  if (error === 'slow_down') {
    return { status: 'pending', slowDown: true }
  }
  if (error === 'expired_token') {
    return { status: 'expired' }
  }
  if (error === 'access_denied') {
    return { status: 'denied' }
  }
  throw new MeegoOAuthError(
    stringField(body, 'error_description') ?? `Meego sign-in failed (${error ?? status}).`,
    error
  )
}

/** Returns null when the server refuses the refresh token, so the caller can ask for a new sign-in. */
export async function refreshMeegoToken(
  secret: MeegoStoredSecret
): Promise<MeegoStoredSecret | null> {
  if (!secret.refreshToken) {
    return null
  }
  const { status, body } = await fetchJson(secret.tokenEndpoint, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: formBody({
      grant_type: 'refresh_token',
      client_id: secret.clientId,
      refresh_token: secret.refreshToken,
      resource: secret.resource
    })
  })
  if (!isRecord(body)) {
    throw new MeegoOAuthError(`Meego token refresh failed (HTTP ${status}).`)
  }
  const next = secretFromTokenResponse(body, secret, secret.refreshToken)
  if (next) {
    return next
  }
  const error = stringField(body, 'error')
  if (error === 'invalid_grant' || error === 'invalid_client' || status === 400 || status === 401) {
    return null
  }
  throw new MeegoOAuthError(`Meego token refresh failed (${error ?? status}).`, error)
}
