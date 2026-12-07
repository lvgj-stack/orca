import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { GitLabProjectRef } from '../../../../../../shared/gitlab/gitlab-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'

export function markGitLabHostedReviewReadyForReview(args: {
  repo: Repo
  mrNumber: number
  projectRef?: GitLabProjectRef | null
}): ReturnType<typeof window.api.gl.updateMR> {
  return gitLabApiFor({
    repoPath: args.repo.path,
    repoOwnerExecutionHostId: getRepoExecutionHostId(args.repo)
  }).updateMR({
    repoPath: args.repo.path,
    repoId: args.repo.id,
    iid: args.mrNumber,
    projectRef: args.projectRef,
    updates: { readyForReview: true }
  })
}

export function mergeGitLabHostedReview(args: {
  repo: Repo
  mrNumber: number
  projectRef?: GitLabProjectRef | null
  method: Parameters<typeof window.api.gl.mergeMR>[0]['method']
}): ReturnType<typeof window.api.gl.mergeMR> {
  return gitLabApiFor({
    repoPath: args.repo.path,
    repoOwnerExecutionHostId: getRepoExecutionHostId(args.repo)
  }).mergeMR({
    repoPath: args.repo.path,
    repoId: args.repo.id,
    iid: args.mrNumber,
    projectRef: args.projectRef,
    method: args.method
  })
}

export function updateGitLabHostedReviewState(args: {
  repo: Repo
  mrNumber: number
  projectRef?: GitLabProjectRef | null
  nextState: 'open' | 'closed'
}): ReturnType<typeof window.api.gl.closeMR> {
  const api = gitLabApiFor({
    repoPath: args.repo.path,
    repoOwnerExecutionHostId: getRepoExecutionHostId(args.repo)
  })
  const target = {
    repoPath: args.repo.path,
    repoId: args.repo.id,
    iid: args.mrNumber,
    projectRef: args.projectRef
  }
  return args.nextState === 'closed' ? api.closeMR(target) : api.reopenMR(target)
}
