import { createRouter, createWebHistory } from 'vue-router'
import Inicio from './vistas/Inicio.vue'
import Sesion from './vistas/Sesion.vue'
import Pausa from './vistas/Pausa.vue'
import Historial from './vistas/Historial.vue'
import Guia from './vistas/Guia.vue'
import Ajustes from './vistas/Ajustes.vue'
import Conectar from './vistas/Conectar.vue'
import Acerca from './vistas/Acerca.vue'
import SesionDetalle from './vistas/SesionDetalle.vue'

// Rutas limpias (/calma, /historial). En Pages, el build genera 404.html con
// la misma app para que recargar o entrar por un enlace directo no rompa.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'inicio', component: Inicio, meta: { titulo: 'app.inicio' } },
    { path: '/calma/:adiccion?', name: 'sesion', component: Sesion, meta: { titulo: 'sesion.titulo' } },
    { path: '/sesion/:id', name: 'sesionDetalle', component: SesionDetalle, meta: { titulo: 'detalle.titulo' } },
    { path: '/pausa', name: 'pausa', component: Pausa, meta: { titulo: 'pausa.titulo' } },
    { path: '/historial', name: 'historial', component: Historial, meta: { titulo: 'historial.titulo' } },
    { path: '/guia', name: 'guia', component: Guia, meta: { titulo: 'guia.titulo' } },
    { path: '/ajustes', name: 'ajustes', component: Ajustes, meta: { titulo: 'ajustes.titulo' } },
    { path: '/conectar', name: 'conectar', component: Conectar, meta: { titulo: 'conectar.titulo' } },
    { path: '/acerca', name: 'acerca', component: Acerca, meta: { titulo: 'acerca.titulo' } },
    { path: '/:resto(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

export default router
