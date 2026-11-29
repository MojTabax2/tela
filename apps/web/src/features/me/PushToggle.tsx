import { useState } from 'react'
import { BellRing } from 'lucide-react'
import { arrayUnion, doc, setDoc } from 'firebase/firestore'
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import { app } from '../../firebase/app.ts'
import { FCM_VAPID_KEY } from '../../firebase/config.ts'
import { useDb, useSession } from '../../data/session.ts'

/**
 * Push notifications on this device: birthday reminders, very big news, connection requests
 * and a mutual crush. Off until you turn it on (the browser asks once).
 */
export function PushToggle() {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const [state, setState] = useState<'idle' | 'busy' | 'on' | 'blocked' | 'unsupported'>(() =>
    typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'idle' : typeof Notification === 'undefined' ? 'unsupported' : Notification.permission === 'denied' ? 'blocked' : 'idle',
  )
  if (!FCM_VAPID_KEY || !uid) return null

  const enable = async () => {
    setState('busy')
    try {
      if (!(await isSupported())) return setState('unsupported')
      if ((await Notification.requestPermission()) !== 'granted') return setState('blocked')
      const reg = await navigator.serviceWorker.register('/push-sw.js')
      const token = await getToken(getMessaging(app), { vapidKey: FCM_VAPID_KEY, serviceWorkerRegistration: reg })
      await setDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) }, { merge: true })
      setState('on')
    } catch (e) {
      console.error('[push]', e)
      setState('idle')
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 text-[12.5px]">
      <span className="flex items-center gap-1.5 text-ink-2">
        <BellRing size={13} /> Notifications on this device
      </span>
      {state === 'on' ? (
        <span className="text-device">On</span>
      ) : state === 'blocked' ? (
        <span className="text-ink-3">Blocked in browser settings</span>
      ) : state === 'unsupported' ? (
        <span className="text-ink-3">Not supported here</span>
      ) : (
        <button className="btn btn-sm" disabled={state === 'busy'} onClick={() => void enable()}>
          {state === 'busy' ? '…' : 'Turn on'}
        </button>
      )}
    </div>
  )
}
