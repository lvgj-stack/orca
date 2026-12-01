import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { CodebaseAuthMode } from '../../../../../shared/codebase/codebase-credentials'
import { CodebaseCredentialsDialog } from './codebase-credentials-dialog'

function credentialsFixture(initialAuthMode: CodebaseAuthMode) {
  return defineFixture({
    width: 640,
    render: () => (
      <div className="h-[520px] bg-background">
        <CodebaseCredentialsDialog
          open
          target={{ kind: 'local' }}
          onOpenChange={() => {}}
          initialAuthMode={initialAuthMode}
          initialHosts={['code.example.com']}
          initialCommand={initialAuthMode === 'command' ? 'my-cli auth token --json' : null}
        />
      </div>
    )
  })
}

export const tokenCommand = credentialsFixture('command')
export const personalAccessToken = credentialsFixture('token')

export const remoteServer = defineFixture({
  width: 640,
  render: () => (
    <div className="h-[460px] bg-background">
      <CodebaseCredentialsDialog
        open
        target={{ kind: 'environment', environmentId: 'env-1' }}
        onOpenChange={() => {}}
        initialHosts={['code.example.com']}
      />
    </div>
  )
})
