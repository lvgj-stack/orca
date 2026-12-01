import type { ForgeProvider } from './forge-provider'
import { mapCodebaseReview } from './forge-review-mappers'
import { forgeConnectionId, hostedReviewExecutionArgs } from './forge-provider-execution'

export const codebaseForgeProvider = {
  id: 'codebase',
  supportsReviewCreation: true,
  resolveRepository: async (context) =>
    (await import('../codebase/client')).getCodebaseRepoSlug(
      context.repoPath,
      forgeConnectionId(context),
      ...hostedReviewExecutionArgs(context)
    ),
  async getReviewForBranch(input) {
    // Lookup failure is unavailable, never proof no review exists.
    const { getCodebaseMergeRequestForBranchOrThrow } = await import('../codebase/client')
    const mr = await getCodebaseMergeRequestForBranchOrThrow(
      input.repoPath,
      input.branch,
      input.linkedReviewNumber ?? null,
      forgeConnectionId(input),
      ...hostedReviewExecutionArgs(input)
    )
    return mr ? mapCodebaseReview(mr) : null
  },
  async getReviewByNumber(input) {
    const { getCodebaseMergeRequest } = await import('../codebase/client')
    const mr = await getCodebaseMergeRequest(
      input.repoPath,
      input.number,
      forgeConnectionId(input),
      ...hostedReviewExecutionArgs(input)
    )
    return mr ? mapCodebaseReview(mr) : null
  },
  createReview: async (repoPath, input, executionHostId) =>
    (await import('../codebase/merge-request-creation')).createCodebaseMergeRequest(
      repoPath,
      input,
      executionHostId
    )
} satisfies ForgeProvider
