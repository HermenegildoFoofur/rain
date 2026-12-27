<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ADICCIONES, PASOS, esAreaValida, areaPorId, clavesPreguntas } from '../adicciones.js'
import { guardarSesion, nuevoId } from '../sesiones.js'
import PausaRespiracion from '../componentes/PausaRespiracion.vue'

const { t } = useI18n()
const route = useRoute()
const CLAVE_BORRADOR = 'rain:borrador'

const form = reactive({
  areaId: '',
  paso: 0,
  antes: 5,
  despues: 5,
  textos: { r: '', a: '', i: '', n: '' },
  plan: '',
  inicioMs: null,
})

const recuperado = ref(false)
const confirmandoDescarte = ref(false)
const guardando = ref(false)
const resultado = ref('')
const errorGuardar = ref('')
let timerDescarte = null

const param = computed(() => (esAreaValida(route.params.adiccion) ? route.params.adiccion : ''))
const areaActual = computed(() => areaPorId(form.areaId))
const pasoActual = computed(() => PASOS[form.paso - 1] || null)
const preguntasActuales = computed(() => {
  if (!form.areaId || !pasoActual.value) return []
  return clavesPreguntas(form.areaId, pasoActual.value.id)
})
const mensajeResultado = computed(() => {
  if (resultado.value === 'remoto') return 'sesion.guardadaRemoto'
  if (resultado.value === 'pendiente') return 'sesion.guardadaPendiente'
  return 'sesion.guardadaLocal'
})

function clampInt(v, porDefecto) {
  const n = Number(v)
  if (!Number.isFinite(n)) return porDefecto
  return Math.min(10, Math.max(0, Math.round(n)))
}

function leerBorrador() {
  try {
    const j = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) || 'null')
    return j && typeof j === 'object' ? j : null
  } catch (e) {
    return null
  }
}

function borrarBorrador() {
  try {
    localStorage.removeItem(CLAVE_BORRADOR)
  } catch (e) { /* nada */ }
}

function escribirBorrador() {
  if (resultado.value || form.paso === 0) return
  try {
    localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(form))
  } catch (e) { /* sin almacenamiento */ }
}

function alTope() {
  try {
    window.scrollTo(0, 0)
  } catch (e) { /* nada */ }
}

function empezar() {
  if (!form.areaId) return
  form.inicioMs = Date.now()
  form.paso = 1
  escribirBorrador()
  alTope()
}

function siguiente() {
  if (form.paso < 4) {
    form.paso += 1
  } else if (form.paso === 4) {
    form.paso = 5
  }
  alTope()
}

function atras() {
  if (form.paso > 1) {
    form.paso -= 1
    alTope()
  }
}

function resetFormulario() {
  form.areaId = ''
  form.paso = 0
  form.antes = 5
  form.despues = 5
  form.textos = { r: '', a: '', i: '', n: '' }
  form.plan = ''
  form.inicioMs = null
  resultado.value = ''
  errorGuardar.value = ''
  recuperado.value = false
  confirmandoDescarte.value = false
}

function descartar() {
  if (!confirmandoDescarte.value) {
    confirmandoDescarte.value = true
    clearTimeout(timerDescarte)
    timerDescarte = setTimeout(() => {
      confirmandoDescarte.value = false
    }, 8000)
    return
  }
  clearTimeout(timerDescarte)
  borrarBorrador()
  resetFormulario()
  alTope()
}

async function guardar() {
  if (guardando.value) return
  guardando.value = true
  errorGuardar.value = ''
  const doc = {
    v: 1,
    id: nuevoId(),
    inicio: form.inicioMs ? new Date(form.inicioMs).toISOString() : new Date().toISOString(),
    adiccion: form.areaId,
    intensidadAntes: Number(form.antes),
    intensidadDespues: Number(form.despues),
    pasos: {
      r: form.textos.r.trim(),
      a: form.textos.a.trim(),
      i: form.textos.i.trim(),
      n: form.textos.n.trim(),
    },
    plan: form.plan.trim(),
    duracionSeg: form.inicioMs ? Math.max(0, Math.round((Date.now() - form.inicioMs) / 1000)) : 0,
    creado: new Date().toISOString(),
  }
  try {
    const res = await guardarSesion(doc)
    resultado.value = res.destino
    recuperado.value = false
    borrarBorrador()
    alTope()
  } catch (e) {
    errorGuardar.value = t('sesion.errorGuardar')
  } finally {
    guardando.value = false
  }
}

function nuevaSesion() {
  resetFormulario()
  borrarBorrador()
  alTope()
}

