<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { estado, actualizarSesion } from '../sesiones.js'
import { ia, cargarAjustesIA, analizarSesion, iaLista, codigoIA, contextoPrevio, segundosEspera } from '../ia.js'

const props = defineProps({
  sesion: { type: Object, required: true },
})

const { t, locale } = useI18n()
const analizando = ref(false)
const esperando = ref(false)
const segundosEsperaActual = ref(0)
const error = ref('')
const detalleError = ref('')
const guardadoPendiente = ref(false)
const disponible = computed(() => iaLista(ia))
const MAX_REINTENTOS_ESPERA = 3
let timerEspera = null
let intentosEspera = 0

const mensajeError = computed(() => {
  if (!error.value) return ''
  if (error.value === 'limite') {
    const s = segundosEspera()
    if (s > 0) return t('ia.error.limiteGratis', { n: s })
  }
  return t('ia.error.' + error.value)
})

onMounted(() => {
  cargarAjustesIA()
})

onBeforeUnmount(() => {
  detenerEspera()
})

function textoContexto(n) {
  return n === 1 ? t('ia.contextoUno') : t('ia.contextoVarios', { n })
}

function limpiarTimer() {
  if (timerEspera) {
    clearInterval(timerEspera)
    timerEspera = null
  }
}

function detenerEspera() {
  limpiarTimer()
  esperando.value = false
  segundosEsperaActual.value = 0
}

// Muestra la cuenta atrás de Pollinations y vuelve a analizar sola al llegar a 0.
function iniciarEspera() {
  const inicial = segundosEspera()
  if (inicial <= 0) return false
  error.value = ''
  detalleError.value = ''
  esperando.value = true
  segundosEsperaActual.value = inicial
  limpiarTimer()
  timerEspera = setInterval(() => {
    const s = segundosEspera()
    if (s <= 0) {
      limpiarTimer()
      esperando.value = false
      segundosEsperaActual.value = 0
      ejecutarAnalisis()
    } else {
      segundosEsperaActual.value = s
    }
  }, 500)
  return true
}

function analizar() {
  if (analizando.value || esperando.value) return
  intentosEspera = 0
  ejecutarAnalisis()
}

async function ejecutarAnalisis() {
  if (analizando.value || esperando.value) return
  error.value = ''
  detalleError.value = ''
  guardadoPendiente.value = false
  await cargarAjustesIA()
  if (!iaLista(ia)) {
    error.value = 'config'
    return
  }
  analizando.value = true
  try {
    const contexto = ia.contexto ? contextoPrevio(estado.sesiones) : []
    const res = await analizarSesion(props.sesion, ia, locale.value, contexto)
    const actualizada = {
      ...props.sesion,
      consejoIA: {
        texto: res.texto,
        modelo: res.modelo || '',
        proveedor: res.proveedor,
        fecha: new Date().toISOString(),
        contextoUsado: res.contextoUsado || 0,
      },
    }
    const guardado = await actualizarSesion(actualizada)
    guardadoPendiente.value = guardado.destino === 'pendiente'
    intentosEspera = 0
  } catch (e) {
    const codigo = codigoIA(e)
    if (
      codigo === 'limite' &&
      ia.proveedor === 'gratis' &&
      segundosEspera() > 0 &&
      intentosEspera < MAX_REINTENTOS_ESPERA
    ) {
      intentosEspera += 1
      iniciarEspera()
      return
    }
    error.value = codigo
    detalleError.value = String(e?.detalle || '').trim()
    intentosEspera = 0
  } finally {
    analizando.value = false
  }
}
</script>

<template>
  <div class="border-t border-borde/70 pt-4">
    <div v-if="sesion.consejoIA && sesion.consejoIA.texto" class="rounded-xl border border-borde bg-superficie-2 p-4">
      <h3 class="flex items-center gap-2 text-sm font-semibold">
        <i class="fa-solid fa-wand-magic-sparkles text-acento" aria-hidden="true"></i>
        {{ $t('ia.tituloConsejo') }}
      </h3>
      <p class="mt-2 whitespace-pre-line text-sm leading-relaxed">{{ sesion.consejoIA.texto }}</p>
      <p v-if="sesion.consejoIA.contextoUsado > 0" class="mt-2 text-xs text-tenue">
        {{ textoContexto(sesion.consejoIA.contextoUsado) }}
      </p>
      <p class="mt-2 text-xs text-tenue">{{ $t('ia.avisoConsejo') }}</p>
    </div>

    <div v-if="disponible" class="mt-3">
      <button
        type="button"
        class="boton-suave px-3 py-1.5 text-xs"
        :disabled="analizando || esperando"
        @click="analizar"
      >
        <i
          class="fa-solid"
          :class="analizando ? 'fa-circle-notch fa-spin' : esperando ? 'fa-hourglass-half' : 'fa-wand-magic-sparkles'"
          aria-hidden="true"
        ></i>
        {{
          analizando
            ? $t('ia.analizando')
            : esperando
              ? $t('ia.esperandoBoton', { n: segundosEsperaActual })
              : sesion.consejoIA
                ? $t('ia.analizarOtraVez')
                : $t('ia.analizar')
        }}
      </button>
      <p class="mt-2 text-xs leading-relaxed text-tenue">{{ $t('ia.avisoGuardado') }}</p>
    </div>
    <p v-else class="mt-3 text-sm">
      <RouterLink to="/ajustes" class="enlace">{{ $t('ia.configurar') }}</RouterLink>
    </p>

    <div
      v-if="esperando"
      class="mt-3 flex items-start gap-2 rounded-xl border border-borde bg-superficie-2 p-3 text-sm"
      role="status"
      aria-live="polite"
    >
      <i class="fa-solid fa-hourglass-half mt-0.5 text-acento" aria-hidden="true"></i>
      <span>{{ $t('ia.esperando', { n: segundosEsperaActual }) }}</span>
    </div>

    <p v-if="guardadoPendiente" class="mt-2 text-sm text-tenue" role="status">{{ $t('ia.guardadoPendiente') }}</p>
    <p v-if="error" class="mt-2 text-sm text-peligro" role="alert">{{ mensajeError }}</p>
    <p v-if="error && detalleError" class="mt-1 break-words text-xs text-tenue">{{ $t('ia.detalle') }}: {{ detalleError }}</p>
  </div>
</template>
