import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import { MEEGO_TODO_ACTIONS, type MeegoTodoAction } from '../../../../../shared/meego/meego-types'
import { useMeegoConnection } from '@/lib/work-items/meego/meego-connection-store'
import { TaskPageListBands } from '../ListBands'
import { useMeegoTaskViewStore } from './meego-task-view-store'
import { useMeegoTodoActionLabel } from './meego-todo-action-label'

export function TaskPageMeegoFilters({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element {
  const t = useTranslate()
  const { checked, status } = useMeegoConnection()
  const action = useMeegoTaskViewStore((s) => s.action)
  const loading = useMeegoTaskViewStore((s) => s.loading)
  const actionLabel = useMeegoTodoActionLabel()
  if (!checked || !status.connected) {
    return <TaskPageListBands model={model} />
  }
  const selectView = (value: MeegoTodoAction): void => {
    const view = useMeegoTaskViewStore.getState()
    view.setAction(value)
    view.refresh()
  }
  return (
    <TaskPageListBands
      model={model}
      actions={
        <RailPageRefreshButton
          label={t('components.taskPage.meego.refresh', 'Refresh Meego work items')}
          busy={loading}
          onRefresh={() => useMeegoTaskViewStore.getState().refresh()}
        />
      }
      views={
        <RailPageViews
          label={t('components.taskPage.meego.views', 'Meego')}
          value={action}
          onValueChange={selectView}
          onReselect={selectView}
          items={MEEGO_TODO_ACTIONS.map((value) => ({ value, label: actionLabel(value) }))}
        />
      }
    />
  )
}
