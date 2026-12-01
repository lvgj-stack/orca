import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { folderIdOfSelector } from '../../../../src/shared/workspace/identity/workspace-scope'
import type { NewWorktreeChildLaunch } from '../../new-workspace/creation/forms/new-worktree-modal-types'
import type { SectionRepo, Worktree } from '../../worktree/workspace-list/workspace-list-types'

/** As on desktop: a live git worktree takes children; a folder workspace has its own create flow. */
export function canCreateChildWorkspace(
  row: Worktree,
  desktopRepos: readonly SectionRepo[]
): boolean {
  // A server's repos aren't in the desktop's list; its form offers only git projects either way.
  const repo = desktopRepos.find((candidate) => candidate.id === row.repoId)
  return (
    folderIdOfSelector(row.worktreeId) === undefined &&
    row.isArchived !== true &&
    repo?.kind !== 'folder'
  )
}

export function newChildWorkspaceLaunch(
  parent: Worktree,
  repo: SectionRepo | undefined
): NewWorktreeChildLaunch {
  return {
    parentWorktreeId: parent.worktreeId,
    parentName: parent.displayName || parent.repo,
    repoId: parent.repoId,
    // Older hosts omit a row's hostId; its project then says which of the desktop's hosts it is on.
    executionHostId:
      normalizeExecutionHostId(parent.hostId) ??
      (repo ? getRepoExecutionHostId(repo) : LOCAL_EXECUTION_HOST_ID)
  }
}