onMounted(() => {
  const d = leerBorrador()
  const p = param.value
  if (d && Number(d.paso) > 0) {
    const mismaArea = !p || d.areaId === p
    if (mismaArea && esAreaValida(d.areaId)) {
      form.areaId = d.areaId
      form.paso = Math.min(5, Math.max(1, Number(d.paso) || 1))
      form.antes = clampInt(d.antes, 5)
      form.despues = clampInt(d.despues, 5)
      form.textos = {
        r: String(d.textos?.r || ''),
        a: String(d.textos?.a || ''),
        i: String(d.textos?.i || ''),
        n: String(d.textos?.n || ''),
      }
      form.plan = String(d.plan || '')
      form.inicioMs = Number.isFinite(Number(d.inicioMs)) && Number(d.inicioMs) > 0 ? Number(d.inicioMs) : null
      recuperado.value = true
    } else {
      borrarBorrador()
    }
  }
  if (!recuperado.value && p) form.areaId = p
})

watch(
  () => route.params.adiccion,
  (v) => {
    if (resultado.value) return
    const id = esAreaValida(v) ? v : ''
    if (id && form.paso === 0 && id !== form.areaId) form.areaId = id
  },
)

watch(form, () => {
  if (resultado.value) return
  if (form.paso === 0) return
  escribirBorrador()
}, { deep: true })

