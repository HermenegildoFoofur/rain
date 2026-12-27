<script setup>
import { useI18n } from 'vue-i18n'
import paquete from '../../package.json'

const version = paquete.version
const { t } = useI18n()
const repo = 'https://github.com/HermenegildoFoofur/rain'
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('acerca.titulo') }}</h1>

    <section class="caja">
      <p class="text-base leading-relaxed">{{ $t('acerca.texto1') }}</p>
      <p class="mt-3 text-base leading-relaxed">{{ $t('acerca.texto2') }}</p>
      <p class="mt-4 text-sm text-tenue">{{ $t('acerca.version', { version }) }} · {{ $t('acerca.licencia') }}</p>
      <a :href="repo" target="_blank" rel="noopener noreferrer" class="enlace mt-3 inline-flex items-center gap-1.5 text-sm">
        <i class="fa-brands fa-github" aria-hidden="true"></i>
        {{ $t('acerca.codigo') }}
      </a>
    </section>
  </div>
</template>
