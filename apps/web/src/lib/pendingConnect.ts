/**
 * Someone's Tela code was scanned: /c/<token>. The token waits here (this tab only) through
 * sign-in and onboarding; the shell connects you once your profile is ready.
 */
const KEY = 'tela.connectToken'

const m = /^\/c\/([A-Za-z0-9_-]{16,64})\/?$/.exec(window.location.pathname)
if (m) {
  window.sessionStorage.setItem(KEY, m[1]!)
  window.history.replaceState(null, '', '/')
}

export const takePendingConnect = (): string | null => {
  const t = window.sessionStorage.getItem(KEY)
  if (t) window.sessionStorage.removeItem(KEY)
  return t
}
