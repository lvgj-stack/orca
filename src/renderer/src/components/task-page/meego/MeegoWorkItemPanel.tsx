import { useEffect, useState } from 'react'
import { ArrowRight, ExternalLink, LoaderCircle, X } from 'lucide-react'
import type { MeegoWorkItem, MeegoWorkItemDetail } from '../../../../../shared/meego/meego-types'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { meegoAddComment, meegoWorkItem } from '@/runtime/meego/runtime-meego-client'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { formatRelativeTime } from '../task-page-source-context'

export function MeegoWorkItemPanel({
  target,
  item,
  onClose,
  onStart
}: {
  target: RuntimeClientTarget
  item: MeegoWorkItem
  onClose: () => void
  onStart: (item: MeegoWorkItem) => void
}): React.JSX.Element {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const [detail, setDetail] = useState<MeegoWorkItemDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [comment, setComment] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState<string | null>(null)
  const ref = item.projectKey
    ? { projectKey: item.projectKey, workItemId: item.id, workItemTypeKey: item.workItemTypeKey }
    : null

  const projectKey = item.projectKey
  const workItemId = item.id
  const workItemTypeKey = item.workItemTypeKey
  useEffect(() => {
    if (!projectKey) {
      return
    }
    let cancelled = false
    void meegoWorkItem(target, { projectKey, workItemId, workItemTypeKey }).then((result) => {
      if (cancelled) {
        return
      }
      if (result.ok) {
        setDetail(result.data)
        setError(null)
      } else {
        setError(result.error)
      }
    })
    return () => {
      cancelled = true
    }
  }, [projectKey, workItemId, workItemTypeKey, reloadNonce, target])

  const postComment = async (): Promise<void> => {
    if (!ref || !comment.trim()) {
      return
    }
    setPosting(true)
    setPostError(null)
    const result = await meegoAddComment(target, ref, comment)
    if (!mountedRef.current) {
      return
    }
    setPosting(false)
    if (!result.ok) {
      setPostError(result.error)
      return
    }
    setComment('')
    setReloadNonce((n) => n + 1)
  }

  const shownError =
    error ??
    (ref
      ? null
      : t(
          'components.taskPage.meego.missingProject',
          'Meego did not say which space this item belongs to.'
        ))
  const shown = detail ?? item
  const state = shown.currentNode ?? shown.status
  return (
    <aside
      aria-label={t('components.taskPage.meego.details', 'Work item details')}
      className="flex min-h-0 w-[min(420px,45%)] shrink-0 flex-col border-l border-border/60 bg-background"
    >
      <div className="flex items-start gap-2 border-b border-border/50 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] text-muted-foreground">#{shown.id}</p>
          <h2 className="mt-0.5 text-sm font-semibold text-foreground">{shown.name}</h2>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {[state, shown.projectName ?? shown.projectKey, shown.workItemTypeName]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('components.taskPage.meego.closeDetails', 'Close details')}
          onClick={onClose}
        >
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="flex items-center gap-2 border-b border-border/50 px-4 py-2">
        <Button type="button" size="xs" onClick={() => onStart(shown)}>
          {t('components.taskPage.meego.startWorkspace', 'Start workspace')}
          <ArrowRight className="size-3" />
        </Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => openAppHttpLink(shown.url)}>
          <ExternalLink className="size-3" />
          {t('components.taskPage.meego.openInMeego', 'Open in Meego')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-4 py-3 scrollbar-sleek">
        {shownError ? (
          <p role="alert" className="text-xs text-destructive">
            {shownError}
          </p>
        ) : !detail ? (
          <div className="flex justify-center py-8">
            <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {detail.owners.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('components.taskPage.meego.owners', 'Owners: {{names}}', {
                  names: detail.owners.join(', ')
                })}
              </p>
            ) : null}
            <section>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                {t('components.taskPage.meego.description', 'Description')}
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                {detail.description ||
                  t('components.taskPage.meego.noDescription', 'No description.')}
              </p>
            </section>
            <section>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                {t('components.taskPage.meego.comments', 'Comments')}
              </h3>
              {detail.comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t('components.taskPage.meego.noComments', 'No comments yet.')}
                </p>
              ) : (
                <ul className="space-y-3">
                  {detail.comments.map((entry) => (
                    <li key={entry.id} className="text-sm">
                      <p className="text-xs text-muted-foreground">
                        {[
                          entry.author,
                          entry.createdAt
                            ? formatRelativeTime(new Date(entry.createdAt).toISOString())
                            : null
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-foreground">
                        {entry.content}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
      {ref ? (
        <div className="space-y-2 border-t border-border/50 px-4 py-3">
          <Textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder={t('components.taskPage.meego.commentPlaceholder', 'Add a comment…')}
            rows={2}
            disabled={posting}
          />
          {postError ? <p className="text-xs text-destructive">{postError}</p> : null}
          <div className="flex justify-end">
            <Button
              type="button"
              size="xs"
              disabled={posting || !comment.trim()}
              onClick={() => void postComment()}
            >
              {posting ? <LoaderCircle className="size-3 animate-spin" /> : null}
              {t('components.taskPage.meego.comment', 'Comment')}
            </Button>
          </div>
        </div>
      ) : null}
    </aside>
  )
}
