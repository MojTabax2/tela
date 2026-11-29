import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import type { ProfileDoc } from '@tela/core'
import { pullNews, PULL_EVERY_MS } from '../features/news/pull.ts'
import { watchNews, type StoredNews } from './repos/news.ts'
import { watchRequests, type StoredRequest } from './repos/requests.ts'
import { watchNodes, type StoredNode } from './repos/nodes.ts'
import { watchProfile } from './repos/profile.ts'
import { useDb, useSession } from './session.ts'

/** The signed-in user's own data in the current world: profile, map nodes and news. */
interface MyData {
  profileStatus: 'loading' | 'ready' | 'error'
  profile: ProfileDoc | null
  nodesReady: boolean
  nodes: StoredNode[]
  news: StoredNews[]
  /** Pending connection requests to you (the Inbox). */
  requests: StoredRequest[]
  /** Requests you declined (you can still reach back) and requests you sent that are waiting. */
  declined: StoredRequest[]
  sent: StoredRequest[]
  /** News Pull in progress: a short status line, or null. */
  pulling: string | null
  error: string | null
}

export const useMyData = create<MyData>(() => ({
  profileStatus: 'loading',
  profile: null,
  nodesReady: false,
  nodes: [],
  news: [],
  requests: [],
  declined: [],
  sent: [],
  pulling: null,
  error: null,
}))

/** Mount once (in the profile gate). Re-subscribes when the user or world changes. */
export function useMyDataSubscription(): void {
  const user = useSession((s) => s.user)
  const db = useDb()
  useEffect(() => {
    if (!user) return
    useMyData.setState({ profileStatus: 'loading', profile: null, nodesReady: false, nodes: [], news: [], requests: [], declined: [], sent: [], error: null })
    const fail = (error: Error) => {
      console.error('[data]', error)
      useMyData.setState({ profileStatus: 'error', error: error.message })
    }
    const offProfile = watchProfile(db, user.uid, (profile) => useMyData.setState({ profileStatus: 'ready', profile }), fail)
    const offNodes = watchNodes(db, user.uid, (nodes) => useMyData.setState({ nodesReady: true, nodes }), fail)
    const offNews = watchNews(db, user.uid, (news) => useMyData.setState({ news }), (e) => console.error('[news]', e))
    const logErr = (e: Error) => console.error('[requests]', e)
    const offReq = watchRequests(db, user.uid, 'to', 'pending', (requests) => useMyData.setState({ requests }), logErr)
    const offDeclined = watchRequests(db, user.uid, 'to', 'declined', (declined) => useMyData.setState({ declined }), logErr)
    const offSent = watchRequests(db, user.uid, 'from', 'pending', (sent) => useMyData.setState({ sent }), logErr)
    return () => {
      offReq()
      offDeclined()
      offSent()
      offProfile()
      offNodes()
      offNews()
    }
  }, [db, user])
}

/** Runs News Pull now (the "Pull now" button) or when it's due on open. */
export async function runNewsPull(
  db: Parameters<typeof pullNews>[0]['db'],
  uid: string,
  world: Parameters<typeof pullNews>[0]['world'],
  web = true,
): Promise<{ added: number; major: number }> {
  const { nodes, news, pulling } = useMyData.getState()
  if (pulling) return { added: 0, major: 0 }
  useMyData.setState({ pulling: 'Starting…' })
  try {
    return await pullNews({ db, uid, world, nodes, web, existingIds: new Set(news.map((n) => n.id)), onProgress: (msg) => useMyData.setState({ pulling: msg }) })
  } finally {
    useMyData.setState({ pulling: null })
  }
}

/**
 * On open: the full pull (with web news) when the last one is older than 20 hours; otherwise a
 * light one, so your connections' posts and milestones show up the same day.
 */
export function useNewsPullOnOpen(): void {
  const user = useSession((s) => s.user)
  const world = useSession((s) => s.world)
  const db = useDb()
  const nodesReady = useMyData((s) => s.nodesReady)
  const nodeCount = useMyData((s) => s.nodes.length)
  const last = useMyData((s) => s.profile?.lastNewsPullAt)
  const done = useRef(false)
  useEffect(() => {
    if (!user || !nodesReady || nodeCount === 0 || done.current) return
    done.current = true
    const due = !last || Date.now() - Date.parse(last) >= PULL_EVERY_MS
    void runNewsPull(db, user.uid, world, due).catch((e) => console.error('[news] pull failed', e))
  }, [user, world, db, nodesReady, nodeCount, last])
}
