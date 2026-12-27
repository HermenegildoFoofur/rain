import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import es from '../src/idiomas/es.js'
import en from '../src/idiomas/en.js'

const KEYS_ES = new Set(Object.keys(es.mensajes))
const KEYS_EN = new Set(Object.keys(en.mensajes))

test('español e inglés tienen exactamente las mismas claves', () => {
  const faltanEnEs = [...KEYS_EN].filter((k) => !KEYS_ES.has(k))
  const faltanEnEn = [...KEYS_ES].filter((k) => !KEYS_EN.has(k))
  assert.deepEqual(faltanEnEs, [], 'claves que están en inglés y no en español')
  assert.deepEqual(faltanEnEn, [], 'claves que están en español y no en inglés')
})

test('ningún texto está vacío y no quedan arrobas sin escapar', () => {
  for (const [idioma, bolsa] of [['es', es.mensajes], ['en', en.mensajes]]) {
    for (const [k, v] of Object.entries(bolsa)) {
      assert.equal(typeof v, 'string', `${idioma}:${k} no es texto`)
      assert.ok(v.trim().length > 0, `${idioma}:${k} está vacío`)
      if (v.includes('@')) assert.ok(v.includes("{'@'}"), `${idioma}:${k} tiene una arroba sin escapar`)
    }
  }
})

function archivosFuente(dir) {
  const salida = []
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    const st = statSync(ruta)
    if (st.isDirectory()) {
      if (nombre === 'idiomas') continue
      salida.push(...archivosFuente(ruta))
    } else if (['.vue', '.js'].includes(extname(nombre))) {
      salida.push(ruta)
    }
  }
  return salida
}

test('todas las claves literales $t()/t() existen en los dos idiomas', () => {
  const usadas = new Set()
  const raiz = new URL('../src/', import.meta.url).pathname
  for (const archivo of archivosFuente(raiz)) {
    const texto = readFileSync(archivo, 'utf8')
    for (const m of texto.matchAll(/(?:\$t|\bt)\(\s*(['"])([^'"]+)\1/g)) {
      const clave = m[2]
      if (clave.includes('.') && !clave.endsWith('.')) usadas.add(clave)
    }
  }
  const faltan = [...usadas].filter((k) => !KEYS_ES.has(k) || !KEYS_EN.has(k)).sort()
  assert.deepEqual(faltan, [])
  assert.ok(usadas.size > 80, `solo se han detectado ${usadas.size} claves: revisa el regex`)
})

test('existen las claves dinámicas (áreas, pasos, preguntas, errores)', () => {
  const areas = ['comida', 'tabaco', 'alcohol', 'marihuana', 'apego']
  const pasos = ['r', 'a', 'i', 'n']
  const dinamicas = []
  for (const a of areas) {
    dinamicas.push(`area.${a}.nombre`, `area.${a}.desc`)
    for (const p of pasos) {
      for (let n = 1; n <= 2; n++) dinamicas.push(`prompt.${a}.${p}.${n}`)
    }
    dinamicas.push(`guia.${a}.resumen`)
    for (let n = 1; n <= 3; n++) dinamicas.push(`guia.${a}.tip.${n}`)
  }
  for (const p of pasos) {
    dinamicas.push(`paso.${p}.nombre`, `paso.${p}.texto`, `paso.${p}.ayuda`, `sesion.anotar.${p}`, `sesion.placeholder.${p}`)
  }
  dinamicas.push('sesion.ejemplosN')
  for (const c of ['red', 'permiso', 'servidor', 'formato', 'estado', 'desconocido', 'descubrimiento', 'cancelado', 'formatoDireccion']) {
    dinamicas.push(`error.${c}`)
  }
  dinamicas.push('guia.alcohol.aviso', 'guia.apego.aviso', 'guia.empezarArea')
  for (const p of ['gratis', 'openrouter', 'groq', 'gemini']) {
    dinamicas.push(`ajustes.prov.${p}`)
  }
  for (const c of ['config', 'clave', 'limite', 'limiteGratis', 'modelos', 'tiempo', 'red', 'servidor', 'formato', 'vacio']) {
    dinamicas.push(`ia.error.${c}`)
  }
  const faltan = dinamicas.filter((k) => !KEYS_ES.has(k) || !KEYS_EN.has(k))
  assert.deepEqual(faltan, [])
})
