<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { IDIOMAS, idioma, cambiarIdioma, idiomaElegido } from './i18n.js'
import { auth } from './rs.js'
import paquete from '../package.json'

const version = paquete.version
const base = import.meta.env.BASE_URL
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

// --------------------------------------------------------------- tema
const tema = ref(document.documentElement.getAttribute('data-theme') || 'light')
const sinColor = ref(document.documentElement.getAttribute('data-sin-color') === '1')

function aplicarTema() {
  document.documentElement.setAttribute('data-theme', tema.value)
  try {
    localStorage.setItem('rain:tema', tema.value)
  } catch (e) { /* nada */ }
}

function cambiarTema() {
  tema.value = tema.value === 'dark' ? 'light' : 'dark'
  aplicarTema()
}

function alternarSinColor() {
  sinColor.value = !sinColor.value
  if (sinColor.value) document.documentElement.setAttribute('data-sin-color', '1')
  else document.documentElement.removeAttribute('data-sin-color')
  try {
    localStorage.setItem('rain:sin-color', sinColor.value ? '1' : '0')
  } catch (e) { /* nada */ }
}

// --------------------------------------------------------------- menú
const menuAbierto = ref(false)
const menuBtn = ref(null)

async function abrirMenu() {
  menuAbierto.value = true
  await nextTick()
  document.getElementById('menu-primero')?.focus()
}

function cerrarMenu(devolverFoco = false) {
  if (!menuAbierto.value) return
  menuAbierto.value = false
  if (devolverFoco) menuBtn.value?.focus()
}

function alternarMenu() {
  if (menuAbierto.value) cerrarMenu(true)
  else abrirMenu()
}

function alPulsarTecla(e) {
  if (e.key === 'Escape' && menuAbierto.value) {
    e.preventDefault()
    cerrarMenu(true)
  }
}

router.afterEach(() => {
  menuAbierto.value = false
})

// --------------------------------------------------------------- instalar app
const instalacion = ref(null)
const puedeInstalar = ref(false)

function capturarInstalacion(e) {
  e.preventDefault()
  instalacion.value = e
  puedeInstalar.value = true
}

function alInstalar() {
  instalacion.value = null
  puedeInstalar.value = false
}

async function instalarApp() {
  if (!instalacion.value) return
  try {
    instalacion.value.prompt()
    await instalacion.value.userChoice.catch(() => null)
  } catch (e) { /* nada */ }
  instalacion.value = null
  puedeInstalar.value = false
  cerrarMenu()
}

// --------------------------------------------------------------- idioma
const pasoIdioma = ref(!idiomaElegido() && idioma.value !== 'es' ? 'elegir' : '')
const idiomaTmp = ref(idioma.value)
const dialogoRef = ref(null)

function elegirIdioma(codigo) {
  idiomaTmp.value = codigo
  cambiarIdioma(codigo)
  pasoIdioma.value = 'info'
  nextTick(() => document.getElementById('idioma-continuar')?.focus())
}

function terminarIdioma() {
  pasoIdioma.value = ''
  menuBtn.value?.focus()
}

watch(pasoIdioma, async (v) => {
  if (v === 'elegir') {
    await nextTick()
    document.getElementById('idioma-opcion-0')?.focus()
  }
})

// --------------------------------------------------------------- título
function actualizarTitulo() {
  const clave = route.meta && route.meta.titulo
  const titulo = clave ? t(clave) : ''
  document.title = titulo ? `${titulo} · RAIN` : 'RAIN · calma en medio del impulso'
}
watch(() => route.meta?.titulo, actualizarTitulo)
watch(locale, () => {
  try {
    document.documentElement.lang = locale.value
  } catch (e) { /* nada */ }
  actualizarTitulo()
})

function cerrarAvisoAuth() {
  auth.codigoError = ''
}

onMounted(() => {
  window.addEventListener('beforeinstallprompt', capturarInstalacion)
  window.addEventListener('appinstalled', alInstalar)
  window.addEventListener('keydown', alPulsarTecla)
  document.documentElement.lang = locale.value
  actualizarTitulo()
  if (pasoIdioma.value) nextTick(() => document.getElementById('idioma-opcion-0')?.focus())
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', capturarInstalacion)
  window.removeEventListener('appinstalled', alInstalar)
  window.removeEventListener('keydown', alPulsarTecla)
})
</script>

