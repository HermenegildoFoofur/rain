<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { PASOS, areaPorId } from '../adicciones.js'
import { estado, cargar } from '../sesiones.js'
import { formatearFecha } from '../fechas.js'
import AnalisisIA from '../componentes/AnalisisIA.vue'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const cargando = ref(true)
const estadoCompartir = ref('')

const id = computed(() => String(route.params.id || ''))
const sesion = computed(() => estado.sesiones.find((s) => s.id === id.value) || null)
const enlace = computed(() => {
  if (!sesion.value) return ''
  try {
    return new URL(
      router.resolve({ name: 'sesionDetalle', params: { id: sesion.value.id } }).href,
      window.location.origin,
    ).href
  } catch (e) {
    return ''
  }
})

const pasosConTexto = computed(() =>
  sesion.value ? PASOS.filter((p) => sesion.value.pasos && String(sesion.value.pasos[p.id] || '').trim()) : [],
)

function fecha(iso) {
  return formatearFecha(iso, locale.value)
}

function nombreArea(idArea) {
  return areaPorId(idArea) ? t('area.' + idArea + '.nombre') : idArea
}

function duracion(seg) {
  const s = Number(seg) || 0
  if (s < 60) return t('historial.segundos', { n: s })
  return t('historial.minutos', { n: Math.round(s / 60) })
}

async function preparar() {
  cargando.value = true
  estadoCompartir.value = ''
  if (!sesion.value) await cargar({ inicial: true })
  cargando.value = false
}

async function compartir() {
  const url = enlace.value
  if (!url) return
  estadoCompartir.value = ''
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `RAIN · ${nombreArea(sesion.value.adiccion)}`, url })
      estadoCompartir.value = 'listo'
      return
    } catch (e) {
      if (e && e.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    estadoCompartir.value = 'copiado'
  } catch (e) {
    estadoCompartir.value = copiarLegacy(url) ? 'copiado' : 'error'
  }
}

function copiarLegacy(texto) {
  try {
    const ta = document.createElement('textarea')
    ta.value = texto
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, texto.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch (e) {
    return false
  }
}

onMounted(preparar)
watch(id, preparar)
</script>

<template>
  <div class="pila-ancha">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <RouterLink to="/" class="enlace inline-flex items-center gap-1.5 text-sm">
        <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true"></i>
        {{ $t('detalle.volver') }}
      </RouterLink>
      <RouterLink to="/historial" class="enlace text-sm">{{ $t('detalle.irHistorial') }}</RouterLink>
    </div>

    <section v-if="cargando && !sesion" class="caja" aria-busy="true">
      <span class="sr-only">{{ $t('detalle.cargando') }}</span>
      <span class="esqueleto block h-8 w-1/2"></span>
      <span class="esqueleto mt-4 block h-24 w-full"></span>
      <span class="esqueleto mt-3 block h-40 w-full"></span>
    </section>

    <section v-else-if="!sesion" class="caja text-center">
      <h1 class="text-2xl font-bold">{{ $t('detalle.titulo') }}</h1>
      <p class="mt-2 text-sm text-tenue">{{ $t('detalle.noEncontrada') }}</p>
      <div class="pila mx-auto mt-5 max-w-xs">
        <RouterLink to="/" class="boton-principal w-full py-2.5">{{ $t('sesion.volverInicio') }}</RouterLink>
        <RouterLink to="/historial" class="boton-suave w-full py-2.5">{{ $t('detalle.irHistorial') }}</RouterLink>
      </div>
    </section>

    <template v-else>
      <section class="caja">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="icono-area inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-lg">
              <i :class="areaPorId(sesion.adiccion)?.icono || 'fa-solid fa-circle'" aria-hidden="true"></i>
            </span>
            <div>
              <p class="text-xs text-tenue">{{ fecha(sesion.inicio) }}</p>
              <h1 class="text-2xl font-bold">{{ nombreArea(sesion.adiccion) }}</h1>
            </div>
          </div>
          <button type="button" class="boton-suave px-3 py-2 text-sm" @click="compartir">
            <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
            {{ $t('detalle.compartir') }}
          </button>
        </div>

        <p v-if="estadoCompartir === 'copiado'" class="mt-2 text-sm text-exito" role="status">{{ $t('detalle.enlaceCopiado') }}</p>
        <p v-else-if="estadoCompartir === 'listo'" class="mt-2 text-sm text-exito" role="status">{{ $t('detalle.enlaceListo') }}</p>
        <p v-else-if="estadoCompartir === 'error'" class="mt-2 text-sm text-peligro" role="alert">{{ $t('detalle.errorCompartir') }}</p>
        <input
          :value="enlace"
          type="text"
          readonly
          class="campo mt-2 text-xs"
          :aria-label="$t('detalle.enlace')"
          @focus="$event.target.select()"
        />
        <p class="mt-1 text-xs leading-relaxed text-tenue">{{ $t('detalle.enlaceAyuda') }}</p>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <span class="pastilla">
            {{ $t('historial.antes') }} <span class="font-mono font-semibold text-texto">{{ sesion.intensidadAntes }}</span>
          </span>
          <i class="fa-solid fa-arrow-right text-xs text-tenue" aria-hidden="true"></i>
          <span class="pastilla" :class="sesion.intensidadDespues < sesion.intensidadAntes ? 'pastilla-bien' : ''">
            {{ $t('historial.despues') }} <span class="font-mono font-semibold text-texto">{{ sesion.intensidadDespues }}</span>
          </span>
          <span v-if="estado.pendientes.includes(sesion.id)" class="pastilla">
            <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
            {{ $t('historial.pendiente') }}
          </span>
        </div>
        <p v-if="sesion.duracionSeg > 0" class="mt-2 text-sm text-tenue">
          {{ $t('historial.duracion') }}: {{ duracion(sesion.duracionSeg) }}
        </p>
      </section>

      <section class="caja">
        <h2 class="text-lg font-bold">{{ $t('detalle.anotaciones') }}</h2>
        <template v-if="pasosConTexto.length">
          <div class="pila-ancha mt-3">
            <div v-for="p in pasosConTexto" :key="p.id">
              <h3 class="text-sm font-semibold">{{ p.id.toUpperCase() }} · {{ $t('paso.' + p.id + '.nombre') }}</h3>
              <p class="mt-1 whitespace-pre-line text-sm leading-relaxed">{{ sesion.pasos[p.id] }}</p>
            </div>
            <div v-if="sesion.plan">
              <h3 class="text-sm font-semibold">{{ $t('historial.plan') }}</h3>
              <p class="mt-1 whitespace-pre-line text-sm leading-relaxed">{{ sesion.plan }}</p>
            </div>
          </div>
        </template>
        <p v-else class="mt-2 text-sm text-tenue">{{ $t('historial.sinTexto') }}</p>

        <AnalisisIA :sesion="sesion" class="mt-4" />
      </section>
    </template>
  </div>
</template>
