<script setup>
import { RouterLink } from 'vue-router'
import { ADICCIONES, PASOS } from '../adicciones.js'
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('guia.titulo') }}</h1>

    <section class="caja">
      <p class="text-base leading-relaxed">{{ $t('guia.intro') }}</p>
    </section>

    <section>
      <h2 class="mb-3 text-xl font-bold">{{ $t('guia.pasosTitulo') }}</h2>
      <div class="rejilla grid gap-3 sm:grid-cols-2">
        <article v-for="p in PASOS" :key="p.id" class="caja">
          <div class="flex items-center gap-3">
            <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-acento/10 text-xl text-acento">
              <i :class="p.icono" aria-hidden="true"></i>
            </span>
            <div>
              <p class="font-mono text-xs font-semibold uppercase tracking-wider text-tenue">{{ p.id }}</p>
              <h3 class="text-lg font-bold">{{ $t('paso.' + p.id + '.nombre') }}</h3>
            </div>
          </div>
          <p class="mt-3 text-sm leading-relaxed">{{ $t('paso.' + p.id + '.texto') }}</p>
        </article>
      </div>
    </section>

    <section>
      <h2 class="text-xl font-bold">{{ $t('guia.areasTitulo') }}</h2>
      <p class="mt-1 text-sm text-tenue">{{ $t('guia.areasIntro') }}</p>
      <div class="pila-ancha mt-4">
        <details v-for="a in ADICCIONES" :key="a.id" class="caja guia-area">
          <summary class="sin-marcador flex cursor-pointer items-center gap-3">
            <span class="icono-area inline-flex size-10 shrink-0 items-center justify-center rounded-xl">
              <i :class="a.icono" aria-hidden="true"></i>
            </span>
            <span class="min-w-0 flex-1 font-titulo text-base font-semibold">{{ $t('area.' + a.id + '.nombre') }}</span>
            <i class="guia-chevron fa-solid fa-chevron-down text-xs text-tenue" aria-hidden="true"></i>
          </summary>

          <p class="mt-3 text-sm leading-relaxed">{{ $t('guia.' + a.id + '.resumen') }}</p>

          <ul class="mt-3 space-y-2 text-sm">
            <li v-for="n in 3" :key="n" class="flex gap-2">
              <i class="fa-solid fa-leaf mt-0.5 text-xs text-acento" aria-hidden="true"></i>
              <span>{{ $t('guia.' + a.id + '.tip.' + n) }}</span>
            </li>
          </ul>

          <p v-if="a.aviso" class="mt-3 rounded-lg border border-peligro/40 bg-peligro/10 px-3 py-2 text-sm" role="note">
            {{ $t('guia.' + a.id + '.aviso') }}
          </p>

          <RouterLink :to="'/calma/' + a.id" class="boton-suave mt-4 px-4 py-1.5 text-xs">
            {{ $t('guia.empezarArea') }}
            <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </RouterLink>
        </details>
      </div>
    </section>

    <section class="caja">
      <h2 class="text-lg font-bold">{{ $t('guia.ayudaTitulo') }}</h2>
      <p class="mt-2 text-sm leading-relaxed text-tenue">{{ $t('guia.ayudaTexto') }}</p>
    </section>
  </div>
</template>
