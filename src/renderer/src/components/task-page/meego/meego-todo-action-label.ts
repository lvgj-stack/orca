import { useTranslate } from '@/i18n/use-translate'
import type { MeegoTodoAction } from '../../../../../shared/meego/meego-types'

export function useMeegoTodoActionLabel(): (action: MeegoTodoAction) => string {
  const t = useTranslate()
  return (action) => {
    switch (action) {
      case 'todo':
        return t('components.taskPage.meego.viewTodo', 'To do')
      case 'overdue':
        return t('components.taskPage.meego.viewOverdue', 'Overdue')
      case 'this_week':
        return t('components.taskPage.meego.viewThisWeek', 'This week')
      case 'done':
        return t('components.taskPage.meego.viewDone', 'Done')
    }
  }
}
