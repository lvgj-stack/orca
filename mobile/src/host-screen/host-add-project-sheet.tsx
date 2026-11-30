import { useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import {
  AddProjectView,
  addProjectViewBusy,
  addProjectViewFills
} from '../project-admission/AddProjectView'
import { useAddProjectFlow } from '../project-admission/use-add-project-flow'
import { useAddProjectBackClaim } from '../project-admission/use-add-project-back-claim'
import { useProjectAdmissionHosts } from '../project-admission/use-project-admission-hosts'
import { useReachableServerClients } from '../worktree/execution-hosts/use-reachable-server-clients'
import { withServerHosts } from '../worktree/execution-hosts/server-workspaces'
import type { HostScreenController } from './use-host-screen-controller'

/** The ⋯ menu's Add project: open a folder, clone or create a repository on the computer, without New workspace. */
export function HostAddProjectSheet({ controller }: { controller: HostScreenController }) {
  const queryClient = useQueryClient()
  const { catalog, client, hostCapabilities, hostDisplay, hostId, state } = controller
  const { showAddProject, setShowAddProject, hostLabelById } = state
  const { servers, serverClients } = useReachableServerClients(
    client,
    hostCapabilities,
    showAddProject
  )
  const serverLabels = useMemo(
    () => withServerHosts(hostLabelById, servers ?? [], (host) => host.label),
    [hostLabelById, servers]
  )
  const hosts = useProjectAdmissionHosts({
    client,
    label: hostDisplay.title,
    capabilities: hostCapabilities,
    serverClients,
    serverLabels,
    active: showAddProject
  })
  const flow = useAddProjectFlow({
    hosts,
    // Also runs for a clone left running after the sheet closed: the list picks the project up either way.
    onAdded: (_repo, _host, _tag, current) => {
      if (current) {
        setShowAddProject(false)
      }
      void catalog.fetchWorktrees({ allowDuringModal: true })
      if (hostId) {
        void queryClient.invalidateQueries({ queryKey: ['orca', hostId, 'repo.list'] })
      }
    },
    onExit: () => setShowAddProject(false)
  })
  useAddProjectBackClaim(flow)

  const { open, page } = flow
  useEffect(() => {
    if (showAddProject && page === null) {
      open('choose')
    }
    // A flow that closes (added or exited) clears the request in the same update, so this never reopens it.
  }, [showAddProject, page, open])

  const fills = addProjectViewFills(page)
  return (
    <BottomDrawer
      visible={showAddProject}
      onClose={flow.exit}
      dismissible={!addProjectViewBusy(flow)}
      fillAvailable={fills}
      contentScrollable={!fills}
      dragContentToDismiss={!fills}
    >
      <AddProjectView flow={flow} />
    </BottomDrawer>
  )
}
