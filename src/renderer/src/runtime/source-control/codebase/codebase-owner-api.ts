import type { PreloadApi } from '../../../../../preload/api-types'
import { CODEBASE_REVIEW_RUNTIME_CAPABILITY } from '../../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '../../rpc/compatibility/runtime-capability-proof'
import { forgeCredentialTarget, type ForgeRepoSelector } from '../forge/forge-credential-target'
import { mapRepoPathArg } from '../forge/runtime-repo-selector-params'

type CodebaseReviewApi = Pick<
  PreloadApi['codebase'],
  'mrDetails' | 'checkRunDetails' | 'mrAction' | 'mrComment' | 'updateMRTitle'
>

const CODEBASE_RPC_TIMEOUT_MS = 30_000

type CodebaseOwnedRepoArgs = {
  repoPath: string
  repoId?: string | null
  repoOwnerExecutionHostId?: string
}

function runtimeCodebaseApi(environmentId: string): CodebaseReviewApi {
  const call = async <Result>(
    method: string,
    { repoOwnerExecutionHostId: _owner, ...params }: CodebaseOwnedRepoArgs
  ): Promise<Result> => {
    if (
      !(await runtimeEnvironmentSupportsCapability(
        environmentId,
        CODEBASE_REVIEW_RUNTIME_CAPABILITY
      ))
    ) {
      throw new Error(
        translate(
          'runtime.codebase.needsNewerServer',
          'Update the remote Orca server to use Codebase merge requests there.'
        )
      )
    }
    // The owner guard names a host as this client sees it; the server resolves the repo itself.
    return callRuntimeRpc<Result>(
      { kind: 'environment', environmentId },
      method,
      mapRepoPathArg(params),
      { timeoutMs: CODEBASE_RPC_TIMEOUT_MS }
    )
  }
  return {
    mrDetails: (args) => call('codebase.mrDetails', args),
    checkRunDetails: (args) => call('codebase.checkRunDetails', args),
    mrAction: (args) => call('codebase.mrAction', args),
    mrComment: (args) => call('codebase.mrComment', args),
    updateMRTitle: (args) => call('codebase.updateMRTitle', args)
  }
}

/** Codebase calls run where the repo's credential lives: this computer, or the server that owns it. */
export function codebaseApiFor(
  selector: Pick<ForgeRepoSelector, 'repoOwnerExecutionHostId'>
): CodebaseReviewApi {
  const target = forgeCredentialTarget(selector)
  return target.kind === 'environment'
    ? runtimeCodebaseApi(target.environmentId)
    : window.api.codebase
}
