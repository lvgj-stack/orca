import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ArrowRight, ExternalLink, FolderOpen, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'
import { folderWorkspaceToWorktree } from '../../../../../shared/folder-workspaces/folder-workspace-worktree'
import type { MeegoWorkItem } from '../../../../../shared/meego/meego-types'
import { composeWorktreeHostIdentity } from '../../../../../shared/worktree/host-qualified-identity'
import type { Worktree } from '../../../../../shared/worktree/types'
import { RailPageScroll } from '@/components/rail-page/RailPage'
import { MeegoIcon } from '@/components/icons/MeegoIcon'
import { MeegoConnectDialog } from '@/components/integrations/task-trackers/meego-connect-dialog'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { getWorktreeAttachmentLabel } from '@/lib/workspace/display/worktree-attachment-label'
import { meegoListTodo } from '@/runtime/meego/runtime-meego-client'
import { meegoTargetKey, useMeegoConnection } from '@/lib/work-items/meego/meego-connection-store'
import {
  buildMeegoWorkItemAttachmentIndex,
  meegoWorkItemAttachmentKey
} from '@/lib/work-items/meego/meego-work-item-workspace-attachment'
import { formatRelativeTime } from '../task-page-source-context'
import { useMeegoTaskViewStore } from './meego-task-view-store'
import { useMeegoTaskViewLabel } from './meego-task-view-label'
import { MeegoWorkItemPanel } from './MeegoWorkItemPanel'
import { useMeegoTaskPageTarget } from './use-meego-task-page-target'
import { openMeegoWorkItemComposer } from './meego-work-item-composer'

type ListState = {
  /** The query this result answers; a different key means the list is still loading. */
  queryKey: string
  items: MeegoWorkItem[]
  page: number
  hasMore: boolean
  error: string | null
}

const EMPTY_LIST: ListState = { queryKey: '', items: [], page: 0, hasMore: false, error: null }

function workItemMeta(item: MeegoWorkItem): string {
  return [item.projectName ?? item.projectKey, item.workItemTypeName ?? item.workItemTypeKey]
    .filter(Boolean)
    .join(' · ')
}

function MeegoWorkItemRow({
  item,
  selected,
  workspaces,
  onOpen,
  onStart
}: {
  item: MeegoWorkItem
  selected: boolean
  workspaces: readonly Worktree[] | undefined
  onOpen: () => void
  onStart: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const meta = workItemMeta(item)
  const state = item.currentNode ?? item.status
  const openWorkspace = (workspace: Worktree): void => {
    const outcome = activateAndRevealWorkspaceWithOutcome(workspace.id, {
      navigationIntent: 'user-open',
      ...(workspace.hostId ? { executionHostId: workspace.hostId } : {})
    })
    if ('refused' in outcome && !outcome.refused.failureNotified) {
      toast.error(
        t(
          'auto.components.TaskPage.585dba2989',
          'Unable to open the workspace attached to this issue.'
        )
      )
    }
  }
  return (
    // Why: the row holds buttons, so it cannot itself be a <button>.
    <div
      role="button"
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onOpen()
        }
      }}
      className={cn(
        'group/row grid min-h-12 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rail-page-row-gutter py-2 text-left transition hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
        selected && 'bg-accent'
      )}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">#{item.id}</span>
          <h3 className="min-w-0 truncate text-[13px] font-medium text-foreground">{item.name}</h3>
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
          {state ? (
            <span className="inline-flex min-w-0 shrink-0 items-center rounded-full border border-border px-1.5 py-0.5 font-medium">
              {state}
            </span>
          ) : null}
          {meta ? <span className="min-w-0 truncate">{meta}</span> : null}
          {item.updatedAt ? (
            <span className="shrink-0">
              · {formatRelativeTime(new Date(item.updatedAt).toISOString())}
            </span>
          ) : null}
          {workspaces?.map((workspace) => {
            const name = getWorktreeAttachmentLabel(workspace)
            return (
              <Button
                key={composeWorktreeHostIdentity(workspace.hostId, workspace.id)}
                type="button"
                variant="ghost-muted-inset"
                size="xs-compact"
                className="min-w-0 max-w-full"
                aria-label={t(
                  'components.taskPage.meego.openWorkspace',
                  'Open workspace {{name}}',
                  {
                    name
                  }
                )}
                onClick={(event) => {
                  event.stopPropagation()
                  openWorkspace(workspace)
                }}
              >
                <FolderOpen className="size-3" />
                <span className="truncate">{name}</span>
              </Button>
            )
          })}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('components.taskPage.meego.openInMeego', 'Open in Meego')}
          title={t('components.taskPage.meego.openInMeego', 'Open in Meego')}
          onClick={(event) => {
            event.stopPropagation()
            openAppHttpLink(item.url)
          }}
        >
          <ExternalLink className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={(event) => {
            event.stopPropagation()
            onStart()
          }}
        >
          {t('components.taskPage.meego.start', 'Start')}
          <ArrowRight className="size-3" />
        </Button>
      </div>
    </div>
  )
}

