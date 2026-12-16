import { useRef, useState } from 'react'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { installFixtureMeegoApi } from '../../../integrations/task-trackers/meego-api.test-fixture'
import type { WorkspaceAttachment } from '../../../../../../shared/worktree/types'
import { WorktreeLinkedItemsField } from './WorktreeLinkedItemsField'

const NO_ITEMS: WorkspaceAttachment[] = []

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function Preview({
  initialInput = '',
  initialItems = NO_ITEMS
}: {
  initialInput?: string
  initialItems?: WorkspaceAttachment[]
}) {
  const [items, setItems] = useState(initialItems)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="p-4">
      <WorktreeLinkedItemsField
        items={items}
        onItemsChange={setItems}
        onSave={() => {}}
        isFolderWorkspace
        inputRef={inputRef}
        initialKind="github-issue"
        initialInput={initialInput}
        disabled={false}
      />
    </div>
  )
}

const setup = () => installFixtureMeegoApi({ connected: true, host: 'project.feishu.cn' })

export const meegoTab = defineFixture({
  width: 560,
  setup,
  render: () => <Preview />,
  interact: async (frame) => {
    await wait(60)
    const tab = frame.querySelector<HTMLElement>('[data-smart-name-mode="meego"]')
    if (!tab) {
      throw new Error('Missing Meego tab')
    }
    const init = { bubbles: true, cancelable: true, button: 0 }
    tab.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerType: 'mouse' }))
    tab.dispatchEvent(new MouseEvent('mousedown', init))
    tab.click()
    await wait(300)
  }
})

export const meegoPastedUrl = defineFixture({
  width: 560,
  setup,
  render: () => <Preview initialInput="https://project.feishu.cn/demo/story/detail/6512340001" />,
  interact: () => wait(600)
})

export const meegoLinked = defineFixture({
  width: 560,
  setup,
  render: () => (
    <Preview
      initialItems={[
        {
          provider: 'meego',
          type: 'issue',
          number: 6512340002,
          title: '修复看板拖拽后排序丢失',
          url: 'https://project.feishu.cn/demo/issue/detail/6512340002'
        }
      ]}
    />
  )
})
