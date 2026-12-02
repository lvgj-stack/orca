import { useTranslate } from '@/i18n/use-translate'
import type { MeegoTaskView } from '../../../../../shared/meego/meego-types'

export function useMeegoTaskViewLabel(): (action: MeegoTaskView) => string {
  const t = useTranslate()
  return (action) => {
    switch (action) {
      case 'todo':
        return t('components.taskPage.meego.viewTodo', 'To do')
      case 'story':
        return t('components.taskPage.meego.viewStories', 'Pending stories')
      case 'issue':
        return t('components.taskPage.meego.viewBugs', 'Pending bugs')
      case 'overdue':
        return t('components.taskPage.meego.viewOverdue', 'Overdue')
      case 'this_week':
        return t('components.taskPage.meego.viewThisWeek', 'This week')
      case 'done':
        return t('components.taskPage.meego.viewDone', 'Done')
    }
  }
}
