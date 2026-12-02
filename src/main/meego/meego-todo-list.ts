import { buildMeegoWorkItemUrl, parseMeegoWorkItemUrl } from '../../shared/meego/meego-links'
import type {
  MeegoTodoAction,
  MeegoTodoPage,
  MeegoTypeFilter,
  MeegoWorkItem
} from '../../shared/meego/meego-types'
import { callMeegoTool } from './meego-mcp-client'
import { findRows, isRow, mapMeegoWorkItems, parseMarkdownTable } from './meego-work-item-mapping'

/** list_todo answers 50 rows per page. */
const TODO_PAGE_SIZE = 50
/** 20 pages × 50 rows bounds a filtered view; to-do lists rarely reach it. */
const MAX_FILTERED_TODO_PAGES = 20

// Work item links need the space's simple_name; list_todo only returns the project_key.
const simpleNames = new Map<string, Promise<string | null>>()

function resolveSimpleName(host: string, projectKey: string): Promise<string | null> {
  const cacheKey = `${host}\n${projectKey}`
  let pending = simpleNames.get(cacheKey)
  if (!pending) {
    pending = callMeegoTool('search_project_info', { project_key: projectKey })
      .then((result) => findSimpleName(result.json, projectKey))
      .catch(() => null)
    // A failed lookup is retried on the next list read.
    void pending.then((name) => {
      if (!name) {
        simpleNames.delete(cacheKey)
      }
    })
    simpleNames.set(cacheKey, pending)
  }
  return pending
}

function findSimpleName(payload: unknown, projectKey: string): string | null {
  const projects = isRow(payload) && Array.isArray(payload.projects) ? payload.projects : []
  for (const project of projects) {
    if (
      isRow(project) &&
      project.project_key === projectKey &&
      typeof project.simple_name === 'string' &&
      project.simple_name
    ) {
      return project.simple_name
    }
  }
  return null
}

/** Rebuilds links that had to fall back to the project_key, which Meego URLs do not accept. */
async function withSpaceUrls(host: string, items: MeegoWorkItem[]): Promise<MeegoWorkItem[]> {
  const keys = new Set(
    items.flatMap((item) =>
      item.projectKey && parseMeegoWorkItemUrl(item.url)?.space === item.projectKey
        ? [item.projectKey]
        : []
    )
  )
  const names = new Map(
    await Promise.all(
      [...keys].map(async (key) => [key, await resolveSimpleName(host, key)] as const)
    )
  )
  return items.map((item) => {
    const name = item.projectKey ? names.get(item.projectKey) : null
    return name && item.workItemTypeKey
      ? { ...item, url: buildMeegoWorkItemUrl(host, name, item.workItemTypeKey, item.id) }
      : item
  })
}

async function readTodoPage(
  host: string,
  action: MeegoTodoAction,
  pageNum: number
): Promise<MeegoTodoPage> {
  const result = await callMeegoTool('list_todo', {
    action,
    // 'all' also returns leftover node to-dos on finished work items; only live ones are pending.
    ...(action === 'done' ? {} : { todo_scope: 'in_progress' }),
    page_num: pageNum
  })
  const payload = result.json ?? parseMarkdownTable(result.text)
  const rawCount = findRows(payload).length
  const total = isRow(payload) && typeof payload.total === 'number' ? payload.total : null
  return {
    items: mapMeegoWorkItems(payload, host),
    page: pageNum,
    hasMore: total !== null ? total > pageNum * TODO_PAGE_SIZE : rawCount >= TODO_PAGE_SIZE
  }
}

/** list_todo cannot filter by type, so a filtered view reads every page and narrows them here. */
async function readFilteredTodo(
  host: string,
  action: MeegoTodoAction,
  workItemType: MeegoTypeFilter
): Promise<MeegoTodoPage> {
  const seen = new Set<string>()
  const items: MeegoWorkItem[] = []
  for (let pageNum = 1; pageNum <= MAX_FILTERED_TODO_PAGES; pageNum += 1) {
    const page = await readTodoPage(host, action, pageNum)
    for (const item of page.items) {
      if (item.workItemTypeKey === workItemType && !seen.has(item.id)) {
        seen.add(item.id)
        items.push(item)
      }
    }
    if (!page.hasMore) {
      break
    }
  }
  return { items, page: 1, hasMore: false }
}

/** One page of a to-do list, or a whole list narrowed to one work item type. */
export async function readMeegoTodo(
  host: string,
  action: MeegoTodoAction,
  page: number,
  workItemType: MeegoTypeFilter | null
): Promise<MeegoTodoPage> {
  const result = workItemType
    ? await readFilteredTodo(host, action, workItemType)
    : await readTodoPage(host, action, Math.max(1, Math.floor(page)))
  return { ...result, items: await withSpaceUrls(host, result.items) }
}
