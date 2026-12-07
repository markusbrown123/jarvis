import { create } from 'zustand'

/** Which project's screen is open (ProjectView.tsx), if any. */
export const useScreen = create<{ project: string | null; open: (p: string) => void; close: () => void }>((set) => ({
  project: null,
  open: (project) => set({ project }),
  close: () => set({ project: null }),
}))

export const openProjectScreen = (project: string) => useScreen.getState().open(project)
