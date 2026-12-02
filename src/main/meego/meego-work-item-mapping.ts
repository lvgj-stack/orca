// Meego MCP tools answer with loosely shaped JSON (field names vary by tool and server version), so
// mapping looks for the first matching key instead of trusting one schema.
import { buildMeegoWorkItemUrl, parseMeegoWorkItemUrl } from '../../shared/meego/meego-links'
import type { MeegoWorkItem, MeegoWorkItemComment } from '../../shared/meego/meego-types'

type Row = Record<string, unknown>

export function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed : null
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }
  return null
}

function firstText(row: Row, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = text(row[key])
    if (value) {
      return value
    }
  }
  return null
}

/** A status-like value: plain text, or an object carrying a display name. */
function label(value: unknown): string | null {
  const direct = text(value)
  if (direct) {
    return direct
  }
  if (isRow(value)) {
    return firstText(value, ['name', 'label', 'state_name', 'status_name', 'value', 'state_key'])
  }
  if (Array.isArray(value)) {
    const parts = value.map(label).filter((part): part is string => !!part)
    return parts.length > 0 ? parts.join(', ') : null
  }
  return null
}

function timestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Seconds before 2286 are below 1e10; milliseconds are above.
    return value < 1e10 ? value * 1000 : value
  }
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value)
    if (Number.isFinite(numeric)) {
      return timestamp(numeric)
    }
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

const ID_KEYS = ['work_item_id', 'workItemId', 'id', 'instance_id', '工作项ID', '工作项id'] as const
const NAME_KEYS = ['name', 'work_item_name', 'title', 'instance_name', '名称', '标题'] as const

function nested(row: Row, key: string): Row | null {
  const value = row[key]
  return isRow(value) ? value : null
}

/** Tools wrap the item differently: list_todo uses work_item_info, get_workitem_brief work_item_attribute. */
function flattenWorkItemRow(raw: Row): Row {
  return {
    ...nested(raw, 'work_item_attribute'),
    ...nested(raw, 'work_item'),
    ...nested(raw, 'work_item_info'),
    ...raw
  }
}

function isWorkItemRow(row: Row): boolean {
  const flat = flattenWorkItemRow(row)
  return Boolean(firstText(flat, ID_KEYS) && firstText(flat, NAME_KEYS))
}

/** list_todo: stories report their node in node_info, state-flow items (bugs) in state_info. */
function todoNode(row: Row): string | null {
  const node = nested(row, 'node_info')
  return node ? firstText(node, ['node_name', 'node_state_key']) : null
}

function todoState(row: Row): string | null {
  const state = nested(row, 'state_info')
  // Done rows are transitions (start → end); the end state is where the item now is.
  return state ? firstText(state, ['end_state_key_name', 'start_state_key_name']) : null
}

export function mapMeegoWorkItem(raw: Row, host: string): MeegoWorkItem | null {
  const row = flattenWorkItemRow(raw)
  const urlText = firstText(row, ['url', 'link', 'work_item_url', 'detail_url'])
  const urlParts = urlText ? parseMeegoWorkItemUrl(urlText) : null
  const id = firstText(row, ID_KEYS) ?? urlParts?.workItemId ?? null
  const name = firstText(row, NAME_KEYS)
  if (!id || !name || !/^\d+$/.test(id)) {
    return null
  }
  const project = nested(row, 'owned_project') ?? nested(row, 'project')
  const projectKey =
    firstText(row, ['project_key', 'projectKey']) ??
    (project ? firstText(project, ['project_key', 'key']) : null)
  const simpleName =
    firstText(row, ['simple_name', 'project_simple_name']) ??
    (project ? firstText(project, ['simple_name']) : null) ??
    urlParts?.space ??
    null
  const typeRow = nested(row, 'work_item_type')
  const workItemTypeKey =
    firstText(row, ['work_item_type_key', 'workItemTypeKey', 'type_key']) ??
    (typeRow ? firstText(typeRow, ['type_key', 'key']) : null) ??
    urlParts?.workItemTypeKey ??
    null
  const space = simpleName ?? projectKey
  return {
    id,
    name,
    projectKey,
    projectName:
      firstText(row, ['project_name', 'projectName', 'space_name']) ??
      (project ? firstText(project, ['name', 'project_name']) : null),
    workItemTypeKey,
    workItemTypeName:
      firstText(row, ['work_item_type_name', 'type_name']) ??
      (typeRow ? firstText(typeRow, ['name']) : null),
    status:
      todoState(row) ??
      label(row.work_item_status ?? row.status ?? row.state ?? row.sub_stage ?? row.current_status),
    currentNode:
      todoNode(row) ?? label(row.node_name ?? row.current_node ?? row.node ?? row.todo_node),
    url:
      urlText ??
      (space && workItemTypeKey
        ? buildMeegoWorkItemUrl(host, space, workItemTypeKey, id)
        : buildMeegoWorkItemUrl(host, projectKey ?? '_', workItemTypeKey ?? 'story', id)),
    updatedAt: timestamp(
      row.updated_at ??
        row.update_time ??
        row.updatedAt ??
        row.modify_time ??
        nested(row, 'finish_time')?.finish_time
    )
  }
}

