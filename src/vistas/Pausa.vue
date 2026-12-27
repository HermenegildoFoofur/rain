<script setup>
import PausaRespiracion from '../componentes/PausaRespiracion.vue'
</script>

<template>
  <div class="pila-ancha">
    <h1 class="text-2xl font-bold sm:text-3xl">{{ $t('pausa.titulo') }}</h1>
    <section class="caja tarjeta-inicio">
      <p class="text-base leading-relaxed text-tenue">{{ $t('pausa.intro') }}</p>
      <div class="mt-5">
        <PausaRespiracion />
      </div>
    </section>
  </div>
</template>