<template>
  <div class="flex min-h-screen flex-col" style="min-height: 100dvh">
    <a href="#contenido" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-acento focus:px-4 focus:py-2 focus:text-white">
      {{ $t('app.saltar') }}
    </a>

    <header class="sticky top-0 z-30 isolate border-b border-borde/70 bg-fondo/90 backdrop-blur">
      <div class="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4">
        <RouterLink to="/" class="flex items-center gap-2.5 rounded-lg" :aria-label="$t('app.inicio') + ' · RAIN'">
          <img :src="base + 'icono-192.png'" width="32" height="32" class="size-8 rounded-lg shadow-sm" alt="" />
          <span class="font-titulo text-lg font-bold tracking-tight">RAIN</span>
        </RouterLink>
        <button
          ref="menuBtn"
          type="button"
          class="inline-flex size-11 items-center justify-center rounded-lg border border-borde bg-superficie text-texto"
          :aria-label="menuAbierto ? $t('app.cerrarMenu') : $t('app.menu')"
          aria-controls="menu-principal"
          :aria-expanded="menuAbierto"
          @click="alternarMenu"
        >
          <i :class="menuAbierto ? 'fa-solid fa-xmark' : 'fa-solid fa-bars'" aria-hidden="true"></i>
        </button>
      </div>

      <template v-if="menuAbierto">
        <div class="fixed inset-0 z-10" aria-hidden="true" @click="cerrarMenu(true)"></div>
        <nav
          id="menu-principal"
          class="absolute right-4 top-[calc(100%+0.35rem)] z-40 w-64 rounded-caja border border-borde bg-superficie p-2 shadow-xl"
          :aria-label="$t('app.menu')"
        >
          <button
            id="menu-primero"
            type="button"
            class="menu-opcion"
            :aria-pressed="tema === 'dark'"
            @click="cambiarTema"
          >
            <i class="menu-icono fa-solid" :class="tema === 'dark' ? 'fa-sun' : 'fa-moon'" aria-hidden="true"></i>
            <span class="flex-1">{{ tema === 'dark' ? $t('app.temaClaro') : $t('app.temaOscuro') }}</span>
          </button>
          <button type="button" class="menu-opcion" :aria-pressed="sinColor" @click="alternarSinColor">
            <i class="menu-icono fa-solid fa-circle-half-stroke" aria-hidden="true"></i>
            <span class="flex-1">{{ $t('app.sinColor') }}</span>
            <i v-if="sinColor" class="fa-solid fa-check text-xs text-acento" aria-hidden="true"></i>
          </button>

          <div class="my-1 border-t border-borde" role="separator"></div>

          <RouterLink to="/" class="menu-opcion" exact-active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-house" aria-hidden="true"></i>
            <span>{{ $t('app.inicio') }}</span>
          </RouterLink>
          <RouterLink to="/calma" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-feather-pointed" aria-hidden="true"></i>
            <span>{{ $t('app.nuevaSesion') }}</span>
          </RouterLink>
          <RouterLink to="/pausa" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-wind" aria-hidden="true"></i>
            <span>{{ $t('app.pausa') }}</span>
          </RouterLink>
          <RouterLink to="/historial" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
            <span>{{ $t('app.historial') }}</span>
          </RouterLink>
          <RouterLink to="/guia" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-book-open" aria-hidden="true"></i>
            <span>{{ $t('app.guia') }}</span>
          </RouterLink>

          <div class="my-1 border-t border-borde" role="separator"></div>

          <RouterLink to="/ajustes" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-gear" aria-hidden="true"></i>
            <span>{{ $t('app.ajustes') }}</span>
          </RouterLink>
          <button v-if="puedeInstalar" type="button" class="menu-opcion" @click="instalarApp">
            <i class="menu-icono fa-solid fa-download" aria-hidden="true"></i>
            <span>{{ $t('app.instalar') }}</span>
          </button>

          <div class="my-1 border-t border-borde" role="separator"></div>

          <RouterLink to="/acerca" class="menu-opcion" active-class="font-semibold text-acento">
            <i class="menu-icono fa-solid fa-circle-info" aria-hidden="true"></i>
            <span>{{ $t('app.acerca') }}</span>
          </RouterLink>
        </nav>
      </template>
    </header>

    <div v-if="auth.procesando" class="w-full border-b border-borde/60 bg-superficie-2" role="status">
      <p class="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-2 text-sm text-tenue">
        <i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
        {{ $t('app.cargandoConexion') }}
      </p>
    </div>

    <div v-if="auth.codigoError && route.name !== 'conectar'" class="w-full">
      <div class="mx-auto w-full max-w-3xl px-4 pt-4">
        <div class="flex flex-wrap items-center gap-2 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
          <span class="min-w-0 flex-1">{{ $t('error.' + auth.codigoError) }}</span>
          <RouterLink to="/conectar" class="boton-suave px-3 py-1 text-xs">{{ $t('ajustes.rsReconectar') }}</RouterLink>
          <button type="button" class="inline-flex size-8 items-center justify-center rounded-lg text-tenue" :aria-label="$t('common.cerrar')" @click="cerrarAvisoAuth">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>

    <main id="contenido" class="w-full flex-1">
      <div class="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
        <RouterView />
      </div>
    </main>

    <footer class="w-full border-t border-borde/60 py-5 text-center text-xs text-tenue">
      {{ $t('app.pie', { version }) }}
    </footer>

    <div
      v-if="pasoIdioma"
      ref="dialogoRef"
      class="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="idioma-titulo"
    >
      <div class="caja w-full max-w-sm shadow-xl">
        <h2 id="idioma-titulo" class="text-lg font-bold">{{ $t('app.idiomaTitulo') }}</h2>
        <template v-if="pasoIdioma === 'elegir'">
          <div class="mt-3 pila">
            <button
              v-for="(item, i) in IDIOMAS"
              :id="'idioma-opcion-' + i"
              :key="item.codigo"
              type="button"
              class="boton w-full justify-between border"
              :class="idiomaTmp === item.codigo ? 'boton-activo' : 'border-borde bg-superficie-2 hover:border-acento'"
              @click="elegirIdioma(item.codigo)"
            >
              <span>{{ item.nombre }}</span>
              <i v-if="idiomaTmp === item.codigo" class="fa-solid fa-check" aria-hidden="true"></i>
            </button>
          </div>
        </template>
        <template v-else>
          <p class="mt-2 text-sm text-tenue">{{ $t('app.idiomaTexto') }}</p>
          <button id="idioma-continuar" type="button" class="boton-principal mt-4 w-full" @click="terminarIdioma">
            {{ $t('app.continuar') }}
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
