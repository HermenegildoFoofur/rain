import test from 'node:test'
import assert from 'node:assert/strict'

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

const { construirMensajes, analizarSesion, guardarAjustesIA, cargarAjustesIA, ia, iaLista, codigoIA, POLLINATIONS_URL, RUTA_IA } = await import('../src/ia.js')

const SESION = {
  v: 1,
  id: 's-ia',
  inicio: '2026-12-27T10:00:00.000Z',
  adiccion: 'comida',
  intensidadAntes: 8,
  intensidadDespues: 5,
  pasos: { r: 'Noto hambre de consuelo', a: 'Dejo estar la ganas', i: 'Necesito descansar', n: 'Voy a beber agua y tumbarme' },
  plan: 'Una infusión y diez minutos de silencio',
}

const HREF = 'https://rs.ejemplo.org/storage/prueba/'

function conCuenta() {
  localStorage.setItem('rain:almacenes', JSON.stringify([{ usuario: 'prueba', host: 'rs.ejemplo.org', direccion: 'prueba@rs.ejemplo.org', href: HREF, auth: 'https://rs.ejemplo.org/oauth/prueba', token: 'tok' }]))
  localStorage.setItem('rain:activa', HREF)
}

test('construirMensajes incluye el área, las intensidades y los cuatro pasos en ambos idiomas', () => {
  const es = construirMensajes(SESION, 'es')
  assert.equal(es.length, 2)
  assert.match(es[0].content, /RAIN/)
  for (const trozo of ['Comida', 'Intensidad antes: 8/10', 'Reconocer', 'Noto hambre de consuelo', 'Próximo paso', 'Una infusión']) {
    assert.match(es[1].content, new RegExp(trozo))
  }
  const en = construirMensajes(SESION, 'en')
  assert.match(en[0].content, /RAIN technique/)
  for (const trozo of ['Food', 'Intensity before: 8/10', 'Recognize', 'Next step']) {
    assert.match(en[1].content, new RegExp(trozo))
  }
})

