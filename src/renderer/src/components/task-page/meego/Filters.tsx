import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import { MEEGO_TASK_VIEWS, type MeegoTaskView } from '../../../../../shared/meego/meego-types'
import { useMeegoConnection } from '@/lib/work-items/meego/meego-connection-store'
import { TaskPageListBands } from '../ListBands'
import { useMeegoTaskViewStore } from './meego-task-view-store'
import { useMeegoTaskPageTarget } from './use-meego-task-page-target'
import { useMeegoTaskViewLabel } from './meego-task-view-label'

export function TaskPageMeegoFilters({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element {
  const t = useTranslate()
  const target = useMeegoTaskPageTarget(model.accountBackedTaskSourceHostId)
  const { checked, status } = useMeegoConnection(target)
  const action = useMeegoTaskViewStore((s) => s.action)
  const loading = useMeegoTaskViewStore((s) => s.loading)
  const actionLabel = useMeegoTaskViewLabel()
  if (!checked || !status.connected) {
    return <TaskPageListBands model={model} />
  }
  const selectView = (value: MeegoTaskView): void => {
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
          items={MEEGO_TASK_VIEWS.map((value) => ({ value, label: actionLabel(value) }))}
        />
      }
    />
  )
}