onBeforeUnmount(() => {
  clearTimeout(timerDescarte)
})
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('sesion.titulo') }}</h1>

    <template v-if="!resultado">
      <div
        v-if="recuperado && form.paso > 0"
        class="flex flex-wrap items-center gap-3 rounded-xl border border-borde bg-superficie-2 px-3 py-2 text-sm"
        role="status"
      >
        <i class="fa-solid fa-bookmark text-tenue" aria-hidden="true"></i>
        <span class="min-w-0 flex-1">{{ $t('sesion.recuperado') }}</span>
        <button type="button" class="boton-suave px-3 py-1 text-xs" @click="descartar">
          {{ confirmandoDescarte ? $t('sesion.confirmarDescartar') : $t('sesion.descartar') }}
        </button>
      </div>
    </template>

    <section v-if="resultado" class="caja text-center">
      <span class="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-exito/10 text-2xl text-exito">
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      </span>
      <h2 class="mt-3 text-2xl font-bold">{{ $t('sesion.guardadaTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue" role="status">{{ $t(mensajeResultado) }}</p>
      <div class="pila mx-auto mt-5 max-w-xs">
        <RouterLink to="/" class="boton-principal w-full py-2.5">{{ $t('sesion.volverInicio') }}</RouterLink>
        <RouterLink to="/historial" class="boton-suave w-full py-2.5">{{ $t('sesion.verHistorial') }}</RouterLink>
        <button type="button" class="boton-enlace w-full py-1 text-sm" @click="nuevaSesion">{{ $t('sesion.otra') }}</button>
      </div>
    </section>

    <section v-else-if="form.paso === 0" class="caja">
      <h2 class="text-xl font-bold">{{ $t('sesion.prepararTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('sesion.prepararTexto') }}</p>

      <fieldset class="mt-5">
        <legend class="etiqueta">{{ $t('sesion.elegirArea') }}</legend>
        <div class="rejilla grid gap-2 sm:grid-cols-2">
          <button
            v-for="a in ADICCIONES"
            :key="a.id"
            type="button"
            class="flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition"
            :class="form.areaId === a.id ? 'boton-activo' : 'border-borde bg-superficie-2 hover:border-acento'"
            :aria-pressed="form.areaId === a.id"
            @click="form.areaId = a.id"
          >
            <span class="icono-area inline-flex size-10 shrink-0 items-center justify-center rounded-lg">
              <i :class="a.icono" aria-hidden="true"></i>
            </span>
            <span class="font-medium">{{ $t('area.' + a.id + '.nombre') }}</span>
          </button>
        </div>
        <p v-if="areaActual" class="mt-2 text-sm text-tenue">{{ $t('area.' + areaActual.id + '.desc') }}</p>
      </fieldset>

      <div class="mt-5">
        <label for="intensidad-antes" class="etiqueta">{{ $t('sesion.intensidadAntes') }}</label>
        <div class="flex items-center gap-3">
          <input id="intensidad-antes" v-model.number="form.antes" type="range" min="0" max="10" step="1" class="min-w-0 flex-1" />
          <output for="intensidad-antes" class="w-12 text-right font-mono text-2xl font-semibold">{{ form.antes }}</output>
        </div>
        <div class="flex justify-between text-xs text-tenue">
          <span>{{ $t('sesion.intensidadBaja') }}</span>
          <span>{{ $t('sesion.intensidadAlta') }}</span>
        </div>
      </div>

      <p v-if="!form.areaId" class="mt-3 text-sm text-tenue">{{ $t('sesion.sinArea') }}</p>
      <button type="button" class="boton-principal mt-4 w-full py-2.5" :disabled="!form.areaId" @click="empezar">
        {{ $t('sesion.empezar') }}
        <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
      </button>
    </section>

    <section v-else-if="form.paso >= 1 && form.paso <= 4 && pasoActual" class="caja">
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm font-medium text-tenue">{{ $t('sesion.pasoDe', { n: form.paso }) }}</p>
        <span class="text-xs text-tenue">{{ $t('area.' + form.areaId + '.nombre') }}</span>
      </div>
      <div
        class="mt-2 flex gap-1"
        role="progressbar"
        :aria-label="$t('sesion.progreso')"
        aria-valuemin="1"
        aria-valuemax="4"
        :aria-valuenow="form.paso"
      >
        <span v-for="p in 4" :key="p" class="h-1.5 flex-1 rounded-full" :class="p <= form.paso ? 'bg-acento' : 'bg-superficie-2'"></span>
      </div>

      <div class="mt-5 flex items-center gap-3">
        <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-acento/10 text-xl text-acento">
          <i :class="pasoActual.icono" aria-hidden="true"></i>
        </span>
        <div>
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-tenue">{{ pasoActual.id }}</p>
          <h2 class="text-2xl font-bold">{{ $t('paso.' + pasoActual.id + '.nombre') }}</h2>
        </div>
      </div>

      <p class="mt-3 text-base leading-relaxed">{{ $t('paso.' + pasoActual.id + '.texto') }}</p>
      <p class="mt-2 flex items-start gap-2 text-sm font-medium text-acento">
        <i class="fa-solid fa-circle-info mt-0.5 text-xs" aria-hidden="true"></i>
        <span>{{ $t('paso.' + pasoActual.id + '.ayuda') }}</span>
      </p>

      <div class="mt-4 rounded-xl border border-borde bg-superficie-2 p-4">
        <p class="text-xs font-semibold uppercase tracking-wide text-tenue">{{ $t('sesion.preguntas') }}</p>
        <ul class="mt-2 space-y-1.5 text-sm">
          <li v-for="(clave, i) in preguntasActuales" :key="i" class="flex gap-2">
            <i class="fa-solid fa-circle-question mt-0.5 text-xs text-acento" aria-hidden="true"></i>
            <span>{{ $t(clave) }}</span>
          </li>
        </ul>
      </div>

      <details v-if="pasoActual.id === 'a'" class="mt-3 rounded-xl border border-borde bg-superficie p-3">
        <summary class="cursor-pointer text-sm font-medium">{{ $t('sesion.pausaEnlace') }}</summary>
        <p class="mt-2 text-sm text-tenue">{{ $t('pausa.enSesion') }}</p>
        <div class="mt-2">
          <PausaRespiracion />
        </div>
      </details>

      <div class="mt-4">
        <label for="texto-paso" class="etiqueta">{{ $t('sesion.anotar.' + pasoActual.id) }}</label>
        <textarea
          id="texto-paso"
          v-model="form.textos[pasoActual.id]"
          rows="5"
          maxlength="2000"
          class="campo min-h-28"
          :placeholder="$t('sesion.placeholder.' + pasoActual.id)"
        ></textarea>
        <p v-if="pasoActual.id === 'n'" class="mt-2 text-xs leading-relaxed text-tenue">{{ $t('sesion.ejemplosN') }}</p>
      </div>

      <div class="mt-5 flex gap-3">
        <button v-if="form.paso > 1" type="button" class="boton-suave flex-1 py-2.5" @click="atras">
          {{ $t('sesion.atras') }}
        </button>
        <button type="button" class="boton-principal flex-1 py-2.5" @click="siguiente">
          {{ form.paso < 4 ? $t('sesion.siguiente') : $t('sesion.terminar') }}
        </button>
      </div>
    </section>

    <section v-else-if="form.paso === 5" class="caja">
      <h2 class="text-2xl font-bold">{{ $t('sesion.cierreTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">
        {{ $t('area.' + form.areaId + '.nombre') }} · {{ $t('sesion.antes', { n: form.antes }) }}
      </p>

      <div class="mt-5">
        <label for="intensidad-despues" class="etiqueta">{{ $t('sesion.intensidadDespues') }}</label>
        <div class="flex items-center gap-3">
          <input id="intensidad-despues" v-model.number="form.despues" type="range" min="0" max="10" step="1" class="min-w-0 flex-1" />
          <output for="intensidad-despues" class="w-12 text-right font-mono text-2xl font-semibold">{{ form.despues }}</output>
        </div>
        <div class="flex justify-between text-xs text-tenue">
          <span>{{ $t('sesion.intensidadBaja') }}</span>
          <span>{{ $t('sesion.intensidadAlta') }}</span>
        </div>
      </div>

      <div class="mt-4">
        <label for="plan" class="etiqueta">{{ $t('sesion.planLabel') }}</label>
        <textarea id="plan" v-model="form.plan" rows="3" maxlength="600" class="campo" :placeholder="$t('sesion.planPlaceholder')"></textarea>
      </div>

      <div class="mt-5 flex gap-3">
        <button type="button" class="boton-suave flex-1 py-2.5" @click="atras">{{ $t('sesion.atras') }}</button>
        <button type="button" class="boton-principal flex-1 py-2.5" :disabled="guardando" @click="guardar">
          <i v-if="guardando" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
          {{ guardando ? $t('sesion.guardando') : $t('sesion.guardar') }}
        </button>
      </div>
      <p v-if="errorGuardar" class="mt-3 text-sm text-peligro" role="alert">{{ errorGuardar }}</p>
    </section>
  </div>
</template>
