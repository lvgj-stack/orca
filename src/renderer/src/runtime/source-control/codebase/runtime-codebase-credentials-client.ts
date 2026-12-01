import type {
  CodebaseConnectArgs,
  CodebaseConnectionStatus,
  CodebaseConnectResult
} from '../../../../../shared/codebase/codebase-credentials'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { CODEBASE_REVIEW_RUNTIME_CAPABILITY } from '../../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '../../rpc/compatibility/runtime-capability-proof'

const CONNECT_TIMEOUT_MS = 30_000
const STATUS_TIMEOUT_MS = 15_000

/** The selected server predates Codebase RPCs; nothing was saved anywhere. */
export class CodebaseHostOutdatedError extends Error {
  constructor() {
    super(
      translate(
        'runtime.codebase.credentialsNeedNewerServer',
        'Update the remote Orca server to save a Codebase token there.'
      )
    )
    this.name = 'CodebaseHostOutdatedError'
  }
}

async function callHost<Result>(
  environmentId: string,
  method: string,
  params: unknown,
  timeoutMs: number
): Promise<Result> {
  // Never fall back to this computer: the credential belongs to the server that reads it.
  if (
    !(await runtimeEnvironmentSupportsCapability(environmentId, CODEBASE_REVIEW_RUNTIME_CAPABILITY))
  ) {
    throw new CodebaseHostOutdatedError()
  }
  return callRuntimeRpc<Result>({ kind: 'environment', environmentId }, method, params, {
    timeoutMs
  })
}

export function codebaseCredentialStatus(
  target: RuntimeClientTarget
): Promise<CodebaseConnectionStatus> {
  return target.kind === 'environment'
    ? callHost(target.environmentId, 'codebase.status', undefined, STATUS_TIMEOUT_MS)
    : window.api.codebase.status()
}

/** A remote server accepts a personal access token only; a token command would run on that server. */
export function codebaseConnect(
  target: RuntimeClientTarget,
  args: CodebaseConnectArgs
): Promise<CodebaseConnectResult> {
  if (target.kind !== 'environment') {
    return window.api.codebase.connect(args)
  }
  return callHost(
    target.environmentId,
    'codebase.connect',
    { authMode: 'token', token: args.token ?? '', hosts: args.hosts ?? '' },
    CONNECT_TIMEOUT_MS
  )
}

export async function codebaseDisconnect(target: RuntimeClientTarget): Promise<void> {
  if (target.kind === 'environment') {
    await callHost(target.environmentId, 'codebase.disconnect', undefined, STATUS_TIMEOUT_MS)
    return
  }
  await window.api.codebase.disconnect()
}
