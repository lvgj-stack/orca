import { getOptionalNullableNumberFlag, getOptionalNumberFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'
import { getOptionalWorktreeLinkFlagValue } from './worktree-link-flag-value'
import { getOptionalGitLabLinkFlag } from './worktree-gitlab-link'

type ReviewTargetLinks = {
  linkedIssue: number | null | undefined
  linkedPR?: number | null
  linkedGitLabIssue?: number | null
  linkedGitLabMR?: number | null
  linkedCodebaseMR?: number | null
}

// Only set may clear a link; create uses non-nullable flags.
export function getReviewTargetLinkFlags(
  flags: Map<string, string | boolean>,
  options: { nullable?: boolean } = {}
): ReviewTargetLinks {
  const getFlag = options.nullable ? getOptionalNullableNumberFlag : getOptionalNumberFlag
  const value = getOptionalWorktreeLinkFlagValue(flags, 'pr', {
    allowNull: options.nullable,
    createHint: 'a positive pull request number'
  })
  const linkedPR = value == null ? value : Number(value)
  if (
    typeof value === 'string' &&
    typeof linkedPR === 'number' &&
    (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(linkedPR) || linkedPR <= 0)
  ) {
    throw new RuntimeClientError('invalid_argument', 'Pass a positive safe integer for --pr.')
  }
  const linkedGitLabIssue = getOptionalGitLabLinkFlag(flags, 'issue', {
    allowNull: options.nullable
  })
  const linkedGitLabMR = getOptionalGitLabLinkFlag(flags, 'mr', { allowNull: options.nullable })
  const linkedCodebaseMR = getOptionalCodebaseMergeRequestFlag(flags, options.nullable === true)
  return {
    linkedIssue: getFlag(flags, 'issue'),
    ...(linkedPR === undefined ? {} : { linkedPR }),
    ...(linkedGitLabIssue === undefined ? {} : { linkedGitLabIssue }),
    ...(linkedGitLabMR === undefined ? {} : { linkedGitLabMR }),
    ...(linkedCodebaseMR === undefined ? {} : { linkedCodebaseMR })
  }
}

// Accepts 42, !42, or a Codebase MR URL ending in /merge_requests/42.
function getOptionalCodebaseMergeRequestFlag(
  flags: Map<string, string | boolean>,
  allowNull: boolean
): number | null | undefined {
  const value = getOptionalWorktreeLinkFlagValue(flags, 'codebase-mr', {
    allowNull,
    createHint: 'a Codebase merge request number or URL'
  })
  if (value == null) {
    return value
  }
  const trimmed = value.trim()
  const digits = /^https?:\/\//i.test(trimmed)
    ? (/\/merge_requests\/(\d+)\/?$/.exec(trimmed)?.[1] ?? '')
    : trimmed.replace(/^!/, '')
  const number = /^\d+$/.test(digits) ? Number(digits) : Number.NaN
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Pass a positive Codebase merge request number or URL for --codebase-mr.'
    )
  }
  return number
}
