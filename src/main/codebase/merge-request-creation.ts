import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type {
  CreateHostedReviewInput,
  CreateHostedReviewResult
} from '../../shared/source-control/hosted-review/hosted-review-contracts'
import {
  normalizeHostedReviewBaseRef,
  normalizeHostedReviewHeadRef
} from '../../shared/source-control/hosted-review/hosted-review-refs'
import { hostedReviewSshConnectionId } from '../source-control/hosted-review-execution-host'
import { readHostedPullRequestTemplate } from '../source-control/pull-request-template'
import { getCodebaseAuthConfig } from './codebase-auth'
import { CodebaseApiError, codebaseRequest } from './codebase-api-request'
import { getCodebaseMergeRequestForBranch } from './client'
import { getCodebaseRepository } from './codebase-repository'
import { codebaseMergeRequestUrl, type RawCodebaseMergeRequest } from './merge-request-mappers'
import { getCodebaseRepoRef } from './repository-ref'

const CREATE_REQUEST_TIMEOUT_MS = 60_000
const FALLBACK_MERGE_METHOD = 'merge'

export async function isCodebaseReviewCreationAuthenticated(): Promise<boolean> {
  return Boolean((await getCodebaseAuthConfig({ forceTokenRead: false }))?.authMode)
}

function classifyCreateError(error: unknown): CreateHostedReviewResult {
  const message = error instanceof Error ? error.message : String(error)
  console.warn('createCodebaseMergeRequest failed:', message)
  const kind = error instanceof CodebaseApiError ? error.kind : null
  const lower = message.toLowerCase()
  if (kind === 'auth_required') {
    return {
      ok: false,
      code: 'auth_required',
      error:
        'Create MR failed: Codebase is not authenticated. Next step: connect Codebase in Settings > Integrations.',
      reason: 'auth_required'
    }
  }
  if (lower.includes('already exist') || lower.includes('alreadyexist')) {
    return {
      ok: false,
      code: 'already_exists',
      error: 'A merge request already exists for this branch.',
      reason: 'existing_review'
    }
  }
  if (kind === 'unconfirmed') {
    return {
      ok: false,
      code: 'unknown_completion',
      error: 'MR creation may have completed. Refreshing branch review state...',
      reason: 'creation_unconfirmed'
    }
  }
  if (kind === 'rejected' || kind === 'not_found') {
    return {
      ok: false,
      code: 'validation',
      error: `Create MR failed: Codebase rejected the merge request (${message}).`,
      reason: 'rejected'
    }
  }
  return {
    ok: false,
    code: 'unknown',
    error: 'Create MR failed: Codebase could not create the merge request. Try again in a moment.',
    reason: 'create_failed'
  }
}

async function findExistingMergeRequest(
  repoPath: string,
  head: string,
  connectionId: string | null
): Promise<{ number: number; url: string } | null> {
  const existing = await getCodebaseMergeRequestForBranch(repoPath, head, null, connectionId)
  return existing && (existing.state === 'open' || existing.state === 'draft')
    ? { number: existing.number, url: existing.url }
    : null
}

export async function createCodebaseMergeRequest(
  repoPath: string,
  input: CreateHostedReviewInput,
  executionHostId: ExecutionHostId
): Promise<CreateHostedReviewResult> {
  if (input.provider !== 'codebase') {
    return {
      ok: false,
      code: 'unsupported_provider',
      error: 'Creating reviews for this provider is not supported yet.',
      reason: 'provider_not_supported'
    }
  }
  // The Codebase API calls run on this client; only the git reads under them are routed.
  const connectionId = hostedReviewSshConnectionId(executionHostId)
  const repo = await getCodebaseRepoRef(repoPath, connectionId)
  if (!repo) {
    return {
      ok: false,
      code: 'unsupported_provider',
      error: 'Creating merge requests requires a Codebase remote.',
      reason: 'unsupported_provider'
    }
  }

  const base = normalizeHostedReviewBaseRef(input.base)
  const head = input.head ? normalizeHostedReviewHeadRef(input.head) : ''
  const title = input.title.trim()
  if (!base || !head || !title) {
    return {
      ok: false,
      code: 'validation',
      error: 'Create MR failed: base branch, head branch, and title are required.',
      reason: 'base_head_title_required'
    }
  }
  if (head.toLowerCase() === base.toLowerCase()) {
    return {
      ok: false,
      code: 'validation',
      error: 'Create MR failed: choose a different base branch before creating a merge request.',
      reason: 'same_base_branch'
    }
  }

  const body =
    input.useTemplate && !input.body?.trim()
      ? await readHostedPullRequestTemplate(repoPath, connectionId)
      : (input.body ?? '')

  try {
    const repository = await getCodebaseRepository(repo)
    const result = await codebaseRequest<{ MergeRequest?: RawCodebaseMergeRequest | null }>(
      repo.webBaseUrl,
      'CreateMergeRequest',
      {
        SourceRepoId: repository.id,
        SourceBranch: head,
        TargetRepoId: repository.id,
        TargetBranch: base,
        Title: title,
        ...(body ? { Description: body } : {}),
        // Codebase requires an explicit method; follow the repository's configured default.
        MergeMethod: repository.mergeMethod ?? FALLBACK_MERGE_METHOD,
        RemoveSourceBranchAfterMerge: repository.removeSourceBranchAfterMerge ?? true,
        ...(input.draft ? { Draft: true } : {})
      },
      { timeoutMs: CREATE_REQUEST_TIMEOUT_MS, mutation: true }
    )
    const number = result.MergeRequest?.Number
    if (typeof number === 'number') {
      return {
        ok: true,
        number,
        url:
          result.MergeRequest?.URL?.trim() ||
          codebaseMergeRequestUrl(repo.webBaseUrl, repo.path, number)
      }
    }
    const found = await findExistingMergeRequest(repoPath, head, connectionId).catch(() => null)
    return found
      ? { ok: true, ...found }
      : {
          ok: false,
          code: 'unknown_completion',
          error: 'MR creation may have completed. Refreshing branch review state...',
          reason: 'creation_unconfirmed'
        }
  } catch (error) {
    const classified = classifyCreateError(error)
    if (
      !classified.ok &&
      (classified.code === 'already_exists' || classified.code === 'unknown_completion')
    ) {
      const existing = await findExistingMergeRequest(repoPath, head, connectionId).catch(
        () => null
      )
      if (existing) {
        return {
          ok: false,
          code: 'already_exists',
          error: 'A merge request already exists for this branch.',
          reason: 'existing_review',
          existingReview: existing
        }
      }
    }
    return classified
  }
}
