<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { estado, actualizarSesion } from '../sesiones.js'
import { ia, cargarAjustesIA, analizarSesion, iaLista, codigoIA, contextoPrevio, segundosEspera } from '../ia.js'

const props = defineProps({
  sesion: { type: Object, required: true },
})

const { t, locale } = useI18n()
const analizando = ref(false)
const error = ref('')
const detalleError = ref('')
const guardadoPendiente = ref(false)
const disponible = computed(() => iaLista(ia))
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

function textoContexto(n) {
  return n === 1 ? t('ia.contextoUno') : t('ia.contextoVarios', { n })
}

async function analizar() {
  if (analizando.value) return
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
  } catch (e) {
    error.value = codigoIA(e)
    detalleError.value = String(e?.detalle || '').trim()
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
      <button type="button" class="boton-suave px-3 py-1.5 text-xs" :disabled="analizando" @click="analizar">
        <i
          class="fa-solid"
          :class="analizando ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'"
          aria-hidden="true"
        ></i>
        {{
          analizando
            ? $t('ia.analizando')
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
    <p v-if="guardadoPendiente" class="mt-2 text-sm text-tenue" role="status">{{ $t('ia.guardadoPendiente') }}</p>
    <p v-if="error" class="mt-2 text-sm text-peligro" role="alert">{{ mensajeError }}</p>
    <p v-if="error && detalleError" class="mt-1 break-words text-xs text-tenue">{{ $t('ia.detalle') }}: {{ detalleError }}</p>
  </div>
</template>
