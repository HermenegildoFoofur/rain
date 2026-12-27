<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { IDIOMAS, idioma, cambiarIdioma } from '../i18n.js'
import { estado, sincronizar, desconectar } from '../sesiones.js'
import { urlServidor, almacenActivo } from '../rs.js'
import { ia, cargarAjustesIA, guardarAjustesIA, listarModelos, codigoIA, probarConexionIA, segundosEspera } from '../ia.js'
import { formatearFecha, formatearDia } from '../fechas.js'

const { t, locale } = useI18n()
const confirmandoDesconectar = ref(false)
const mostrarClave = ref(false)
const modelos = ref([])
const cargandoModelos = ref(false)
const errorModelos = ref('')
const probandoIA = ref(false)
const pruebaIA = ref(null)
const errorPrueba = ref('')
const detallePrueba = ref('')
let timerDesconectar = null

const mensajePruebaError = computed(() => {
  if (!errorPrueba.value) return ''
  if (errorPrueba.value === 'limite') {
    const s = segundosEspera()
    if (s > 0) return t('ia.error.limiteGratis', { n: s })
  }
  return t('ia.error.' + errorPrueba.value)
})

const textoEstadoIA = computed(() => {
  if (ia.estado === 'remoto') return t('ajustes.iaGuardadoRemoto')
  if (ia.estado === 'pendiente') return t('ajustes.iaGuardadoPendiente')
  if (ia.estado === 'local') return t('ajustes.iaGuardadoLocal')
  return ''
})

function tocar() {
  ia.estado = ''
  ia.codigoError = ''
  pruebaIA.value = null
  errorPrueba.value = ''
  detallePrueba.value = ''
}

function cambiarProveedor() {
  tocar()
  modelos.value = []
  errorModelos.value = ''
}

function cambiarBase() {
  tocar()
  modelos.value = []
  errorModelos.value = ''
}

async function cargarModelos() {
  if (cargandoModelos.value) return
  errorModelos.value = ''
  modelos.value = []
  if (!ia.baseUrl.trim()) {
    errorModelos.value = 'config'
    return
  }
  cargandoModelos.value = true
  try {
    const lista = await listarModelos({ proveedor: 'openai', baseUrl: ia.baseUrl, clave: ia.clave, modelo: ia.modelo })
    modelos.value = lista.slice(0, 300)
    if (modelos.value.length === 1 && !modelos.value.includes(ia.modelo)) ia.modelo = modelos.value[0]
  } catch (e) {
    errorModelos.value = codigoIA(e)
  } finally {
    cargandoModelos.value = false
  }
}

async function probarIA() {
  if (probandoIA.value) return
  probandoIA.value = true
  pruebaIA.value = null
  errorPrueba.value = ''
  detallePrueba.value = ''
  try {
    pruebaIA.value = await probarConexionIA(
      { proveedor: ia.proveedor, baseUrl: ia.baseUrl, modelo: ia.modelo, clave: ia.clave },
      locale.value,
    )
  } catch (e) {
    errorPrueba.value = codigoIA(e)
    detallePrueba.value = String(e?.detalle || '').trim()
  } finally {
    probandoIA.value = false
  }
}

async function guardarIA() {
  await guardarAjustesIA({
    proveedor: ia.proveedor,
    baseUrl: ia.baseUrl,
    modelo: ia.modelo,
    clave: ia.clave,
    contexto: ia.contexto,
  })
}

onMounted(() => {
  cargarAjustesIA({ forzar: true })
})

const enlaceDatos = computed(() => {
  const a = almacenActivo()
  return a ? urlServidor(a) : ''
})

const ultima = computed(() => {
  if (!estado.ultimaSync) return t('ajustes.rsNunca')
  return t('ajustes.rsUltima', { fecha: formatearFecha(estado.ultimaSync, locale.value) })
})

function cambiar(e) {
  cambiarIdioma(e.target.value)
}

async function sincronizarAhora() {
  await sincronizar()
}