export function TaskPageMeegoContent({
  model
}: {
  model: Pick<
    TaskPageComposerActionsModel,
    | 'openModal'
    | 'hideTaskSource'
    | 'accountBackedTaskSourceHostId'
    | 'allWorktrees'
    | 'folderWorkspaces'
  >
}): React.JSX.Element {
  const t = useTranslate()
  const { allWorktrees, folderWorkspaces } = model
  const workspaceAttachments = useMemo(
    () =>
      buildMeegoWorkItemAttachmentIndex([
        ...allWorktrees,
        ...folderWorkspaces.map(folderWorkspaceToWorktree)
      ]),
    [allWorktrees, folderWorkspaces]
  )
  const target = useMeegoTaskPageTarget(model.accountBackedTaskSourceHostId)
  const { checked, status, refresh } = useMeegoConnection(target)
  const action = useMeegoTaskViewStore((s) => s.action)
  const refreshNonce = useMeegoTaskViewStore((s) => s.refreshNonce)
  const selected = useMeegoTaskViewStore((s) => s.selected)
  const actionLabel = useMeegoTaskViewLabel()
  const [loadedList, setList] = useState<ListState>(EMPTY_LIST)
  const [loadingMore, setLoadingMore] = useState(false)
  const [connectOpen, setConnectOpen] = useState(false)
  const loadGenerationRef = useRef(0)
  const connected = checked && status.connected
  const queryKey = JSON.stringify([meegoTargetKey(target), status.host, action, refreshNonce])
  const list = connected && loadedList.queryKey === queryKey ? loadedList : EMPTY_LIST

  const load = async (page: number): Promise<void> => {
    const requestKey = queryKey
    const generation = page === 1 ? ++loadGenerationRef.current : loadGenerationRef.current
    const view = useMeegoTaskViewStore.getState()
    if (page === 1) {
      view.setLoading(true)
    } else {
      setLoadingMore(true)
    }
    const result = await meegoListTodo(target, view.action, page)
    if (generation !== loadGenerationRef.current) {
      return
    }
    view.setLoading(false)
    setLoadingMore(false)
    if (!result.ok) {
      if (result.authExpired) {
        void refresh()
      }
      setList((current) => ({
        ...(current.queryKey === requestKey ? current : EMPTY_LIST),
        queryKey: requestKey,
        error: result.error
      }))
      return
    }
    setList((current) => {
      const previous = page === 1 || current.queryKey !== requestKey ? [] : current.items
      const seen = new Set(previous.map((item) => item.id))
      return {
        queryKey: requestKey,
        items: [...previous, ...result.data.items.filter((item) => !seen.has(item.id))],
        page,
        hasMore: result.data.hasMore,
        error: null
      }
    })
  }

  const loadFirstPage = useEffectEvent(() => {
    void load(1)
  })
  useEffect(() => {
    if (connected) {
      loadFirstPage()
    }
  }, [connected, queryKey])

  const startWorkspace = (item: MeegoWorkItem): void => {
    openMeegoWorkItemComposer(item, model.openModal)
  }

  if (!checked) {
    return (
      <div className="mt-4 flex items-center justify-center py-14">
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!connected) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center rounded-md border border-border/50 bg-muted/50 px-6 py-14 text-center shadow-sm">
        <MeegoIcon className="mb-4 size-8 text-muted-foreground/60" />
        <p className="text-base font-medium text-foreground">
          {t('components.taskPage.meego.connectTitle', 'Connect Meego')}
        </p>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          {t(
            'components.taskPage.meego.connectBody',
            'See your Feishu Project or Meegle to-dos here and start a workspace from any of them.'
          )}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button onClick={() => setConnectOpen(true)}>
            {t('components.taskPage.meego.connect', 'Connect Meego')}
          </Button>
          <Button variant="outline" onClick={() => model.hideTaskSource('meego', 'Meego')}>
            {t('components.taskPage.meego.hide', 'Hide Meego')}
          </Button>
        </div>
        <MeegoConnectDialog target={target} open={connectOpen} onOpenChange={setConnectOpen} />
      </div>
    )
  }

  const initialLoading = list.page === 0 && !list.error
  return (
    <div className="flex min-h-0 max-h-full flex-1">
      <div className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
        <div className="flex min-h-10 flex-none items-center justify-between gap-3 border-b border-border/50 bg-muted/35 px-(--rail-page-gutter) py-1">
          <div className="min-w-0 truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            {actionLabel(action)}
            {status.host ? ` · ${status.host}` : ''}
          </div>
          <span className="shrink-0 text-2xs text-muted-foreground">
            {t('components.taskPage.meego.shownCount', '{{count}} shown', {
              count: list.items.length
            })}
          </span>
        </div>
        <RailPageScroll className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
          {list.error ? (
            <div role="alert" className="rail-page-row-gutter py-4 text-sm text-destructive">
              {list.error}
              <Button
                variant="link"
                size="inlineInherit"
                className="ml-2"
                onClick={() => useMeegoTaskViewStore.getState().refresh()}
              >
                {t('components.taskPage.meego.retry', 'Retry')}
              </Button>
            </div>
          ) : null}
          {initialLoading ? (
            <div className="flex items-center justify-center py-14">
              <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : list.items.length === 0 && !list.error ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              {t('components.taskPage.meego.empty', 'Nothing here.')}
            </div>
          ) : (
            <div className="divide-y divide-border/50">
              {list.items.map((item) => (
                <MeegoWorkItemRow
                  key={item.id}
                  item={item}
                  selected={selected?.id === item.id}
                  workspaces={workspaceAttachments.get(
                    meegoWorkItemAttachmentKey(item.id, item.url)
                  )}
                  onOpen={() => useMeegoTaskViewStore.getState().select(item)}
                  onStart={() => startWorkspace(item)}
                />
              ))}
            </div>
          )}
          {list.hasMore ? (
            <div className="flex justify-center py-3">
              <Button
                variant="ghost"
                size="sm"
                disabled={loadingMore}
                onClick={() => void load(list.page + 1)}
              >
                {loadingMore ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
                {t('components.taskPage.meego.loadMore', 'Load more')}
              </Button>
            </div>
          ) : null}
        </RailPageScroll>
      </div>
      {selected ? (
        <MeegoWorkItemPanel
          target={target}
          key={selected.id}
          item={selected}
          onClose={() => useMeegoTaskViewStore.getState().select(null)}
          onStart={(detail) => openMeegoWorkItemComposer(detail, model.openModal)}
        />
      ) : null}
    </div>
  )
}
