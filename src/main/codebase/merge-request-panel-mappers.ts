import type { PRCheckDetail, PRCheckRunDetails } from '../../shared/github/checks/check-types'
import type { PRComment } from '../../shared/github/comments/comment-types'
import {
  normalizeCodebaseCheckRun,
  type RawCodebaseCheckRun,
  type RawCodebaseUser
} from './merge-request-mappers'

export type RawCodebaseThread = {
  Id?: string | null
  Status?: string | null
  Outdated?: boolean | null
  Positions?: { Path?: string | null; StartLine?: number | null; EndLine?: number | null }[] | null
  Comments?:
    | {
        Id?: string | null
        Content?: string | null
        CreatedAt?: string | null
        CreatedBy?: (RawCodebaseUser & { AvatarURL?: string | null; Type?: string | null }) | null
      }[]
    | null
}

const CHECK_CONCLUSIONS = [
  'success',
  'failure',
  'cancelled',
  'timed_out',
  'neutral',
  'skipped',
  'pending',
  'action_required'
] as const satisfies readonly NonNullable<PRCheckDetail['conclusion']>[]

export function mapCodebaseCheckRunToPRCheck(raw: RawCodebaseCheckRun): PRCheckDetail {
  const { status, conclusion } = normalizeCodebaseCheckRun(raw)
  const mappedStatus: PRCheckDetail['status'] =
    status === 'completed' ? 'completed' : status === 'queued' ? 'queued' : 'in_progress'
  const checkRunId = Number(raw.Id)
  return {
    name: raw.Name?.trim() || 'Check',
    status: mappedStatus,
    ...(Number.isSafeInteger(checkRunId) && checkRunId > 0 ? { checkRunId } : {}),
    conclusion:
      mappedStatus !== 'completed'
        ? null
        : (CHECK_CONCLUSIONS.find((known) => known === conclusion) ?? 'neutral'),
    url: raw.DetailsURL?.trim() || null,
    ...(raw.StartedAt ? { startedAt: raw.StartedAt } : {}),
    ...(raw.CompletedAt ? { completedAt: raw.CompletedAt } : {})
  }
}

/** Flattens review threads into the panel's comment rows; Codebase comment ids fit in a safe integer. */
export function mapCodebaseThreadsToPRComments(
  threads: readonly RawCodebaseThread[],
  mergeRequestUrl: string
): PRComment[] {
  const comments: PRComment[] = []
  for (const thread of threads) {
    const position = thread.Positions?.[0]
    const endLine = position?.EndLine ?? position?.StartLine ?? undefined
    const startLine =
      position?.StartLine != null && position.StartLine !== endLine ? position.StartLine : undefined
    for (const comment of thread.Comments ?? []) {
      const id = Number(comment.Id)
      if (!Number.isSafeInteger(id)) {
        continue
      }
      const author = comment.CreatedBy
      comments.push({
        id,
        author: author?.Username ?? '',
        authorAvatarUrl: author?.AvatarURL ?? '',
        body: comment.Content ?? '',
        createdAt: comment.CreatedAt ?? '',
        url: mergeRequestUrl,
        ...(position?.Path ? { path: position.Path } : {}),
        ...(typeof endLine === 'number' ? { line: endLine } : {}),
        ...(typeof startLine === 'number' ? { startLine } : {}),
        // Every Codebase comment lives in a thread, inline or not, so all can be replied to and resolved.
        ...(thread.Id
          ? { threadId: thread.Id, isResolved: thread.Status?.toLowerCase() === 'resolved' }
          : {}),
        ...(thread.Outdated === true ? { isOutdated: true } : {}),
        ...(author?.Type ? { isBot: author.Type.toLowerCase() === 'app' } : {})
      })
    }
  }
  return comments.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

// Apps fill either field, and a terse Markdown status can hide a fuller HTML body.
function richerCheckText(markdown?: string | null, html?: string | null): string | null {
  const text = markdown?.trim() ?? ''
  const rich = html?.trim() ?? ''
  return (rich.length > text.length ? rich : text) || null
}

/** Codebase check output is Markdown (some apps only send HTML), shown in the panel's details pane. */
export function mapCodebaseCheckRunDetails(raw: RawCodebaseCheckRun): PRCheckRunDetails {
  const check = mapCodebaseCheckRunToPRCheck(raw)
  const description = raw.Description?.trim()
  return {
    name: check.name,
    status: check.status,
    conclusion: check.conclusion,
    url: check.url,
    detailsUrl: check.url,
    startedAt: check.startedAt ?? null,
    completedAt: check.completedAt ?? null,
    title: description && description !== '[no-display]' ? description : null,
    summary: null,
    text: richerCheckText(raw.Text, raw.TextHTML),
    annotations: (raw.Annotations ?? []).flatMap((annotation) =>
      annotation.Message
        ? [
            {
              path: annotation.Path ?? null,
              startLine: annotation.StartLine ?? null,
              endLine: annotation.EndLine ?? null,
              annotationLevel: annotation.Level ?? null,
              title: null,
              message: annotation.Message,
              rawDetails: null
            }
          ]
        : []
    ),
    jobs: []
  }
}