async function recargarTodo() {
  await sincronizar({ recargar: true })
}

async function pedirDesconectar() {
  if (!confirmandoDesconectar.value) {
    confirmandoDesconectar.value = true
    clearTimeout(timerDesconectar)
    timerDesconectar = setTimeout(() => {
      confirmandoDesconectar.value = false
    }, 8000)
    return
  }
  clearTimeout(timerDesconectar)
  confirmandoDesconectar.value = false
  await desconectar()
}

function descargar() {
  if (!estado.sesiones.length) return
  const datos = {
    app: 'rain',
    v: 1,
    exportado: new Date().toISOString(),
    sesiones: estado.sesiones,
  }
  try {
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `rain-sesiones-${formatearDia(new Date().toISOString(), locale.value)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch (e) { /* sin descarga disponible */ }
}

onBeforeUnmount(() => {
  clearTimeout(timerDesconectar)
})
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('ajustes.titulo') }}</h1>

    <section class="caja">
      <h2 class="text-lg font-bold">{{ $t('ajustes.idiomaTitulo') }}</h2>
      <label for="idioma" class="etiqueta mt-3">{{ $t('ajustes.idiomaLabel') }}</label>
      <select id="idioma" class="campo max-w-xs" :value="idioma" @change="cambiar">
        <option v-for="item in IDIOMAS" :key="item.codigo" :value="item.codigo">{{ item.nombre }}</option>
      </select>
    </section>

    <section class="caja">
      <h2 class="text-lg font-bold">{{ $t('ajustes.rsTitulo') }}</h2>

      <template v-if="estado.conectado">
        <p class="mt-1 text-sm font-medium">{{ $t('ajustes.rsConectado', { cuenta: estado.cuenta }) }}</p>
        <p class="mt-1 text-sm text-tenue">{{ $t('ajustes.rsTextoConectado') }}</p>

        <p v-if="estado.porSubir > 0" class="mt-2 inline-flex items-center gap-1.5 text-sm text-tenue" role="status">
          <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
          {{ $t('ajustes.rsPendientes', { n: estado.porSubir }) }}
        </p>

        <div v-if="estado.codigoError" class="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
          <span class="min-w-0 flex-1">{{ $t('error.' + estado.codigoError) }}</span>
          <RouterLink v-if="estado.codigoError === 'permiso'" to="/conectar" class="boton-suave px-3 py-1 text-xs">
            {{ $t('ajustes.rsReconectar') }}
          </RouterLink>
        </div>

        <div class="mt-4 flex flex-wrap gap-3">
          <button type="button" class="boton-suave px-4 py-2" :disabled="estado.sincronizando || estado.recargando" @click="sincronizarAhora">
            <i v-if="estado.sincronizando" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
            <i v-else class="fa-solid fa-rotate" aria-hidden="true"></i>
            {{ estado.sincronizando ? $t('ajustes.rsSincronizando') : $t('ajustes.rsSincronizar') }}
          </button>
          <button type="button" class="boton-suave px-4 py-2" :disabled="estado.sincronizando || estado.recargando" @click="recargarTodo">
            <i v-if="estado.recargando" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
            <i v-else class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
            {{ estado.recargando ? $t('ajustes.rsRecargando') : $t('ajustes.rsRecargar') }}
          </button>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <a v-if="enlaceDatos" :href="enlaceDatos" target="_blank" rel="noopener noreferrer" class="enlace">
            {{ $t('ajustes.rsVerDatos') }}
            <i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true"></i>
          </a>
          <span class="text-xs text-tenue">{{ ultima }}</span>
        </div>

        <div class="mt-4 border-t border-borde/70 pt-4">
          <button type="button" class="boton-peligro px-4 py-2" @click="pedirDesconectar">
            {{ confirmandoDesconectar ? $t('ajustes.rsConfirmarDesconectar') : $t('ajustes.rsDesconectar') }}
          </button>
          <p v-if="confirmandoDesconectar" class="mt-2 text-xs text-tenue" role="status">{{ $t('ajustes.rsAvisoDesconectar') }}</p>
        </div>
      </template>

      <template v-else>
        <p class="mt-1 text-sm font-medium text-tenue">{{ $t('ajustes.rsNoConectado') }}</p>
        <p class="mt-1 text-sm text-tenue">{{ $t('ajustes.rsTextoLocal') }}</p>
        <div v-if="estado.codigoError" class="mt-3 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
          {{ $t('error.' + estado.codigoError) }}
        </div>
        <RouterLink to="/conectar" class="boton-principal mt-4 px-4 py-2.5">
          <i class="fa-solid fa-cloud" aria-hidden="true"></i>
          {{ $t('ajustes.rsConectar') }}
        </RouterLink>
      </template>
    </section>

    <section class="caja">
      <h2 class="text-lg font-bold">{{ $t('ajustes.iaTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('ajustes.iaTexto') }}</p>

      <div class="mt-4">
        <label for="ia-proveedor" class="etiqueta">{{ $t('ajustes.iaProveedor') }}</label>
        <select id="ia-proveedor" v-model="ia.proveedor" class="campo max-w-md" @change="cambiarProveedor">
          <option value="gratis">{{ $t('ajustes.iaGratis') }}</option>
          <option value="openai">{{ $t('ajustes.iaOpenAI') }}</option>
        </select>
      </div>

      <p v-if="ia.proveedor === 'gratis'" class="mt-2 text-xs leading-relaxed text-tenue">{{ $t('ajustes.iaGratisAviso') }}</p>

      <label class="mt-4 flex cursor-pointer items-start gap-3">
        <input
          id="ia-contexto"
          v-model="ia.contexto"
          type="checkbox"
          class="mt-1 size-4 shrink-0 accent-acento"
          @change="tocar"
        />
        <span>
          <span class="block text-sm font-medium">{{ $t('ajustes.iaContexto') }}</span>
          <span class="mt-0.5 block text-xs leading-relaxed text-tenue">{{ $t('ajustes.iaContextoAyuda') }}</span>
        </span>
      </label>

      <div v-if="ia.proveedor === 'openai'" class="pila mt-4">
        <div>
          <label for="ia-base" class="etiqueta">{{ $t('ajustes.iaBaseUrl') }}</label>
          <input
            id="ia-base"
            v-model.trim="ia.baseUrl"
            type="url"
            class="campo"
            placeholder="https://api.openai.com/v1"
            autocomplete="off"
            spellcheck="false"
            @input="cambiarBase"
          />
          <p class="mt-1 text-xs leading-relaxed text-tenue">{{ $t('ajustes.iaBaseAyuda') }}</p>
        </div>
        <div>
          <label for="ia-modelo" class="etiqueta">{{ $t('ajustes.iaModelo') }}</label>
          <div class="flex flex-wrap items-end gap-2">
            <input
              id="ia-modelo"
              v-model.trim="ia.modelo"
              list="ia-modelos-lista"
              type="text"
              class="campo min-w-0 flex-1"
              placeholder="gpt-4o-mini"
              autocomplete="off"
              spellcheck="false"
              @input="tocar"
            />
            <button type="button" class="boton-suave px-3 py-2 text-sm" :disabled="cargandoModelos" @click="cargarModelos">
              <i v-if="cargandoModelos" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
              <i v-else class="fa-solid fa-list" aria-hidden="true"></i>
              {{ cargandoModelos ? $t('ajustes.iaModelosCargando') : $t('ajustes.iaCargarModelos') }}
            </button>
          </div>
          <datalist id="ia-modelos-lista">
            <option v-for="m in modelos" :key="m" :value="m"></option>
          </datalist>
          <div v-if="modelos.length" class="mt-2">
            <label for="ia-modelos-select" class="etiqueta">{{ $t('ajustes.iaElegirModelo') }}</label>
            <select id="ia-modelos-select" v-model="ia.modelo" class="campo" @change="tocar">
              <option disabled value="">{{ $t('ajustes.iaElegirModelo') }}</option>
              <option v-for="m in modelos" :key="m" :value="m">{{ m }}</option>
              <option v-if="ia.modelo && !modelos.includes(ia.modelo)" :value="ia.modelo">{{ ia.modelo }}</option>
            </select>
            <p class="mt-1 text-xs text-tenue">{{ $t('ajustes.iaModelosListos', { n: modelos.length }) }}</p>
          </div>
          <p v-if="errorModelos" class="mt-2 text-sm text-peligro" role="alert">{{ $t('ia.error.' + errorModelos) }}</p>
        </div>
        <div>
          <label for="ia-clave" class="etiqueta">{{ $t('ajustes.iaClave') }}</label>
          <div class="flex items-center gap-2">
            <input
              id="ia-clave"
              v-model.trim="ia.clave"
              :type="mostrarClave ? 'text' : 'password'"
              class="campo min-w-0 flex-1"
              autocomplete="off"
              spellcheck="false"
              @input="tocar"
            />
            <button
              type="button"
              class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-borde bg-superficie-2 text-texto"
              :aria-label="mostrarClave ? $t('ajustes.iaOcultarClave') : $t('ajustes.iaMostrarClave')"
              :aria-pressed="mostrarClave"
              @click="mostrarClave = !mostrarClave"
            >
              <i class="fa-solid" :class="mostrarClave ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <p class="text-xs leading-relaxed text-tenue">{{ estado.conectado ? $t('ajustes.iaAvisoRemoto') : $t('ajustes.iaAvisoLocal') }}</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" class="boton-suave px-4 py-2" :disabled="ia.guardando" @click="guardarIA">
          <i v-if="ia.guardando" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
          {{ ia.guardando ? $t('ajustes.iaGuardando') : $t('ajustes.iaGuardar') }}
        </button>
        <button type="button" class="boton-suave px-4 py-2" :disabled="probandoIA" @click="probarIA">
          <i v-if="probandoIA" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
          <i v-else class="fa-solid fa-vial" aria-hidden="true"></i>
          {{ probandoIA ? $t('ajustes.iaProbando') : $t('ajustes.iaProbar') }}
        </button>
        <span v-if="textoEstadoIA" class="text-sm" :class="ia.estado === 'remoto' ? 'text-exito' : 'text-tenue'" role="status">
          {{ textoEstadoIA }}
        </span>
      </div>
      <p class="mt-1 text-xs leading-relaxed text-tenue">{{ $t('ajustes.iaPruebaAviso') }}</p>
      <div v-if="pruebaIA" class="mt-3 rounded-xl border border-exito/40 bg-exito/10 p-3 text-sm" role="status">
        <p class="font-medium text-exito">{{ $t('ajustes.iaPruebaOk') }}</p>
        <p class="mt-1 whitespace-pre-line">{{ pruebaIA.texto }}</p>
        <p class="mt-1 text-xs text-tenue">{{ pruebaIA.modelo }}</p>
      </div>
      <p v-if="errorPrueba" class="mt-2 text-sm text-peligro" role="alert">{{ mensajePruebaError }}</p>
      <p v-if="errorPrueba && detallePrueba" class="mt-1 break-words text-xs text-tenue">
        {{ $t('ia.detalle') }}: {{ detallePrueba }}
      </p>
      <p v-if="ia.codigoError" class="mt-2 text-sm text-peligro" role="alert">{{ $t('error.' + ia.codigoError) }}</p>
    </section>

    <section class="caja">
      <h2 class="text-lg font-bold">{{ $t('ajustes.copiaTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('ajustes.copiaTexto') }}</p>
      <button v-if="estado.sesiones.length" type="button" class="boton-suave mt-4 px-4 py-2" @click="descargar">
        <i class="fa-solid fa-download" aria-hidden="true"></i>
        {{ $t('ajustes.copiaBoton') }}
      </button>
      <p v-else class="mt-3 text-sm text-tenue">{{ $t('ajustes.copiaVacia') }}</p>
    </section>
  </div>
</template>
