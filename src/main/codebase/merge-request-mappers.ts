import type {
  CheckStatus,
  PRMergeableState,
  PRReviewDecision,
  ProviderCheckSummary
} from '../../shared/github/pull-requests/pull-request-types'
import { summarizeProviderChecks } from '../../shared/source-control/checks/provider-check-summary'

export type RawCodebaseUser = {
  Username?: string | null
  DisplayName?: { Content?: string | null } | null
}

export type RawCodebaseMergeRequest = {
  Id?: string | null
  Number?: number | null
  Status?: string | null
  Title?: string | null
  Draft?: boolean | null
  URL?: string | null
  UpdatedAt?: string | null
  SourceRepoId?: string | null
  TargetRepoId?: string | null
  SourceBranchName?: string | null
  TargetBranchName?: string | null
  SourceBranch?: { Name?: string | null; Commit?: { Id?: string | null } | null } | null
  Versions?: { Number?: number | null; SourceCommitId?: string | null }[] | null
  CheckRunSummaryStatus?: string | null
  ReviewStatus?: { Status?: string | null } | null
  AutoMerge?: boolean | null
  MergeInProgress?: boolean | null
}

export type RawCodebaseCheckRun = {
  Id?: string | null
  Name?: string | null
  Description?: string | null
  Text?: string | null
  TextHTML?: string | null
  Annotations?:
    | {
        Path?: string | null
        StartLine?: number | null
        EndLine?: number | null
        Level?: string | null
        Message?: string | null
      }[]
    | null
  Status?: string | null
  Conclusion?: string | null
  DetailsURL?: string | null
  Required?: boolean | null
  StartedAt?: string | null
  CompletedAt?: string | null
}

export type RawCodebaseMergeabilityDetail = {
  Mergeable?: boolean | null
  Checks?: { Name?: string | null; Passed?: boolean | null; Reason?: string | null }[] | null
}

/** 'mergeable', or Codebase's first blocking reason (e.g. draft, checks_failed, review_not_passed). */
export function codebaseMergeStateStatus(
  detail: RawCodebaseMergeabilityDetail | null | undefined
): string | null {
  if (!detail) {
    return null
  }
  if (detail.Mergeable === true) {
    return 'mergeable'
  }
  const blocker = detail.Checks?.find((check) => check.Passed === false)
  return blocker?.Reason?.trim() || 'blocked'
}

export type CodebaseMergeRequestState = 'open' | 'closed' | 'merged' | 'draft'

export type CodebaseMergeRequestInfo = {
  id: string
  repoId: string
  number: number
  title: string
  state: CodebaseMergeRequestState
  url: string
  status: CheckStatus
  checksSummary?: ProviderCheckSummary
  updatedAt: string
  mergeable: PRMergeableState
  reviewDecision: PRReviewDecision | null
  mergeStateStatus: string | null
  autoMergeEnabled: boolean
  headSha?: string
  baseRefName?: string
}

/** The live branch head, else the newest pushed version (merged MRs often lose their source branch). */
export function codebaseMergeRequestHeadSha(raw: RawCodebaseMergeRequest): string | null {
  const branchHead = raw.SourceBranch?.Commit?.Id?.trim()
  if (branchHead) {
    return branchHead
  }
  const newest = [...(raw.Versions ?? [])].sort((a, b) => (b.Number ?? 0) - (a.Number ?? 0))[0]
  return newest?.SourceCommitId?.trim() || null
}

export function mapCodebaseMergeRequestState(
  raw: Pick<RawCodebaseMergeRequest, 'Status' | 'Draft'>
): CodebaseMergeRequestState {
  const status = raw.Status?.trim().toLowerCase()
  if (status === 'merged') {
    return 'merged'
  }
  if (status === 'closed') {
    return 'closed'
  }
  return raw.Draft ? 'draft' : 'open'
}

// Codebase spells conclusions in past tense; translate to the shared outcome vocabulary.
const CONCLUSION_ALIASES: Record<string, string> = {
  succeeded: 'success',
  passed: 'success',
  failed: 'failure',
  canceled: 'cancelled',
  timeout: 'timed_out'
}

