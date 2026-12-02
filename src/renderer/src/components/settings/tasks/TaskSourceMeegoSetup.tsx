import { useState } from 'react'
import { MeegoConnectDialog } from '@/components/integrations/task-trackers/meego-connect-dialog'
import { Button } from '@/components/ui/button'
import { LOCAL_MEEGO_TARGET } from '@/lib/work-items/meego/meego-connection-store'
import { TaskSourceShowInTasksStep } from './TaskSourceShowInTasksStep'
import { TaskSourceStepRow } from './TaskSourceStepRow'
import { useTranslate } from '@/i18n/use-translate'
import { getConnectStepState, type ConnectStepProps } from './task-source-setup-state'

export function MeegoSetupSteps(
  props: ConnectStepProps & { onOpenIntegrations: () => void }
): React.JSX.Element {
  const t = useTranslate()
  const [dialogOpen, setDialogOpen] = useState(false)

  return (
    <>
      <ol className="divide-y divide-border/50">
        <TaskSourceStepRow
          index={1}
          state={getConnectStepState(props)}
          title={t('components.settings.TasksPane.connectMeegoTitle', 'Connect Meego')}
          description={t(
            'components.settings.TasksPane.connectMeegoDescription',
            'Sign in to Feishu Project, Meegle or a self-hosted Meego with your browser.'
          )}
          action={
            <Button
              type="button"
              size="sm"
              variant={props.connected ? 'outline' : 'default'}
              onClick={props.connected ? props.onOpenIntegrations : () => setDialogOpen(true)}
            >
              {props.connected
                ? t('components.settings.TasksPane.manageMeego', 'Manage')
                : t('components.settings.TasksPane.addMeego', 'Connect Meego')}
            </Button>
          }
        />
        <TaskSourceShowInTasksStep
          index={2}
          providerLabel={t('components.settings.TasksPane.meegoLabel', 'Meego')}
          visible={props.visible}
          canHide={props.canHide}
          onToggleVisible={props.onToggleVisible}
        />
      </ol>
      <MeegoConnectDialog
        target={LOCAL_MEEGO_TARGET}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  )
}
