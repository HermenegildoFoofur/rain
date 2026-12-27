<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ADICCIONES, areaPorId } from '../adicciones.js'
import { estado } from '../sesiones.js'
import { formatearFecha } from '../fechas.js'

const { t, locale } = useI18n()

const recientes = computed(() => estado.sesiones.slice(0, 3))

function fecha(iso) {
  return formatearFecha(iso, locale.value)
}

function nombreArea(id) {
  return areaPorId(id) ? t('area.' + id + '.nombre') : id
}
</script>

<template>
  <div class="pila-ancha">
    <section class="caja tarjeta-inicio">
      <h1 class="text-3xl font-bold leading-tight sm:text-4xl">{{ $t('inicio.titulo') }}</h1>
      <p class="mt-3 max-w-xl text-base leading-relaxed text-tenue">{{ $t('inicio.subtitulo') }}</p>
      <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <RouterLink to="/calma" class="boton-principal px-5 py-3 text-base">
          <i class="fa-solid fa-water" aria-hidden="true"></i>
          {{ $t('inicio.impulso') }}
        </RouterLink>
        <RouterLink to="/pausa" class="boton-suave px-5 py-3 text-base">
          <i class="fa-solid fa-wind" aria-hidden="true"></i>
          {{ $t('inicio.pausa') }}
        </RouterLink>
      </div>
      <RouterLink to="/guia" class="mt-4 inline-flex items-center gap-1.5 text-sm text-acento">
        {{ $t('inicio.queEsRain') }}
        <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
      </RouterLink>
    </section>

    <p v-if="estado.conectado && estado.porSubir > 0" class="flex items-center gap-2 text-sm text-tenue" role="status">
      <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
      {{ estado.porSubir === 1 ? $t('inicio.pendienteUno', { n: estado.porSubir }) : $t('inicio.pendientes', { n: estado.porSubir }) }}
    </p>

    <section>
      <h2 class="mb-3 text-xl font-bold">{{ $t('inicio.areasTitulo') }}</h2>
      <div class="rejilla grid gap-3 sm:grid-cols-2">
        <RouterLink
          v-for="a in ADICCIONES"
          :key="a.id"
          :to="'/calma/' + a.id"
          class="tarjeta-area flex items-start gap-3 rounded-caja border border-borde bg-superficie p-4 shadow-sm"
        >
          <span class="icono-area inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-lg">
            <i :class="a.icono" aria-hidden="true"></i>
          </span>
          <span class="min-w-0 flex-1">
            <span class="block font-titulo text-base font-semibold">{{ $t('area.' + a.id + '.nombre') }}</span>
            <span class="mt-0.5 block text-sm leading-snug text-tenue">{{ $t('area.' + a.id + '.desc') }}</span>
          </span>
          <i class="fa-solid fa-chevron-right mt-1 text-xs text-tenue" aria-hidden="true"></i>
        </RouterLink>
      </div>
    </section>

    <section>
      <div class="mb-3 flex items-center justify-between gap-3">
        <h2 class="text-xl font-bold">{{ $t('inicio.recientes') }}</h2>
        <RouterLink to="/historial" class="enlace text-sm">{{ $t('inicio.verTodas') }}</RouterLink>
      </div>

      <div v-if="estado.cargando" class="pila" aria-busy="true">
        <span class="sr-only">{{ $t('common.cargando') }}</span>
        <span class="esqueleto h-16 w-full"></span>
        <span class="esqueleto h-16 w-full"></span>
        <span class="esqueleto h-16 w-full"></span>
      </div>

      <p v-else-if="recientes.length === 0" class="caja text-sm text-tenue">
        {{ $t('inicio.sinSesiones') }}
      </p>

      <ul v-else class="pila">
        <li v-for="s in recientes" :key="s.id">
          <RouterLink
            :to="'/sesion/' + s.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-borde bg-superficie px-4 py-3 transition hover:border-acento"
          >
            <span class="icono-area inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-sm">
              <i :class="areaPorId(s.adiccion)?.icono || 'fa-solid fa-circle'" aria-hidden="true"></i>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-semibold">{{ nombreArea(s.adiccion) }}</span>
              <span class="block text-xs text-tenue">{{ fecha(s.inicio) }}</span>
            </span>
            <span class="text-right text-xs leading-snug text-tenue">
              <span class="block">
                {{ $t('historial.antes') }} <span class="font-mono font-semibold text-texto">{{ s.intensidadAntes }}</span>
              </span>
              <span class="block">
                {{ $t('historial.despues') }} <span class="font-mono font-semibold text-texto">{{ s.intensidadDespues }}</span>
              </span>
            </span>
            <i class="fa-solid fa-chevron-right text-xs text-tenue" aria-hidden="true"></i>
            <span class="sr-only">{{ $t('inicio.abrirSesion') }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-if="!estado.conectado" class="caja">
      <h2 class="text-lg font-bold">{{ $t('inicio.localTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('inicio.localTexto') }}</p>
      <RouterLink to="/conectar" class="boton-suave mt-4 w-full py-2.5 sm:w-auto">
        <i class="fa-solid fa-cloud" aria-hidden="true"></i>
        {{ $t('inicio.conectar') }}
      </RouterLink>
    </section>
  </div>
</template>