export function normalizeCodebaseCheckRun(check: RawCodebaseCheckRun): {
  status: string | null
  conclusion: string | null
} {
  const conclusion = check.Conclusion?.trim().toLowerCase() || null
  return {
    status: check.Status?.trim().toLowerCase() || null,
    conclusion: conclusion ? (CONCLUSION_ALIASES[conclusion] ?? conclusion) : null
  }
}

export function summarizeCodebaseCheckRuns(
  checks: readonly RawCodebaseCheckRun[]
): ProviderCheckSummary {
  return summarizeProviderChecks(checks.map(normalizeCodebaseCheckRun))
}

/** The MR row carries a rollup verdict even when check runs were not listed. */
export function mapCodebaseCheckRunSummaryStatus(value: string | null | undefined): CheckStatus {
  switch (value?.trim().toLowerCase()) {
    case 'passed':
    case 'succeeded':
    case 'success':
      return 'success'
    case 'failed':
    case 'failure':
    case 'error':
    case 'timed_out':
    case 'cancelled':
    case 'canceled':
      return 'failure'
    case 'pending':
    case 'running':
    case 'queued':
    case 'in_progress':
      return 'pending'
    case undefined:
    default:
      return 'neutral'
  }
}

function checkStatusFromSummary(summary: ProviderCheckSummary): CheckStatus {
  return summary.state === 'none' ? 'neutral' : summary.state
}

export function mapCodebaseReviewDecision(
  value: string | null | undefined
): PRReviewDecision | null {
  switch (value?.trim().toLowerCase()) {
    case 'passed':
    case 'approved':
      return 'APPROVED'
    case 'disapproved':
    case 'rejected':
      return 'CHANGES_REQUESTED'
    case 'pending':
      return 'REVIEW_REQUIRED'
    case undefined:
    default:
      return null
  }
}

/** Only an unresolved conflict makes an MR CONFLICTING; drafts or pending reviews are still mergeable code. */
export function mapCodebaseMergeable(
  detail: RawCodebaseMergeabilityDetail | null | undefined
): PRMergeableState {
  if (!detail) {
    return 'UNKNOWN'
  }
  const conflict = detail.Checks?.find((check) => check.Name === 'checkNoConflict')
  if (conflict?.Passed === false) {
    return 'CONFLICTING'
  }
  return detail.Mergeable === true || conflict?.Passed === true ? 'MERGEABLE' : 'UNKNOWN'
}

export function codebaseMergeRequestUrl(
  webBaseUrl: string,
  repoPath: string,
  number: number
): string {
  return `${webBaseUrl.replace(/\/+$/, '')}/${repoPath}/merge_requests/${number}`
}

export function mapCodebaseMergeRequest(
  raw: RawCodebaseMergeRequest,
  context: {
    webBaseUrl: string
    repoPath: string
    checkRuns?: readonly RawCodebaseCheckRun[] | null
    mergeability?: RawCodebaseMergeabilityDetail | null
  }
): CodebaseMergeRequestInfo | null {
  if (typeof raw.Number !== 'number' || !raw.Id || !raw.Title) {
    return null
  }
  const checksSummary = context.checkRuns ? summarizeCodebaseCheckRuns(context.checkRuns) : null
  const headSha = codebaseMergeRequestHeadSha(raw)
  const baseRefName = raw.TargetBranchName?.trim()
  return {
    id: raw.Id,
    repoId: raw.TargetRepoId ?? '',
    number: raw.Number,
    title: raw.Title,
    state: mapCodebaseMergeRequestState(raw),
    url:
      raw.URL?.trim() || codebaseMergeRequestUrl(context.webBaseUrl, context.repoPath, raw.Number),
    status:
      checksSummary && checksSummary.total > 0
        ? checkStatusFromSummary(checksSummary)
        : mapCodebaseCheckRunSummaryStatus(raw.CheckRunSummaryStatus),
    ...(checksSummary ? { checksSummary } : {}),
    updatedAt: raw.UpdatedAt ?? '',
    mergeable: mapCodebaseMergeable(context.mergeability),
    reviewDecision: mapCodebaseReviewDecision(raw.ReviewStatus?.Status),
    mergeStateStatus: codebaseMergeStateStatus(context.mergeability),
    autoMergeEnabled: raw.AutoMerge === true,
    ...(headSha ? { headSha } : {}),
    ...(baseRefName ? { baseRefName } : {})
  }
}
