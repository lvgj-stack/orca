import { CodebaseApiError, codebaseRequest } from './codebase-api-request'
import { getCodebaseRepository } from './codebase-repository'
import {
  codebaseMergeRequestHeadSha,
  type RawCodebaseCheckRun,
  type RawCodebaseMergeRequest
} from './merge-request-mappers'
import type { CodebaseRepoRef } from './repository-ref'

const CHECK_RUN_PAGE_SIZE = 100

export const MERGE_REQUEST_SELECTOR = {
  Branch: true,
  URL: true,
  CheckRunSummaryStatus: true,
  ReviewStatus: true
}

export async function listCheckRuns(
  repo: CodebaseRepoRef,
  raw: RawCodebaseMergeRequest
): Promise<RawCodebaseCheckRun[] | null> {
  const commitId = codebaseMergeRequestHeadSha(raw)
  if (!raw.Id || !raw.TargetRepoId || !commitId) {
    return null
  }
  const result = await codebaseRequest<{ CheckRuns?: RawCodebaseCheckRun[] | null }>(
    repo.webBaseUrl,
    'ListCheckRuns',
    {
      RepoId: raw.TargetRepoId,
      MergeRequestId: raw.Id,
      CommitId: commitId,
      PageNumber: 1,
      PageSize: CHECK_RUN_PAGE_SIZE
    }
  )
  return result.CheckRuns ?? []
}

export async function fetchMergeRequestByNumber(
  repo: CodebaseRepoRef,
  number: number
): Promise<RawCodebaseMergeRequest | null> {
  const repoId = (await getCodebaseRepository(repo)).id
  try {
    const result = await codebaseRequest<{ MergeRequest?: RawCodebaseMergeRequest | null }>(
      repo.webBaseUrl,
      'GetMergeRequest',
      // One MR at a time can afford its version list, which keeps a head for deleted branches.
      { RepoId: repoId, Number: number, Selector: { ...MERGE_REQUEST_SELECTOR, Version: true } }
    )
    return result.MergeRequest ?? null
  } catch (error) {
    if (error instanceof CodebaseApiError && error.kind === 'not_found') {
      return null
    }
    throw error
  }
}
