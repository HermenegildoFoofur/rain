import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { i18n } from './i18n.js'
import { iniciar } from './sesiones.js'
import { procesarRetorno } from './rs.js'
import './estilos.css'
import '@fortawesome/fontawesome-free/css/all.min.css'

// ?cargando=true (o 1) deja la pantalla de carga quieta para poder verla.
const soloCargando = (() => {
  try {
    const v = new URLSearchParams(location.search).get('cargando')
    return v === 'true' || v === '1'
  } catch (e) {
    return false
  }
})()

if (!soloCargando) {
  // La app se monta siempre antes de canjear el permiso: si el token tarda o
  // falla, nunca queda una pestaña en blanco.
  createApp(App).use(i18n).use(router).mount('#app')
  iniciar()

  procesarRetorno()
    .then((res) => {
      if (res && res.ok) {
        iniciar()
        if (router.currentRoute.value.name === 'conectar') router.replace('/')
      }
    })
    .catch(() => {})
}

// PWA: se registra solo en compilación (en desarrollo molesta el caché).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const yaControlada = Boolean(navigator.serviceWorker.controller)
  let recargando = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!yaControlada || recargando) return
    recargando = true
    window.location.reload()
  })
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      })
      reg.update().catch(() => {})
    } catch (e) { /* sin service worker */ }
  })
}
