import type { CodebaseMergeRequestDetails } from '../../shared/codebase/codebase-merge-request-details'
import {
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions
} from '../source-control/hosted-review-git-options'
import { codebaseRequest } from './codebase-api-request'
import { getCodebaseRepository } from './codebase-repository'
import type { PRCheckRunDetails } from '../../shared/github/checks/check-types'
import { codebaseMergeRequestUrl, type RawCodebaseCheckRun } from './merge-request-mappers'
import {
  mapCodebaseCheckRunDetails,
  mapCodebaseCheckRunToPRCheck,
  mapCodebaseThreadsToPRComments,
  type RawCodebaseThread
} from './merge-request-panel-mappers'
import { fetchMergeRequestByNumber, listCheckRuns } from './merge-request-reads'
import { getCodebaseRepoRef } from './repository-ref'

/** One read for the Checks panel: head check runs plus review threads, mirroring GitLab's MR details. */
export async function getCodebaseMergeRequestDetails(
  repoPath: string,
  number: number,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseMergeRequestDetails | null> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return null
  }
  const raw = await fetchMergeRequestByNumber(repo, number)
  if (!raw?.Id || !raw.TargetRepoId) {
    return null
  }
  const [checkRuns, threads] = await Promise.all([
    listCheckRuns(repo, raw),
    codebaseRequest<{ Threads?: RawCodebaseThread[] | null }>(repo.webBaseUrl, 'ListThreads', {
      CommentableType: 'merge_request',
      CommentableId: raw.Id,
      RepoId: raw.TargetRepoId
    })
      .then((result) => result.Threads ?? [])
      .catch(() => null)
  ])
  const url = raw.URL?.trim() || codebaseMergeRequestUrl(repo.webBaseUrl, repo.path, number)
  return {
    checks: (checkRuns ?? []).map(mapCodebaseCheckRunToPRCheck),
    comments: threads ? mapCodebaseThreadsToPRComments(threads, url) : [],
    commentsAvailable: threads !== null
  }
}

export type CodebaseMutationResult = { ok: true } | { ok: false; error: string }

export async function updateCodebaseMergeRequestTitle(
  repoPath: string,
  number: number,
  title: string,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseMutationResult> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return { ok: false, error: 'This repository is not hosted on Codebase.' }
  }
  try {
    const repository = await getCodebaseRepository(repo)
    await codebaseRequest(
      repo.webBaseUrl,
      'UpdateMergeRequest',
      { RepoId: repository.id, Number: number, Title: title },
      { mutation: true }
    )
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not update the merge request title.'
    }
  }
}

export type CodebaseMergeRequestAction = 'merge' | 'close' | 'reopen' | 'ready'

const ACTION_REQUESTS: Record<
  CodebaseMergeRequestAction,
  { action: string; body: Record<string, unknown> }
> = {
  // Merging without a method lets Codebase apply the MR's own configured method and branch cleanup.
  merge: { action: 'MergeMergeRequest', body: {} },
  close: { action: 'CloseMergeRequest', body: {} },
  reopen: { action: 'ReopenMergeRequest', body: {} },
  ready: { action: 'UpdateMergeRequest', body: { Draft: false } }
}

export type CodebaseMergeMethodChoice = 'merge' | 'squash' | 'rebase'

// GitHub's three choices onto Codebase: squash keeps the MR's own merge method.
const MERGE_METHOD_BODIES: Record<CodebaseMergeMethodChoice, Record<string, unknown>> = {
  merge: { MergeMethod: 'merge_commit' },
  rebase: { MergeMethod: 'rebase_merge' },
  squash: { SquashCommits: true }
}

export async function runCodebaseMergeRequestAction(
  repoPath: string,
  number: number,
  action: CodebaseMergeRequestAction,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {},
  mergeMethod?: CodebaseMergeMethodChoice
): Promise<CodebaseMutationResult> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return { ok: false, error: 'This repository is not hosted on Codebase.' }
  }
  const request = ACTION_REQUESTS[action]
  try {
    const repository = await getCodebaseRepository(repo)
    await codebaseRequest(
      repo.webBaseUrl,
      request.action,
      {
        RepoId: repository.id,
        Number: number,
        ...request.body,
        ...(action === 'merge' && mergeMethod ? MERGE_METHOD_BODIES[mergeMethod] : {})
      },
      { mutation: true, timeoutMs: 30_000 }
    )
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Codebase could not update the merge request.'
    }
  }
}

export async function getCodebaseCheckRunDetails(
  repoPath: string,
  checkRunId: number,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<PRCheckRunDetails | null> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return null
  }
  const repository = await getCodebaseRepository(repo)
  const result = await codebaseRequest<{ CheckRun?: RawCodebaseCheckRun | null }>(
    repo.webBaseUrl,
    'GetCheckRun',
    { RepoId: repository.id, Id: String(checkRunId) }
  )
  return result.CheckRun ? mapCodebaseCheckRunDetails(result.CheckRun) : null
}
