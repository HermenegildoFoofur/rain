<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ADICCIONES, areaPorId } from '../adicciones.js'
import { estado, borrarSesion, sincronizar, cargar } from '../sesiones.js'
import { formatearFecha } from '../fechas.js'

const { t, locale } = useI18n()
const filtro = ref('todas')
const confirmando = ref('')
const aviso = ref('')
let timerConfirmar = null
let timerAviso = null

const filtradas = computed(() => {
  if (filtro.value === 'todas') return estado.sesiones
  return estado.sesiones.filter((s) => s.adiccion === filtro.value)
})

function fecha(iso) {
  return formatearFecha(iso, locale.value)
}

function nombreArea(id) {
  return areaPorId(id) ? t('area.' + id + '.nombre') : id
}

function iconoArea(id) {
  return areaPorId(id)?.icono || 'fa-solid fa-circle'
}

function textoCuenta(n) {
  return n === 1 ? t('historial.una') : t('historial.varias', { n })
}

async function borrar(s) {
  if (confirmando.value !== s.id) {
    confirmando.value = s.id
    clearTimeout(timerConfirmar)
    timerConfirmar = setTimeout(() => {
      confirmando.value = ''
    }, 8000)
    return
  }
  clearTimeout(timerConfirmar)
  confirmando.value = ''
  aviso.value = ''
  const res = await borrarSesion(s.id)
  aviso.value = res.pendiente ? 'historial.errorBorrar' : 'historial.borrado'
  clearTimeout(timerAviso)
  timerAviso = setTimeout(() => {
    aviso.value = ''
  }, 5000)
}

async function reintentar() {
  if (estado.conectado) await sincronizar()
  else await cargar({ inicial: true })
}

onBeforeUnmount(() => {
  clearTimeout(timerConfirmar)
  clearTimeout(timerAviso)
})
</script>

<template>
  <div class="pila-ancha">
    <div>
      <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('historial.titulo') }}</h1>
      <p class="mt-1 text-sm text-tenue">{{ textoCuenta(filtradas.length) }}</p>
    </div>

    <div class="flex flex-wrap gap-2" role="group" :aria-label="$t('historial.filtro')">
      <button
        type="button"
        class="boton px-3 py-1.5 text-xs"
        :class="filtro === 'todas' ? 'boton-activo border' : 'boton-suave'"
        :aria-pressed="filtro === 'todas'"
        @click="filtro = 'todas'"
      >
        {{ $t('historial.todas') }}
      </button>
      <button
        v-for="a in ADICCIONES"
        :key="a.id"
        type="button"
        class="boton px-3 py-1.5 text-xs"
        :class="filtro === a.id ? 'boton-activo border' : 'boton-suave'"
        :aria-pressed="filtro === a.id"
        @click="filtro = a.id"
      >
        {{ $t('area.' + a.id + '.nombre') }}
      </button>
    </div>

    <div v-if="estado.codigoError" class="flex flex-wrap items-center gap-3 rounded-xl border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
      <span class="min-w-0 flex-1">{{ $t('error.' + estado.codigoError) }}</span>
      <button type="button" class="boton-suave px-3 py-1 text-xs" @click="reintentar">{{ $t('common.reintentar') }}</button>
    </div>

    <p v-if="aviso" class="text-sm" :class="aviso === 'historial.borrado' ? 'text-exito' : 'text-peligro'" role="status">
      {{ $t(aviso) }}
    </p>

    <div v-if="estado.cargando" class="pila-ancha" aria-busy="true">
      <span class="sr-only">{{ $t('historial.cargando') }}</span>
      <span class="esqueleto h-28 w-full"></span>
      <span class="esqueleto h-28 w-full"></span>
      <span class="esqueleto h-28 w-full"></span>
    </div>

    <div v-else-if="filtradas.length === 0" class="caja text-center">
      <p class="text-sm text-tenue">{{ $t('historial.vacio') }}</p>
      <RouterLink to="/calma" class="boton-principal mt-4 px-5 py-2.5">{{ $t('historial.empezar') }}</RouterLink>
    </div>

    <ul v-else class="pila-ancha">
      <li v-for="s in filtradas" :key="s.id" class="rounded-caja border border-borde bg-superficie p-4 shadow-sm sm:p-5">
        <RouterLink
          :to="'/sesion/' + s.id"
          class="group block rounded-lg"
          :aria-label="$t('historial.abrirSesion', { area: nombreArea(s.adiccion), fecha: fecha(s.inicio) })"
        >
          <div class="flex items-start gap-3">
            <span class="icono-area inline-flex size-10 shrink-0 items-center justify-center rounded-xl">
              <i :class="iconoArea(s.adiccion)" aria-hidden="true"></i>
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-base font-semibold group-hover:text-acento">{{ nombreArea(s.adiccion) }}</h2>
              <p class="text-sm text-tenue">{{ fecha(s.inicio) }}</p>
            </div>
            <i class="fa-solid fa-chevron-right mt-1 text-xs text-tenue transition group-hover:text-acento" aria-hidden="true"></i>
          </div>

          <div class="mt-3 flex flex-wrap items-center gap-2">
            <span class="pastilla">
              {{ $t('historial.antes') }} <span class="font-mono font-semibold text-texto">{{ s.intensidadAntes }}</span>
            </span>
            <i class="fa-solid fa-arrow-right text-xs text-tenue" aria-hidden="true"></i>
            <span class="pastilla" :class="s.intensidadDespues < s.intensidadAntes ? 'pastilla-bien' : ''">
              {{ $t('historial.despues') }} <span class="font-mono font-semibold text-texto">{{ s.intensidadDespues }}</span>
            </span>
            <span v-if="estado.pendientes.includes(s.id)" class="pastilla">
              <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
              {{ $t('historial.pendiente') }}
            </span>
          </div>
        </RouterLink>

        <div class="mt-3 flex justify-end border-t border-borde/70 pt-3">
          <button
            type="button"
            class="boton-peligro px-3 py-1.5 text-xs"
            :aria-label="confirmando === s.id ? $t('historial.confirmarBorrar') : $t('historial.borrarSesion', { fecha: fecha(s.inicio) })"
            @click="borrar(s)"
          >
            <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
            {{ confirmando === s.id ? $t('historial.confirmarBorrar') : $t('historial.borrar') }}
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>
