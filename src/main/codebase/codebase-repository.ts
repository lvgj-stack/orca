import { CodebaseApiError, codebaseRequest } from './codebase-api-request'
import type { CodebaseRepoRef } from './repository-ref'

const REPOSITORY_TTL_MS = 60 * 60_000

export type CodebaseRepository = {
  id: string
  defaultBranch: string | null
  mergeMethod: string | null
  removeSourceBranchAfterMerge: boolean | null
}

type RawCodebaseRepository = {
  Id?: string | null
  DefaultBranch?: string | null
  MergeMethod?: string | null
  RemoveSourceBranchAfterMerge?: boolean | null
}

type RepositoryEntry = { repository: Promise<CodebaseRepository>; expiresAt: number }
const repositories = new Map<string, RepositoryEntry>()

/** @internal - exposed for tests only */
export function _resetCodebaseRepositoryCache(): void {
  repositories.clear()
}

export function getCodebaseRepository(repo: CodebaseRepoRef): Promise<CodebaseRepository> {
  const key = `${repo.webBaseUrl}/${repo.path}`
  const cached = repositories.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.repository
  }
  const repository = codebaseRequest<{ Repository?: RawCodebaseRepository | null }>(
    repo.webBaseUrl,
    'GetRepository',
    { Path: repo.path }
  ).then((result) => {
    const raw = result.Repository
    if (!raw?.Id) {
      throw new CodebaseApiError(`Codebase repository ${repo.path} was not found`, 'not_found')
    }
    return {
      id: raw.Id,
      defaultBranch: raw.DefaultBranch ?? null,
      mergeMethod: raw.MergeMethod ?? null,
      removeSourceBranchAfterMerge: raw.RemoveSourceBranchAfterMerge ?? null
    }
  })
  repositories.set(key, { repository, expiresAt: Date.now() + REPOSITORY_TTL_MS })
  repository.catch(() => {
    if (repositories.get(key)?.repository === repository) {
      repositories.delete(key)
    }
  })
  return repository
}
