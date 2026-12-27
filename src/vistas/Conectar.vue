<script setup>
import { ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { auth, iniciarConexion, configurado, almacenActivo } from '../rs.js'

const { t } = useI18n()
const direccion = ref('')
const error = ref('')
const conectando = ref(false)
const mostrarForm = ref(!configurado())
const cuentaActual = computed(() => {
  const a = almacenActivo()
  return a ? `${a.usuario}@${a.host}` : ''
})

const CODIGOS = ['formatoDireccion', 'red', 'servidor', 'formato', 'permiso', 'estado', 'descubrimiento', 'cancelado']

function mensajeDe(e) {
  const c = String(e?.message || '')
  return t('error.' + (CODIGOS.includes(c) ? c : 'desconocido'))
}

async function conectar() {
  if (conectando.value) return
  error.value = ''
  auth.codigoError = ''
  conectando.value = true
  try {
    const pendiente = await iniciarConexion(direccion.value)
    window.location.assign(pendiente.authorize)
  } catch (e) {
    conectando.value = false
    error.value = mensajeDe(e)
  }
}

function mostrarFormulario() {
  auth.codigoError = ''
  error.value = ''
  mostrarForm.value = true
}
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('conectar.titulo') }}</h1>

    <section v-if="configurado() && !mostrarForm" class="caja">
      <h2 class="text-lg font-bold">{{ $t('conectar.yaTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('conectar.yaTexto', { cuenta: cuentaActual }) }}</p>
      <div class="mt-4 flex flex-col gap-3 sm:flex-row">
        <RouterLink to="/" class="boton-principal px-5 py-2.5">{{ $t('conectar.volver') }}</RouterLink>
        <button type="button" class="boton-suave px-5 py-2.5" @click="mostrarFormulario">{{ $t('conectar.cambiar') }}</button>
      </div>
    </section>

    <section v-else class="caja">
      <p class="text-sm leading-relaxed text-tenue">{{ $t('conectar.intro') }}</p>
      <p v-if="configurado()" class="mt-2 text-sm text-tenue">{{ $t('conectar.yaTexto', { cuenta: cuentaActual }) }}</p>

      <div v-if="auth.codigoError" class="mt-4 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
        {{ $t('error.' + auth.codigoError) }}
      </div>
      <div v-else-if="error" class="mt-4 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="alert">
        {{ error }}
      </div>

      <form class="mt-4" @submit.prevent="conectar">
        <label for="direccion" class="etiqueta">{{ $t('conectar.campo') }}</label>
        <input
          id="direccion"
          v-model.trim="direccion"
          type="text"
          class="campo"
          inputmode="email"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          placeholder="usuario@servidor"
          :disabled="conectando"
          required
        />
        <p class="ayuda">{{ $t('conectar.ayuda') }}</p>
        <p class="mt-2 text-xs text-tenue">{{ $t('conectar.permiso') }}</p>
        <button type="submit" class="boton-principal mt-4 w-full py-2.5" :disabled="conectando">
          <i v-if="conectando" class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
          {{ conectando ? $t('conectar.conectando') : $t('conectar.boton') }}
        </button>
      </form>

      <div v-if="configurado()" class="mt-4">
        <RouterLink to="/" class="enlace text-sm">{{ $t('conectar.volver') }}</RouterLink>
      </div>
    </section>
  </div>
</template>
