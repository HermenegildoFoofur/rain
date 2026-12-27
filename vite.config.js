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

// En GitHub Actions, GITHUB_REPOSITORY es OWNER/repo: la app se compila en
// /<repo>/ sin tocar nada. Con dominio propio se define la variable BASE_PATH=/.
// En local, npm run build sin variables compila para la raíz.
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1]

export default defineConfig({
  base: process.env.BASE_PATH || (repo ? `/${repo}/` : '/'),
  plugins: [vue(), tailwindcss(), pagina404()],
})
