<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { IDIOMAS, idioma, cambiarIdioma } from '../i18n.js'
import { estado, sincronizar, desconectar } from '../sesiones.js'
import { urlServidor, almacenActivo } from '../rs.js'
import { formatearFecha, formatearDia } from '../fechas.js'

const { t, locale } = useI18n()
const confirmandoDesconectar = ref(false)
let timerDesconectar = null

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