test('analizarSesion con el proveedor gratuito llama a Pollinations sin clave y limpia el texto', async () => {
  let llamada = null
  globalThis.fetch = async (url, opciones) => {
    llamada = { url, opciones, body: JSON.parse(opciones.body) }
    return new Response(JSON.stringify({ model: 'modelo-gratis', choices: [{ message: { content: '**Mira tu cansancio.**\n- Descansa.\n- Pregúntate qué necesitas.' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  const res = await analizarSesion(SESION, { proveedor: 'gratis' }, 'es')
  assert.equal(llamada.url, POLLINATIONS_URL)
  assert.equal(llamada.body.model, 'openai')
  assert.equal(llamada.opciones.headers.Authorization, undefined)
  assert.match(llamada.body.messages[1].content, /Noto hambre de consuelo/)
  assert.equal(res.texto, 'Mira tu cansancio.\n- Descansa.\n- Pregúntate qué necesitas.')
  assert.equal(res.proveedor, 'gratis')
  assert.equal(res.modelo, 'modelo-gratis')
})

test('analizarSesion con proveedor OpenAI-compatible envía la clave en Bearer y respeta URL y modelo', async () => {
  let llamada = null
  globalThis.fetch = async (url, opciones) => {
    llamada = { url, opciones, body: JSON.parse(opciones.body) }
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Consejo con clave' } }] }), { status: 200 })
  }
  const cfg = { proveedor: 'openai', baseUrl: 'https://api.ejemplo.org/v1/', modelo: 'modelo-x', clave: 'sk-prueba' }
  assert.equal(iaLista(cfg), true)
  const res = await analizarSesion(SESION, cfg, 'es')
  assert.equal(llamada.url, 'https://api.ejemplo.org/v1/chat/completions')
  assert.equal(llamada.body.model, 'modelo-x')
  assert.equal(llamada.opciones.headers.Authorization, 'Bearer sk-prueba')
  assert.equal(res.texto, 'Consejo con clave')
  assert.equal(res.modelo, 'modelo-x')
  assert.equal(iaLista({ ...cfg, clave: '' }), false)
  await assert.rejects(() => analizarSesion(SESION, { ...cfg, clave: '' }, 'es'), /config/)
})

test('analizarSesion traduce códigos HTTP de error y respuestas vacías', async () => {
  const pruebas = [
    [401, 'clave'],
    [429, 'limite'],
    [500, 'servidor'],
  ]
  for (const [status, codigo] of pruebas) {
    globalThis.fetch = async () => new Response('{}', { status })
    await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), new RegExp(codigo))
    assert.equal(codigoIA(new Error(codigo)), codigo)
  }
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), { status: 200 })
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /vacio/)
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /red/)
})

test('guardarAjustesIA guarda la clave en este dispositivo y en rain/ia.json del remoteStorage', async () => {
  globalThis.localStorage = new Memoria()
  conCuenta()
  ia.cargada = false
  ia.proveedor = 'gratis'
  ia.clave = ''
  let cuerpoPut = null
  let urlPut = ''
  globalThis.fetch = async (url, opciones = {}) => {
    if (opciones.method === 'PUT') {
      urlPut = url
      cuerpoPut = JSON.parse(opciones.body)
      return new Response(null, { status: 204, headers: { ETag: '"e1"' } })
    }
    throw new Error('petición inesperada ' + url)
  }
  const res = await guardarAjustesIA({ proveedor: 'openai', baseUrl: 'https://api.ejemplo.org/v1', modelo: 'modelo-x', clave: 'sk-secreta' })
  assert.equal(res.destino, 'remoto')
  assert.equal(urlPut, HREF + RUTA_IA)
  assert.equal(cuerpoPut.clave, 'sk-secreta')
  assert.equal(cuerpoPut.proveedor, 'openai')
  const local = JSON.parse(localStorage.getItem('rain:ia'))
  assert.equal(local.clave, 'sk-secreta')
  assert.equal(ia.estado, 'remoto')
  assert.equal(localStorage.getItem('rain:ia-pendiente'), null)
})

test('si falla la subida queda pendiente y se reintenta al cargar; lo remoto manda', async () => {
  globalThis.localStorage = new Memoria()
  conCuenta()
  ia.estado = ''
  ia.codigoError = ''
  globalThis.fetch = async () => new Response('{}', { status: 500 })
  const res = await guardarAjustesIA({ proveedor: 'openai', baseUrl: 'https://api.ejemplo.org/v1', modelo: 'modelo-x', clave: 'sk-local' })
  assert.equal(res.destino, 'pendiente')
  assert.equal(ia.estado, 'pendiente')
  assert.equal(localStorage.getItem('rain:ia-pendiente'), '1')

  // Al volver a cargar con red, el pendiente se sube.
  let put = null
  globalThis.fetch = async (url, opciones = {}) => {
    if (opciones.method === 'PUT') {
      put = JSON.parse(opciones.body)
      return new Response(null, { status: 204 })
    }
    throw new Error('no debería leer remoto habiendo pendiente: ' + url)
  }
  await cargarAjustesIA({ forzar: true })
  assert.equal(put.clave, 'sk-local')
  assert.equal(localStorage.getItem('rain:ia-pendiente'), null)
  assert.equal(ia.estado, 'remoto')

  // Sin pendientes, la configuración remota sustituye a la local.
  localStorage.setItem('rain:ia', JSON.stringify({ proveedor: 'gratis', clave: '' }))
  let leido = ''
  globalThis.fetch = async (url) => {
    leido = url
    return new Response(JSON.stringify({ v: 1, proveedor: 'openai', baseUrl: 'https://otro.ejemplo/v1', modelo: 'remoto-1', clave: 'sk-remota' }), { status: 200 })
  }
  await cargarAjustesIA({ forzar: true })
  assert.equal(leido, HREF + RUTA_IA)
  assert.equal(ia.clave, 'sk-remota')
  assert.equal(ia.modelo, 'remoto-1')
  assert.equal(JSON.parse(localStorage.getItem('rain:ia')).clave, 'sk-remota')
})
