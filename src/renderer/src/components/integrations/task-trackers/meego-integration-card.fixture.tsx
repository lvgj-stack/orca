import { defineFixture } from '../../../component-fixtures/component-fixture'
import { MeegoIntegrationCard } from './meego-integration-card'
import { installFixtureMeegoApi } from './meego-api.test-fixture'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export const notConnected = defineFixture({
  width: 640,
  setup: () => installFixtureMeegoApi({}),
  render: () => <MeegoIntegrationCard />,
  interact: () => wait(200)
})

export const connected = defineFixture({
  width: 640,
  setup: () => installFixtureMeegoApi({ connected: true, host: 'project.feishu.cn' }),
  render: () => <MeegoIntegrationCard />,
  interact: () => wait(200)
})
