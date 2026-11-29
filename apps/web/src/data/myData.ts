import { useEffect } from 'react'
import { create } from 'zustand'
import type { ProfileDoc } from '@tela/core'
import { watchNodes, type StoredNode } from './repos/nodes.ts'
import { watchProfile } from './repos/profile.ts'
import { useDb, useSession } from './session.ts'

/** The signed-in user's own data in the current world: profile + map nodes. */
interface MyData {
  profileStatus: 'loading' | 'ready' | 'error'
  profile: ProfileDoc | null
  nodesReady: boolean
  nodes: StoredNode[]
  error: string | null
}

export const useMyData = create<MyData>(() => ({
  profileStatus: 'loading',
  profile: null,
  nodesReady: false,
  nodes: [],
  error: null,
}))

/** Mount once (in the profile gate). Re-subscribes when the user or world changes. */
export function useMyDataSubscription(): void {
  const user = useSession((s) => s.user)
  const db = useDb()
  useEffect(() => {
    if (!user) return
    useMyData.setState({ profileStatus: 'loading', profile: null, nodesReady: false, nodes: [], error: null })
    const fail = (error: Error) => {
      console.error('[data]', error)
      useMyData.setState({ profileStatus: 'error', error: error.message })
    }
    const offProfile = watchProfile(db, user.uid, (profile) => useMyData.setState({ profileStatus: 'ready', profile }), fail)
    const offNodes = watchNodes(db, user.uid, (nodes) => useMyData.setState({ nodesReady: true, nodes }), fail)
    return () => {
      offProfile()
      offNodes()
    }
  }, [db, user])
}
