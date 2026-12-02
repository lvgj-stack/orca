import { describe, expect, it } from 'vitest'
import { mapMeegoOwners, mapMeegoWorkItem, mapMeegoWorkItems } from './meego-work-item-mapping'

// Shapes copied from live MCP responses (values invented); the tools nest items differently.
describe('Meego MCP response mapping', () => {
  it('reads list_todo rows nested in work_item_info, one entry per work item', () => {
    const payload = {
      total: 3,
      list: [
        {
          work_item_info: {
            work_item_id: 1000000001,
            work_item_type_key: 'story',
            work_item_name: 'Story A'
          },
          project_key: '0123456789abcdef01234567',
          project_name: 'Demo',
          node_info: { node_name: '', node_state_key: 'develop' },
          state_info: { start_state_key_name: '', end_state_key_name: '' }
        },
        {
          work_item_info: {
            work_item_id: 1000000002,
            work_item_type_key: 'issue',
            work_item_name: 'Bug B'
          },
          project_key: '0123456789abcdef01234567',
          project_name: 'Demo',
          node_info: { node_name: '', node_state_key: '' },
          state_info: { start_state_key_name: 'IN PROGRESS', end_state_key_name: 'RESOLVED' },
          finish_time: { finish_time: '2026-12-01 21:44' }
        },
        {
          work_item_info: {
            work_item_id: 1000000002,
            work_item_type_key: 'issue',
            work_item_name: 'Bug B'
          },
          project_key: '0123456789abcdef01234567',
          state_info: { start_state_key_name: 'OPEN', end_state_key_name: 'IN PROGRESS' }
        }
      ],
      session_id: 'x'
    }

    const items = mapMeegoWorkItems(payload, 'project.example.com')

    expect(items.map((item) => [item.id, item.name, item.currentNode, item.status])).toEqual([
      ['1000000001', 'Story A', 'develop', null],
      ['1000000002', 'Bug B', null, 'RESOLVED']
    ])
    expect(items[0]).toMatchObject({
      projectKey: '0123456789abcdef01234567',
      projectName: 'Demo',
      workItemTypeKey: 'story'
    })
    expect(items[1].updatedAt).not.toBeNull()
  })

  it('reads get_workitem_brief attributes and links by the space simple_name', () => {
    const attribute = {
      owned_project: { key: '0123456789abcdef01234567', simple_name: 'demo', name: 'Demo' },
      work_item_id: '1000000001',
      work_item_name: 'Story A',
      work_item_type: { key: 'story', name: 'Story' },
      role_members: [
        { key: 'PM', name: 'PM', members: [{ key: '1', name: 'Ada', email: 'ada@example.com' }] },
        {
          key: 'RD',
          name: 'RD',
          members: [
            { key: '1', name: 'Ada' },
            { key: '2', name: 'Lin' }
          ]
        }
      ],
      update_time: '2026-12-01T10:00:00+08:00',
      work_item_status: { key: 'finished', name: 'Finished' }
    }

    const item = mapMeegoWorkItem({ work_item_attribute: attribute }, 'project.example.com')

    expect(item).toMatchObject({
      id: '1000000001',
      name: 'Story A',
      projectKey: '0123456789abcdef01234567',
      projectName: 'Demo',
      workItemTypeName: 'Story',
      status: 'Finished',
      url: 'https://project.example.com/demo/story/detail/1000000001'
    })
    expect(mapMeegoOwners(attribute)).toEqual(['Ada', 'Lin'])
  })
})
