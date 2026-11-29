import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowUpRight, ChevronDown, ChevronRight, Sparkles } from 'lucide-react'
import type { ReachIdeaV1 } from '@tela/core'
import { callReachIdeas } from '../../data/callables.ts'
import { useSession } from '../../data/session.ts'
import { ideaDetail, ideaLine, ideasDay } from './ideas.ts'

/**
 * Under "TELA · MY MAP": up to three interesting people you could reach, picked fresh each day
 * (public figures and people with real pull). A click opens Reach with that route lit.
 */
export function ReachIdeas() {
  const uid = useSession((s) => s.user?.uid)
  const world = useSession((s) => s.world)
  const day = ideasDay()
  const key = uid ? `tela.ideas.${world}.${uid}.${day}` : ''
  const navigate = useNavigate()
  // Folds away to one line (remembered on this device) when it covers too much sky.
  const [open, setOpen] = useState(() => {
    const saved = window.localStorage.getItem('tela.ideas.open')
    return saved ? saved === '1' : window.innerWidth >= 1280
  })
  const toggle = () => {
    window.localStorage.setItem('tela.ideas.open', open ? '0' : '1')
    setOpen(!open)
  }
  // Today's picks are kept on this device, so the map doesn't ask again until tomorrow.
  const cached = useMemo(() => {
    if (!key) return null
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as ReachIdeaV1[]) : null
    } catch {
      return null
    }
  }, [key])
  const [fetched, setFetched] = useState<{ key: string; ideas: ReachIdeaV1[] }>({ key: '', ideas: [] })
  useEffect(() => {
    if (!key || cached) return
    let live = true
    callReachIdeas({ day })
      .then((r) => {
        if (r.ideas.length) window.localStorage.setItem(key, JSON.stringify(r.ideas))
        if (live) setFetched({ key, ideas: r.ideas })
      })
      .catch((e) => console.warn('[reach ideas]', e))
    return () => {
      live = false
    }
  }, [key, day, cached])

  const ideas = cached ?? (fetched.key === key ? fetched.ideas : [])
  if (!ideas.length) return null
  return (
    <div className="pointer-events-auto mt-3 w-[256px] space-y-1 tracking-normal normal-case">
      <button
        className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-gold uppercase hover:text-ink"
        onClick={toggle}
        aria-expanded={open}
      >
        <Sparkles size={11} /> Reach ideas · today {!open && `· ${ideas.length}`}
        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
      </button>
      {open && ideas.map((i) => (
        <button
          key={i.target}
          className="group flex w-full items-start gap-2 rounded-lg border border-line bg-panel/80 px-2.5 py-1 text-left backdrop-blur-sm transition hover:border-gold/50 hover:shadow-[0_0_18px_rgba(255,190,90,.12)]"
          onClick={() => void navigate(`/reach?to=${encodeURIComponent(i.target)}`)}
          title="Open in Reach"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] leading-snug font-semibold text-ink">{ideaLine(i)}</span>
            <span className="mt-0.5 block font-mono text-[10px] text-ink-3">{ideaDetail(i)}</span>
          </span>
          <ArrowUpRight size={13} className="mt-0.5 flex-none text-ink-3 group-hover:text-gold" />
        </button>
      ))}
    </div>
  )
}
