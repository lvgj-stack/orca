import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { CodebaseConnectionStatus } from '../../../../../shared/codebase/codebase-credentials'
import { CodebaseHostIntegrationCard } from './codebase-integration-card'

function cardFixture(status: CodebaseConnectionStatus) {
  return defineFixture({
    width: 640,
    setup: () => {
      window.api.codebase = {
        status: async () => status,
        connect: async () => ({ ok: true, account: status.account }),
        disconnect: async () => {},
        mrDetails: async () => null,
        checkRunDetails: async () => null,
        mrAction: async () => ({ ok: true }),
        mrComment: async () => ({ ok: true }),
        updateMRTitle: async () => ({ ok: true })
      }
    },
    render: () => <CodebaseHostIntegrationCard target={{ kind: 'local' }} />
  })
}

export const notConnected = cardFixture({
  configured: false,
  source: 'none',
  credentialProtection: null,
  account: null,
  authMode: null,
  command: null,
  hosts: []
})

export const connected = cardFixture({
  configured: true,
  source: 'stored',
  credentialProtection: null,
  account: 'octocat',
  authMode: 'command',
  command: 'my-cli auth token --json',
  hosts: ['code.example.com']
})
