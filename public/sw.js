// Service worker de RAIN: app shell offline y carga rápida.
// No toca otras origins (remoteStorage) ni peticiones que no sean GET.
const VERSION = 'rain-v3'
const BASE = new URL('./', self.registration.scope).pathname // '/rain/' o '/'
const SHELL = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest',
  BASE + 'favicon.ico',
  BASE + 'favicon.svg',
  BASE + 'icono-192.png',
  BASE + 'icono-512.png',
  BASE + 'icono-512-maskable.png',
  BASE + 'apple-touch-icon.png',
]

function absoluta(ruta) {
  try {
    return new URL(ruta, self.location.origin).href
  } catch (e) {
    return ruta
  }
}

async function precache() {
  const cache = await caches.open(VERSION)
  await Promise.allSettled(SHELL.map((u) => cache.add(absoluta(u))))

  // Iconos y atajos declarados en el manifiesto (incluidos los maskable).
  try {
    const mRes = await fetch(BASE + 'manifest.webmanifest', { cache: 'no-store' })
    if (mRes.ok) {
      const manUrl = absoluta(BASE + 'manifest.webmanifest')
      await cache.put(manUrl, mRes.clone())
      const man = await mRes.json()
      const iconos = new Set()
      for (const i of man.icons || []) if (i && i.src) iconos.add(new URL(i.src, manUrl).href)
      for (const s of man.shortcuts || []) for (const i of s.icons || []) if (i && i.src) iconos.add(new URL(i.src, manUrl).href)
      await Promise.allSettled([...iconos].map((u) => cache.add(u)))
    }
  } catch (e) { /* sin red: se queda lo que haya */ }

  // Los assets de Vite llevan hash: se sacan del index y se guardan para offline.
  try {
    const res = await fetch(BASE + 'index.html', { cache: 'no-store' })
    if (!res.ok) return
    await cache.put(absoluta(BASE + 'index.html'), res.clone())
    const html = await res.text()
    const urls = new Set()
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const v = m[1]
      if (v.startsWith(BASE + 'assets/')) urls.add(absoluta(v))
    }
    await Promise.allSettled([...urls].map((u) => cache.add(u)))
    // Las fuentes viven dentro del CSS compilado: se leen y se precachean.
    for (const u of [...urls]) {
      if (!u.endsWith('.css')) continue
      try {
        const cssRes = (await cache.match(u)) || (await fetch(u))
        if (!cssRes || !cssRes.ok) continue
        const css = await cssRes.text()
        const fuentes = new Set()
        for (const m of css.matchAll(/url\(\s*["']?([^"')]+\.(?:woff2?|png|svg))["']?\s*\)/g)) {
          try {
            const abs = new URL(m[1], u).href
            if (abs.startsWith(self.location.origin + BASE)) fuentes.add(abs)
          } catch (e) { /* url rara */ }
        }
        await Promise.allSettled([...fuentes].map((x) => cache.add(x)))
      } catch (e) { /* sin red: se queda lo que haya */ }
    }
  } catch (e) { /* sin red: se queda lo que haya */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rain-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(BASE)) return
  if (url.pathname === BASE + 'sw.js') return

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' })
        if (res && res.ok) {
          const cache = await caches.open(VERSION)
          await cache.put(absoluta(BASE + 'index.html'), res.clone())
          return res
        }
        return res
      } catch (e) {
        const cache = await caches.open(VERSION)
        const cached = (await cache.match(absoluta(BASE + 'index.html'))) || (await cache.match(absoluta(BASE)))
        if (cached) return cached
        return Response.error()
      }
    })())
    return
  }

  event.respondWith((async () => {
    const cache = await caches.open(VERSION)
    const cached = await cache.match(req)
    if (cached) return cached
    try {
      const res = await fetch(req)
      if (res && (res.ok || res.type === 'opaque')) await cache.put(req, res.clone())
      return res
    } catch (e) {
      return cached || Response.error()
    }
  })())
})
