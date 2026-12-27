import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

// GitHub Pages no reescribe rutas: al recargar /rain/historial busca un
// fichero que no existe. Se publica la misma app como 404.html y el navegador
// la carga con la ruta intacta; el router ya decide qué vista toca.
function pagina404() {
  return {
    name: 'rain-pagina-404',
    apply: 'build',
    closeBundle() {
      const dist = resolve(process.cwd(), 'dist')
      copyFileSync(resolve(dist, 'index.html'), resolve(dist, '404.html'))
    },
  }
}

// En GitHub Pages de proyecto la app vive en /<repo>/. Con dominio propio se
// compila con BASE_PATH=/ .
export default defineConfig({
  base: process.env.BASE_PATH || '/rain/',
  plugins: [vue(), tailwindcss(), pagina404()],
})
