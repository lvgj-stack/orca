import { create } from 'zustand'
import type { MeegoTodoAction, MeegoWorkItem } from '../../../../../shared/meego/meego-types'

// Shared by the header (views, refresh) and the list body, which render in separate subtrees.
type MeegoTaskViewState = {
  action: MeegoTodoAction
  refreshNonce: number
  loading: boolean
  selected: MeegoWorkItem | null
  setAction: (action: MeegoTodoAction) => void
  refresh: () => void
  setLoading: (loading: boolean) => void
  select: (item: MeegoWorkItem | null) => void
}

export const useMeegoTaskViewStore = create<MeegoTaskViewState>((set) => ({
  action: 'todo',
  refreshNonce: 0,
  loading: false,
  selected: null,
  setAction: (action) => set({ action, selected: null }),
  refresh: () => set((state) => ({ refreshNonce: state.refreshNonce + 1 })),
  setLoading: (loading) => set({ loading }),
  select: (selected) => set({ selected })
}))
