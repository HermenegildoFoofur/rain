import test from 'node:test'
import assert from 'node:assert/strict'
import { reactive } from 'vue'

class Memoria {
  constructor() {
    this.m = new Map()
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null
  }
  setItem(k, v) {
    this.m.set(k, String(v))
  }
  removeItem(k) {
    this.m.delete(k)
  }
}
globalThis.localStorage = new Memoria()

const HREF = 'https://rs.ejemplo.org/storage/prueba/'
const SUB = 'rain/registros/'
localStorage.setItem(
  'rain:almacenes',
  JSON.stringify([
    {
      usuario: 'prueba',
      host: 'rs.ejemplo.org',
      direccion: 'prueba@rs.ejemplo.org',
      href: HREF,
      auth: 'https://rs.ejemplo.org/oauth/prueba',
      token: 'tok',
    },
  ]),
)
localStorage.setItem('rain:activa', HREF)

// Servidor remoteStorage simulado en memoria.
const remoto = new Map() // id -> {body, etag}
let llegadas = 0
let peticionesDoc = 0
let caido = false
let seqEtag = 0

function respuesta(status, cuerpo, cabeceras = {}) {
  return new Response(cuerpo == null ? null : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json', ...cabeceras } })
}

globalThis.fetch = async (url, opciones = {}) => {
  llegadas++
  if (caido) throw new TypeError('fail')
  const u = new URL(url)
  assert.equal(u.origin + u.pathname.startsWith('/storage/prueba/'), 'https://rs.ejemplo.orgtrue')
  assert.equal(opciones.headers?.Authorization, 'Bearer tok')
  const metodo = opciones.method || 'GET'

  if (u.pathname === '/storage/prueba/rain/registros/') {
    if (metodo === 'GET') {
      const items = {}
      for (const [id, r] of remoto) items[`${id}.json`] = { ETag: r.etag, 'Content-Type': 'application/json' }
      return respuesta(200, { '@context': 'http://remotestorage.io/spec/folder-description', items })
    }
  }
  if (u.pathname.startsWith('/storage/prueba/rain/registros/')) {
    const id = decodeURIComponent(u.pathname.split('/').pop()).replace(/\.json$/, '')
    if (metodo === 'GET') {
      peticionesDoc++
      const r = remoto.get(id)
      if (!r) return respuesta(404, { error: 'no existe' })
      return respuesta(200, r.body, { ETag: r.etag })
    }
    if (metodo === 'PUT') {
      const body = JSON.parse(opciones.body)
      const etag = `"e${++seqEtag}"`
      remoto.set(id, { body, etag })
      return respuesta(201, null, { ETag: etag })
    }
    if (metodo === 'DELETE') {
      if (!remoto.has(id)) return respuesta(404, { error: 'no existe' })
      remoto.delete(id)
      return respuesta(204, null)
    }
  }
  throw new Error(`petición inesperada ${metodo} ${u.href}`)
}

const { cargar, guardarSesion, borrarSesion, sincronizar, estado, desconectar, actualizarSesion } = await import('../src/sesiones.js')

const doc = (id, extra = {}) => ({
  v: 1,
  id,
  inicio: '2026-12-27T10:00:00.000Z',
  adiccion: 'tabaco',
  intensidadAntes: 7,
  intensidadDespues: 3,
  pasos: { r: 'reconozco', a: 'permito', i: 'investigo', n: 'me cuido' },
  plan: 'beber agua',
  duracionSeg: 180,
  ...extra,
})

test('guardar sin conexión deja la sesión pendiente y al volver se sube', async () => {
  await cargar({ inicial: true })
  assert.equal(estado.conectado, true)
  assert.equal(estado.sesiones.length, 0)
  assert.equal(estado.codigoError, '')

  caido = true
  const res = await guardarSesion(doc('s1'))
  assert.equal(res.destino, 'pendiente')
  assert.equal(estado.porSubir, 1)
  assert.equal(estado.sesiones.length, 1)
  assert.equal(remoto.size, 0)

  caido = false
  await cargar({ inicial: true })
  assert.equal(estado.porSubir, 0)
  assert.equal(remoto.size, 1)
  assert.equal(remoto.get('s1').body.pasos.n, 'me cuido')
  assert.equal(estado.sesiones.length, 1)
})

test('un documento remoto nuevo se descarga y un segundo listado no lo vuelve a pedir', async () => {
  remoto.set('s2', { body: doc('s2', { inicio: '2026-12-27T12:00:00.000Z', adiccion: 'comida' }), etag: '"otro"' })
  peticionesDoc = 0
  await sincronizar()
  assert.equal(estado.sesiones.length, 2)
  assert.equal(estado.sesiones[0].id, 's2')
  assert.equal(peticionesDoc, 1)

  peticionesDoc = 0
  await sincronizar()
  await cargar({ inicial: true })
  assert.equal(peticionesDoc, 0, 'con el mismo ETag no se vuelve a bajar')
  assert.equal(estado.sesiones.length, 2)
})

test('borrar quita la sesión en remoto y en local', async () => {
  const res = await borrarSesion('s1')
  assert.equal(res.pendiente, false)
  assert.equal(remoto.has('s1'), false)
  assert.equal(estado.sesiones.some((s) => s.id === 's1'), false)
})

test('si el borrado falla queda anotado y se reintenta al sincronizar', async () => {
  caido = true
  const res = await borrarSesion('s2')
  assert.equal(res.pendiente, true)
  assert.equal(estado.sesiones.some((s) => s.id === 's2'), false)
  caido = false
  await sincronizar()
  assert.equal(remoto.has('s2'), false)
  assert.deepEqual(JSON.parse(localStorage.getItem('rain:borrar')), [])
  assert.equal(estado.sesiones.length, 0)
})

test('desconectar conserva las sesiones marcadas para subir y no pierde nada', async () => {
  await guardarSesion(doc('s3'))
  await sincronizar()
  assert.equal(estado.sesiones.length, 1)
  const conConsejo = reactive({ ...doc('s3'), consejoIA: { texto: 'Descansa un poco', modelo: 'm', proveedor: 'gratis', fecha: '2026-12-27T13:00:00.000Z' } })
  const rAct = await actualizarSesion(conConsejo)
  assert.equal(rAct.destino, 'remoto')
  assert.equal(remoto.get('s3').body.consejoIA.texto, 'Descansa un poco')
  assert.equal(estado.sesiones.find((s) => s.id === 's3').consejoIA.texto, 'Descansa un poco')
  await desconectar()
  assert.equal(estado.conectado, false)
  assert.equal(estado.sesiones.length, 1)
  assert.equal(estado.porSubir, 1)
  assert.equal(JSON.parse(localStorage.getItem('rain:almacenes')).length, 0)
})
