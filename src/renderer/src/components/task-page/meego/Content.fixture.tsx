import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  FIXTURE_MEEGO_ITEMS,
  installFixtureMeegoApi
} from '../../integrations/task-trackers/meego-api.test-fixture'
import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'
import { TaskPageMeegoContent } from './Content'
import { useMeegoTaskViewStore } from './meego-task-view-store'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const model: Pick<
  TaskPageComposerActionsModel,
  | 'openModal'
  | 'hideTaskSource'
  | 'accountBackedTaskSourceHostId'
  | 'allWorktrees'
  | 'folderWorkspaces'
> = {
  openModal: () => {},
  hideTaskSource: () => {},
  accountBackedTaskSourceHostId: 'local',
  allWorktrees: [],
  folderWorkspaces: []
}

function content(): React.JSX.Element {
  return (
    <div className="flex h-[520px] flex-col bg-background">
      <TaskPageMeegoContent model={model} />
    </div>
  )
}

export const todoList = defineFixture({
  width: 960,
  setup: () => {
    installFixtureMeegoApi({ connected: true, host: 'project.feishu.cn' })
    useMeegoTaskViewStore.setState({ selected: null })
  },
  render: content,
  interact: () => wait(300)
})

export const withDetail = defineFixture({
  width: 1100,
  setup: () => {
    installFixtureMeegoApi({ connected: true, host: 'project.feishu.cn' })
    useMeegoTaskViewStore.setState({ selected: FIXTURE_MEEGO_ITEMS[0] })
  },
  render: content,
  interact: () => wait(400)
})

export const disconnected = defineFixture({
  width: 960,
  setup: () => installFixtureMeegoApi({}),
  render: content,
  interact: () => wait(200)
})