/** The rows of a list response, wherever the tool put them. */
export function findRows(payload: unknown, depth = 0): Row[] {
  if (Array.isArray(payload)) {
    const rows = payload.filter(isRow)
    if (rows.some(isWorkItemRow)) {
      return rows
    }
    if (depth < 4) {
      for (const entry of rows) {
        const found = findRows(entry, depth + 1)
        if (found.length > 0) {
          return rows.flatMap((row) => findRows(row, depth + 1))
        }
      }
    }
    return []
  }
  if (!isRow(payload) || depth >= 4) {
    return []
  }
  for (const value of Object.values(payload)) {
    const found = findRows(value, depth + 1)
    if (found.length > 0) {
      return found
    }
  }
  return []
}

export function mapMeegoWorkItems(payload: unknown, host: string): MeegoWorkItem[] {
  const seen = new Set<string>()
  const items: MeegoWorkItem[] = []
  for (const row of findRows(payload)) {
    const item = mapMeegoWorkItem(row, host)
    if (item && !seen.has(item.id)) {
      seen.add(item.id)
      items.push(item)
    }
  }
  return items
}

/** A Markdown table (some tools answer with one) as rows keyed by header. */
export function parseMarkdownTable(text: string): Row[] {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|'))
  if (lines.length < 3) {
    return []
  }
  const cells = (line: string) =>
    line
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim())
  const header = cells(lines[0])
  return lines.slice(2).flatMap((line) => {
    const values = cells(line)
    if (values.length !== header.length) {
      return []
    }
    return [Object.fromEntries(header.map((key, index) => [key, values[index]]))]
  })
}

/** Rich text arrives as { doc_text } or { rich_text: { doc_text } }. */
function richText(value: unknown): string | null {
  if (!isRow(value)) {
    return null
  }
  return firstText(value, ['doc_text', 'text']) ?? richText(value.rich_text)
}

export function mapMeegoComments(payload: unknown): MeegoWorkItemComment[] {
  const list = Array.isArray(payload)
    ? payload
    : isRow(payload)
      ? (Object.values(payload).find(Array.isArray) ?? [])
      : []
  return list.filter(isRow).flatMap((row) => {
    const id = firstText(row, ['comment_id', 'id'])
    const content =
      firstText(row, ['content', 'text', 'doc_text']) ?? richText(row.content ?? row.rich_text)
    if (!id || !content) {
      return []
    }
    const operator = nested(row, 'operator') ?? nested(row, 'creator')
    return [
      {
        id,
        author:
          firstText(row, ['operator_name', 'creator_name', 'author', 'user_name']) ??
          (operator ? firstText(operator, ['name', 'name_cn', 'name_en', 'user_key']) : null),
        content,
        createdAt: timestamp(row.created_at ?? row.create_time ?? row.created_time)
      }
    ]
  })
}

export function mapMeegoDescription(row: Row): string | null {
  const value = row.description ?? row.desc
  if (isRow(value)) {
    return firstText(value, ['doc_text', 'text', 'markdown', 'doc_html'])
  }
  return text(value)
}

/** Role members from get_workitem_brief, de-duplicated across roles. */
function roleMemberNames(row: Row): string[] | null {
  if (!Array.isArray(row.role_members)) {
    return null
  }
  const names = row.role_members.flatMap((role) =>
    isRow(role) && Array.isArray(role.members)
      ? role.members.flatMap((member) => {
          const name = isRow(member) ? firstText(member, ['name', 'email', 'key']) : null
          return name ? [name] : []
        })
      : []
  )
  return [...new Set(names)]
}

export function mapMeegoOwners(row: Row): string[] {
  const members = roleMemberNames(row)
  if (members) {
    return members
  }
  const value = row.owners ?? row.owner ?? row.current_status_operator ?? row.role_owners
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value]
  return values
    .map((entry) =>
      isRow(entry) ? firstText(entry, ['name', 'name_cn', 'name_en', 'user_key']) : text(entry)
    )
    .filter((entry): entry is string => !!entry)
}
