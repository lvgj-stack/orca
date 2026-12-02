import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { MEEGO_TODO_ACTIONS, MEEGO_TYPE_FILTERS } from '../../meego/meego-types'

const ProjectKey = () => z.string().trim().min(1).max(256)
const WorkItemId = () => z.string().regex(/^\d{1,20}$/)

export const MeegoStartSignInParams = lazyZodSchema(() =>
  z.object({ host: z.string().trim().max(512).nullable().optional() })
)

export const MeegoSignInAttemptParams = lazyZodSchema(() =>
  z.object({ attemptId: z.string().uuid() })
)

export const MeegoListTodoParams = lazyZodSchema(() =>
  z.object({
    action: z.enum(MEEGO_TODO_ACTIONS),
    page: z.number().int().min(1).max(1_000).optional(),
    workItemType: z.enum(MEEGO_TYPE_FILTERS).nullable().optional()
  })
)

export const MeegoWorkItemParams = lazyZodSchema(() =>
  z.object({
    projectKey: ProjectKey(),
    workItemId: WorkItemId(),
    workItemTypeKey: z.string().max(256).nullable().optional()
  })
)

export const MeegoAddCommentParams = lazyZodSchema(() =>
  z.object({
    projectKey: ProjectKey(),
    workItemId: WorkItemId(),
    content: z.string().trim().min(1).max(65_536)
  })
)
