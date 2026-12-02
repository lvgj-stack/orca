import type {
  MeegoConnectionStatus,
  MeegoResult,
  MeegoSignInChallenge,
  MeegoSignInResult,
  MeegoTodoAction,
  MeegoTodoPage,
  MeegoWorkItemDetail,
  MeegoWorkItemRef
} from '../../../../shared/meego/meego-types'
import { MEEGO_TASKS_RUNTIME_CAPABILITY } from '../../../../shared/work-items/task-source-runtime-capabilities'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '../rpc/compatibility/runtime-capability-proof'
import { rowLessSourceTarget, type RowLessSource } from '../hosts/selection/default-creation-host'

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

export async function meegoStatus(source: RowLessSource): Promise<MeegoConnectionStatus> {
  const target = rowLessSourceTarget(source)
  return target.kind === 'environment'
    ? callHost(target, 'status', undefined, SETTINGS_TIMEOUT_MS)
    : window.api.meego.status()
}

export async function meegoStartSignIn(
  source: RowLessSource,
  host: string | null
): Promise<MeegoResult<MeegoSignInChallenge>> {
  const target = rowLessSourceTarget(source)
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'startSignIn', { host }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.startSignIn({ host })
  } catch (error) {
    return failure(error)
  }
}

export async function meegoPollSignIn(
  source: RowLessSource,
  attemptId: string
): Promise<MeegoSignInResult> {
  const target = rowLessSourceTarget(source)
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'pollSignIn', { attemptId }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.pollSignIn({ attemptId })
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

export async function meegoCancelSignIn(source: RowLessSource, attemptId: string): Promise<void> {
  const target = rowLessSourceTarget(source)
  await (
    target.kind === 'environment'
      ? callHost(target, 'cancelSignIn', { attemptId }, SETTINGS_TIMEOUT_MS)
      : window.api.meego.cancelSignIn({ attemptId })
  ).catch(() => {})
}

export async function meegoDisconnect(source: RowLessSource): Promise<void> {
  const target = rowLessSourceTarget(source)
  if (target.kind === 'environment') {
    await callHost(target, 'disconnect', undefined, SETTINGS_TIMEOUT_MS)
    return
  }
  await window.api.meego.disconnect()
}

export async function meegoListTodo(
  source: RowLessSource,
  action: MeegoTodoAction,
  page: number
): Promise<MeegoResult<MeegoTodoPage>> {
  const target = rowLessSourceTarget(source)
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'listTodo', { action, page }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.listTodo({ action, page })
  } catch (error) {
    return failure(error)
  }
}

export async function meegoWorkItem(
  source: RowLessSource,
  ref: MeegoWorkItemRef
): Promise<MeegoResult<MeegoWorkItemDetail>> {
  const target = rowLessSourceTarget(source)
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'workItem', ref, NETWORK_TIMEOUT_MS)
      : await window.api.meego.workItem(ref)
  } catch (error) {
    return failure(error)
  }
}

export async function meegoAddComment(
  source: RowLessSource,
  ref: MeegoWorkItemRef,
  content: string
): Promise<MeegoResult<void>> {
  const target = rowLessSourceTarget(source)
  try {
    return target.kind === 'environment'
      ? await callHost(target, 'addComment', { ...ref, content }, NETWORK_TIMEOUT_MS)
      : await window.api.meego.addComment({ ...ref, content })
  } catch (error) {
    return failure(error)
  }
}
