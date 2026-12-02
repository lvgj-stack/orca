import type {
  MeegoConnectionStatus,
  MeegoResult,
  MeegoSignInChallenge,
  MeegoSignInResult,
  MeegoTaskView,
  MeegoTodoPage,
  MeegoWorkItemDetail,
  MeegoWorkItemRef
} from '../../../../shared/meego/meego-types'
import { meegoTaskViewQuery } from '../../../../shared/meego/meego-types'
import { MEEGO_TASKS_RUNTIME_CAPABILITY } from '../../../../shared/work-items/task-source-runtime-capabilities'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '../rpc/compatibility/runtime-capability-proof'

const SETTINGS_TIMEOUT_MS = 15_000
const NETWORK_TIMEOUT_MS = 45_000

function outdatedHostMessage(): string {
  return translate(
    'runtime.meego.needsNewerServer',
    'Update the remote Orca server to use Meego there.'
  )
}

/** Never falls back to this computer: the sign-in belongs to the host that reads it. */
async function callHost<Result>(
  target: Extract<RuntimeClientTarget, { kind: 'environment' }>,
  method: string,
  params: unknown,
  timeoutMs: number
): Promise<Result> {
  if (
    !(await runtimeEnvironmentSupportsCapability(
      target.environmentId,
      MEEGO_TASKS_RUNTIME_CAPABILITY
    ))
  ) {
    throw new Error(outdatedHostMessage())
  }
  return callRuntimeRpc<Result>(target, `meego.${method}`, params, { timeoutMs })
}

function failure<T>(error: unknown): MeegoResult<T> {
  return { ok: false, error: error instanceof Error ? error.message : String(error) }
}

export async function meegoStatus(target: RuntimeClientTarget): Promise<MeegoConnectionStatus> {
  return target.kind === 'environment'
    ? callHost(target, 'status', undefined, SETTINGS_TIMEOUT_MS)
    : window.api.meego.status()
}

export async function meegoStartSignIn(
  target: RuntimeClientTarget,
  host: string | null
): Promise<MeegoResult<MeegoSignInChallenge>> {
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'startSignIn', { host }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.startSignIn({ host })
  } catch (error) {
    return failure(error)
  }
}

export async function meegoPollSignIn(
  target: RuntimeClientTarget,
  attemptId: string
): Promise<MeegoSignInResult> {
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'pollSignIn', { attemptId }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.pollSignIn({ attemptId })
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

export async function meegoCancelSignIn(
  target: RuntimeClientTarget,
  attemptId: string
): Promise<void> {
  await (
    target.kind === 'environment'
      ? callHost(target, 'cancelSignIn', { attemptId }, SETTINGS_TIMEOUT_MS)
      : window.api.meego.cancelSignIn({ attemptId })
  ).catch(() => {})
}

export async function meegoDisconnect(target: RuntimeClientTarget): Promise<void> {
  if (target.kind === 'environment') {
    await callHost(target, 'disconnect', undefined, SETTINGS_TIMEOUT_MS)
    return
  }
  await window.api.meego.disconnect()
}

export async function meegoListTodo(
  target: RuntimeClientTarget,
  view: MeegoTaskView,
  page: number
): Promise<MeegoResult<MeegoTodoPage>> {
  const args = { ...meegoTaskViewQuery(view), page }
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'listTodo', args, NETWORK_TIMEOUT_MS)
      : await window.api.meego.listTodo(args)
  } catch (error) {
    return failure(error)
  }
}

export async function meegoWorkItem(
  target: RuntimeClientTarget,
  ref: MeegoWorkItemRef
): Promise<MeegoResult<MeegoWorkItemDetail>> {
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'workItem', ref, NETWORK_TIMEOUT_MS)
      : await window.api.meego.workItem(ref)
  } catch (error) {
    return failure(error)
  }
}

export async function meegoAddComment(
  target: RuntimeClientTarget,
  ref: MeegoWorkItemRef,
  content: string
): Promise<MeegoResult<void>> {
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'addComment', { ...ref, content }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.addComment({ ...ref, content })
  } catch (error) {
    return failure(error)
  }
}
