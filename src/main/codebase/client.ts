import { shouldHideNonOpenReviewOnDefaultBranch } from '../source-control/repo-default-branch'
import {
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions
} from '../source-control/hosted-review-git-options'
import { getCodebaseAuthConfig } from './codebase-auth'
import { codebaseRequest } from './codebase-api-request'
import { getCodebaseRepository } from './codebase-repository'
import {
  mapCodebaseMergeRequest,
  mapCodebaseMergeRequestState,
  type CodebaseMergeRequestInfo,
  type RawCodebaseMergeabilityDetail,
  type RawCodebaseMergeRequest
} from './merge-request-mappers'
import {
  fetchMergeRequestByNumber,
  listCheckRuns,
  MERGE_REQUEST_SELECTOR
} from './merge-request-reads'
import { getCodebaseRepoRef, type CodebaseRepoRef } from './repository-ref'

const LIST_TIMEOUT_MS = 15_000
const BRANCH_MR_PAGE_SIZE = 20

export type CodebaseAuthStatus = {
  configured: boolean
  authenticated: boolean
  account: string | null
  hosts: string[]
}

async function getMergeability(
  repo: CodebaseRepoRef,
  raw: RawCodebaseMergeRequest
): Promise<RawCodebaseMergeabilityDetail | null> {
  if (!raw.Id || !raw.TargetRepoId) {
    return null
  }
  const result = await codebaseRequest<{ MergeabilityDetail?: RawCodebaseMergeabilityDetail }>(
    repo.webBaseUrl,
    'GetMergeRequestMergeabilityDetail',
    { RepoId: raw.TargetRepoId, Id: raw.Id }
  )
  return result.MergeabilityDetail ?? null
}

/** Enrich with check runs (and mergeability for live MRs); enrichment failures keep the row's rollup. */
async function normalizeMergeRequest(
  repo: CodebaseRepoRef,
  raw: RawCodebaseMergeRequest
): Promise<CodebaseMergeRequestInfo | null> {
  const status = raw.Status?.trim().toLowerCase()
  const live = status !== 'merged' && status !== 'closed'
  const [checkRuns, mergeability] = await Promise.all([
    listCheckRuns(repo, raw).catch(() => null),
    live ? getMergeability(repo, raw).catch(() => null) : Promise.resolve(null)
  ])
  return mapCodebaseMergeRequest(raw, {
    webBaseUrl: repo.webBaseUrl,
    repoPath: repo.path,
    checkRuns,
    mergeability
  })
}

/** Open MRs win; otherwise the newest MR from this branch. */
export function pickCodebaseMergeRequestForBranch(
  mergeRequests: readonly RawCodebaseMergeRequest[],
  branchName: string
): RawCodebaseMergeRequest | null {
  const fromBranch = mergeRequests.filter(
    (mr) => (mr.SourceBranchName ?? mr.SourceBranch?.Name) === branchName
  )
  const newestFirst = [...fromBranch].sort((a, b) => (b.Number ?? 0) - (a.Number ?? 0))
  return (
    newestFirst.find((mr) => (mr.Status ?? '').toLowerCase() === 'open') ?? newestFirst[0] ?? null
  )
}

async function fetchMergeRequestForBranch(
  repo: CodebaseRepoRef,
  branchName: string
): Promise<RawCodebaseMergeRequest | null> {
  const repoId = (await getCodebaseRepository(repo)).id
  const result = await codebaseRequest<{ MergeRequests?: RawCodebaseMergeRequest[] | null }>(
    repo.webBaseUrl,
    'ListRepoMergeRequests',
    {
      TargetRepoId: repoId,
      SourceBranch: branchName,
      PageNumber: 1,
      PageSize: BRANCH_MR_PAGE_SIZE,
      Selector: MERGE_REQUEST_SELECTOR
    },
    { timeoutMs: LIST_TIMEOUT_MS }
  )
  return pickCodebaseMergeRequestForBranch(result.MergeRequests ?? [], branchName)
}

export async function getCodebaseMergeRequest(
  repoPath: string,
  number: number,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseMergeRequestInfo | null> {
  const repo = await getCodebaseRepoRef(
    repoPath,
    connectionId,
    getHostedReviewLocalGitOptions(options)
  )
  if (!repo) {
    return null
  }
  try {
    const raw = await fetchMergeRequestByNumber(repo, number)
    return raw ? await normalizeMergeRequest(repo, raw) : null
  } catch {
    return null
  }
}

export async function getCodebaseMergeRequestForBranch(
  repoPath: string,
  branch: string,
  linkedNumber?: number | null,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {},
  throwOnFailure = false
): Promise<CodebaseMergeRequestInfo | null> {
  const branchName = branch.replace(/^refs\/heads\//, '')
  if (!branchName && linkedNumber == null) {
    return null
  }
  const localGitOptions = getHostedReviewLocalGitOptions(options)
  const repo = await getCodebaseRepoRef(repoPath, connectionId, localGitOptions)
  if (!repo) {
    return null
  }
  try {
    if (branchName) {
      const raw = await fetchMergeRequestForBranch(repo, branchName)
      if (raw) {
        const hideOnDefaultBranch = await shouldHideNonOpenReviewOnDefaultBranch({
          state: mapCodebaseMergeRequestState(raw),
          reviewNumber: raw.Number ?? null,
          linkedReviewNumber: linkedNumber,
          branchName,
          repoPath,
          connectionId,
          localGitOptions
        })
        if (!hideOnDefaultBranch) {
          return await normalizeMergeRequest(repo, raw)
        }
      }
    }
    if (typeof linkedNumber !== 'number') {
      return null
    }
    const raw = await fetchMergeRequestByNumber(repo, linkedNumber)
    return raw ? await normalizeMergeRequest(repo, raw) : null
  } catch (error) {
    if (throwOnFailure) {
      throw error
    }
    return null
  }
}

/** Surface lookup failures as unavailable rather than a false missing review. */
export function getCodebaseMergeRequestForBranchOrThrow(
  repoPath: string,
  branch: string,
  linkedNumber?: number | null,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseMergeRequestInfo | null> {
  return getCodebaseMergeRequestForBranch(
    repoPath,
    branch,
    linkedNumber,
    connectionId,
    options,
    true
  )
}

export function getCodebaseRepoSlug(
  repoPath: string,
  connectionId?: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<CodebaseRepoRef | null> {
  return getCodebaseRepoRef(repoPath, connectionId, getHostedReviewLocalGitOptions(options))
}

type RawCodebaseUserResult = { User?: { Username?: string | null } | null }

/** Verifies a credential against one host; used by Settings before saving. */
export async function fetchCodebaseAccount(
  webBaseUrl: string,
  auth?: Parameters<typeof codebaseRequest>[3]
): Promise<string | null> {
  const result = await codebaseRequest<RawCodebaseUserResult>(webBaseUrl, 'GetUser', {}, auth)
  return result.User?.Username ?? null
}

/** Status reads never mint tokens or prompt the keychain; they report the last verified account. */
export async function getCodebaseAuthStatus(): Promise<CodebaseAuthStatus> {
  const config = await getCodebaseAuthConfig({ forceTokenRead: false })
  if (!config) {
    return { configured: false, authenticated: false, account: null, hosts: [] }
  }
  return {
    configured: true,
    authenticated: config.source === 'stored' ? config.account !== null : config.authMode !== null,
    account: config.account,
    hosts: config.hosts
  }
}
