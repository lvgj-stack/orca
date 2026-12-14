import { defineFixture } from '../../../component-fixtures/component-fixture'
import { MeegoConnectDialog } from './meego-connect-dialog'
import { installFixtureMeegoApi } from './meego-api.test-fixture'

function dialog(): React.JSX.Element {
  return (
    <div className="h-[420px] bg-background">
      <MeegoConnectDialog target={{ kind: 'local' }} open onOpenChange={() => {}} />
    </div>
  )
}

export const chooseSite = defineFixture({
  width: 640,
  setup: () => installFixtureMeegoApi({}),
  render: dialog
})

export const waitingForApproval = defineFixture({
  width: 640,
  setup: () => installFixtureMeegoApi({}),
  render: dialog,
  interact: async () => {
    const signIn = [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.textContent?.includes('Sign in with browser')
    )
    signIn?.click()
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
})
