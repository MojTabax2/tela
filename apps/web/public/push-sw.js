/* Tela web push: shows FCM notifications and opens Tela when one is clicked. No other caching. */
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = {}
  }
  const n = d.notification || {}
  const url = (d.fcmOptions && d.fcmOptions.link) || (d.data && d.data.url) || '/'
  event.waitUntil(
    self.registration.showNotification(n.title || 'Tela', { body: n.body || '', icon: '/favicon.svg', badge: '/favicon.svg', data: { url } }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.navigate(url).then(() => c.focus())
      return self.clients.openWindow(url)
    }),
  )
})
