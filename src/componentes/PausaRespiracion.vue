<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const DURACION_TOTAL = 60000
const CICLO_MS = 12000
const TOTAL_CICLOS = 5

const activo = ref(false)
const fase = ref('preparado') // preparado | inhala | manten | exhala | hecho
const restante = ref(60)
const ciclo = ref(1)
let timer = null
let inicio = 0

function faseEn(elapsed) {
  const e = elapsed % CICLO_MS
  if (e < 4000) return 'inhala'
  if (e < 6000) return 'manten'
  return 'exhala'
}

function tick() {
  const elapsed = Date.now() - inicio
  if (elapsed >= DURACION_TOTAL) {
    terminar()
    return
  }
  fase.value = faseEn(elapsed)
  restante.value = Math.ceil((DURACION_TOTAL - elapsed) / 1000)
  ciclo.value = Math.min(TOTAL_CICLOS, Math.floor(elapsed / CICLO_MS) + 1)
}

function limpiar() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

function empezar() {
  limpiar()
  inicio = Date.now()
  activo.value = true
  fase.value = 'inhala'
  restante.value = 60
  ciclo.value = 1
  timer = setInterval(tick, 100)
}

function parar() {
  limpiar()
  activo.value = false
  fase.value = 'preparado'
  restante.value = 60
  ciclo.value = 1
}

function terminar() {
  limpiar()
  activo.value = false
  fase.value = 'hecho'
  restante.value = 0
}

function reiniciar() {
  empezar()
}

const textoFase = computed(() => {
  if (fase.value === 'preparado') return t('pausa.preparado')
  if (fase.value === 'hecho') return t('pausa.listo')
  return t('pausa.' + fase.value)
})

const escala = computed(() => {
  if (fase.value === 'inhala' || fase.value === 'manten') return 1
  return 0.72
})

const duracionTransicion = computed(() => {
  if (fase.value === 'inhala') return '4s'
  if (fase.value === 'exhala') return '6s'
  return '0.3s'
})

onBeforeUnmount(limpiar)
</script>

<template>
  <div class="flex flex-col items-center">
    <div class="flex min-h-[210px] items-center justify-center py-2">
      <div
        class="respiracion-circulo"
        aria-hidden="true"
        :style="{ transform: `scale(${escala})`, transitionDuration: duracionTransicion }"
      ></div>
    </div>

    <p class="mt-3 min-h-7 text-center text-lg font-semibold" aria-live="polite" aria-atomic="true">
      {{ textoFase }}
    </p>
    <p v-if="activo" class="mt-1 text-center text-sm text-tenue">
      {{ $t('pausa.ciclo', { n: ciclo }) }} · {{ $t('pausa.quedan', { n: restante }) }}
    </p>

    <div class="mt-4 flex flex-wrap justify-center gap-3">
      <button v-if="!activo && fase !== 'hecho'" type="button" class="boton-principal px-6 py-2.5" @click="empezar">
        <i class="fa-solid fa-play" aria-hidden="true"></i>
        {{ $t('pausa.empezar') }}
      </button>
      <template v-if="activo">
        <button type="button" class="boton-suave px-6 py-2.5" @click="parar">
          <i class="fa-solid fa-pause" aria-hidden="true"></i>
          {{ $t('pausa.parar') }}
        </button>
      </template>
      <template v-if="fase === 'hecho'">
        <button type="button" class="boton-suave px-6 py-2.5" @click="reiniciar">
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
          {{ $t('pausa.reiniciar') }}
        </button>
      </template>
    </div>
  </div>
</template>
