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

const { construirMensajes, analizarSesion, guardarAjustesIA, cargarAjustesIA, ia, iaLista, codigoIA, POLLINATIONS_URL, RUTA_IA, contextoPrevio, configLimpia, listarModelos, segundosEspera, probarConexionIA, extraerTexto } = await import('../src/ia.js')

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

test('contextoPrevio ordena por fecha, salta sesiones sin consejo y limita a 5', () => {
  const sesiones = [
    { id: 'a', adiccion: 'tabaco', inicio: '2026-12-20', consejoIA: { texto: 'Viejo', fecha: '2026-12-20T10:00:00Z' } },
    { id: 'b', adiccion: 'comida', inicio: '2026-12-26' },
    { id: 'c', adiccion: 'comida', inicio: '2026-12-26', consejoIA: { texto: 'Reciente', fecha: '2026-12-26T12:00:00Z' } },
    { id: 'd', adiccion: 'alcohol', inicio: '2026-12-25', consejoIA: { texto: 'Medio', fecha: '2026-12-25T12:00:00Z' } },
    { id: 'e', adiccion: 'comida', inicio: '2026-12-24', consejoIA: { texto: 'x'.repeat(900), fecha: '2026-12-24T12:00:00Z' } },
    { id: 'f', adiccion: 'comida', inicio: '2026-12-23', consejoIA: { texto: 'otro', fecha: '2026-12-23T12:00:00Z' } },
    { id: 'g', adiccion: 'apego', inicio: '2026-12-22', consejoIA: { texto: 'último', fecha: '2026-12-22T12:00:00Z' } },
  ]
  const ctx = contextoPrevio(sesiones)
  assert.equal(ctx.length, 5)
  assert.equal(ctx[0].texto, 'Reciente')
  assert.equal(ctx[0].adiccion, 'comida')
  assert.equal(ctx[1].texto, 'Medio')
  assert.equal(ctx[2].texto.length, 700)
  assert.ok(ctx.every((x) => x.texto !== 'Viejo'))
  assert.deepEqual(contextoPrevio(null), [])
})

test('construirMensajes añade los análisis previos como contexto en ambos idiomas', () => {
  const ctx = [{ texto: 'Ayer te ayudó descansar', fecha: '2026-12-26', adiccion: 'comida' }]
  const es = construirMensajes(SESION, 'es', ctx)
  assert.match(es[0].content, /análisis previos/)
  assert.match(es[1].content, /Análisis previos guardados/)
  assert.match(es[1].content, /Ayer te ayudó descansar/)
  assert.match(es[1].content, /\(Comida\)/)
  const en = construirMensajes(SESION, 'en', ctx)
  assert.match(en[0].content, /previous analyses/)
  assert.match(en[1].content, /Previously saved analyses/)
  assert.match(en[1].content, /\(Food\)/)
})

test('el prompt incluye contexto de la app, su objetivo y el específico de cada adicción', () => {
  const areas = ['comida', 'tabaco', 'alcohol', 'marihuana', 'apego']
  for (const a of areas) {
    const es = construirMensajes({ ...SESION, adiccion: a }, 'es')[0].content
    assert.match(es, /Contexto de la aplicación RAIN/)
    assert.match(es, /Objetivo de la app y de tus consejos/)
    assert.match(es, new RegExp(`Contexto de ${a}:`))
    const en = construirMensajes({ ...SESION, adiccion: a }, 'en')[0].content
    assert.match(en, /RAIN app context/)
    assert.match(en, /Goal of the app and your advice/)
    assert.match(en, /context:/i)
  }
  const comida = construirMensajes({ ...SESION, adiccion: 'comida' }, 'es')[0].content
  const alcohol = construirMensajes({ ...SESION, adiccion: 'alcohol' }, 'es')[0].content
  assert.match(comida, /No fomentes dietas restrictivas/)
  assert.match(alcohol, /supervisión médica/)
  assert.notEqual(comida, alcohol)
  assert.match(construirMensajes({ ...SESION, adiccion: 'apego' }, 'es')[0].content, /016/)
  assert.match(construirMensajes({ ...SESION, adiccion: 'apego' }, 'en')[0].content, /016/)
})

test('configLimpia conserva el contexto y analizarSesion lo respeta', async () => {
  assert.equal(configLimpia({}).contexto, true)
  assert.equal(configLimpia({ contexto: false }).contexto, false)
  assert.equal(configLimpia({ contexto: true }).contexto, true)
  assert.equal(configLimpia({}).proveedor, 'gratis')
  assert.equal(configLimpia({ proveedor: 'openrouter', baseUrl: 'https://otra.example/v1' }).baseUrl, 'https://openrouter.ai/api/v1')
  const legacy = configLimpia({ proveedor: 'openai', baseUrl: 'https://opencode.ai/inference/go/openai/v1', modelo: 'x', clave: 'sk-vieja' })
  assert.equal(legacy.proveedor, 'gratis')
  assert.equal(legacy.clave, '')
  assert.equal(legacy.baseUrl, POLLINATIONS_URL)
  assert.equal(configLimpia({ proveedor: 'openai', baseUrl: 'https://openrouter.ai/api/v1', modelo: 'm', clave: 'k' }).proveedor, 'openrouter')
  assert.equal(configLimpia({ proveedor: 'openai', baseUrl: 'https://api.groq.com/openai/v1', modelo: 'm', clave: 'k' }).proveedor, 'groq')
  assert.equal(configLimpia({ proveedor: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', modelo: 'm', clave: 'k' }).proveedor, 'gemini')

  let body = null
  globalThis.fetch = async (url, opciones) => {
    body = JSON.parse(opciones.body)
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Consejo con contexto' } }] }), { status: 200 })
  }
  const ctx = [{ texto: 'Descansar te ayudó ayer', fecha: '2026-12-26', adiccion: 'comida' }]
  const conCtx = await analizarSesion(SESION, { proveedor: 'gratis', contexto: true }, 'es', ctx)
  assert.equal(conCtx.contextoUsado, 1)
  assert.match(body.messages[1].content, /Descansar te ayudó ayer/)
  const sinCtx = await analizarSesion(SESION, { proveedor: 'gratis', contexto: false }, 'es', ctx)
  assert.equal(sinCtx.contextoUsado, 0)
  assert.doesNotMatch(body.messages[1].content, /Descansar te ayudó ayer/)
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
  const cfg = { proveedor: 'openrouter', modelo: 'modelo-x', clave: 'sk-prueba' }
  assert.equal(iaLista(cfg), true)
  const res = await analizarSesion(SESION, cfg, 'es')
  assert.equal(llamada.url, 'https://openrouter.ai/api/v1/chat/completions')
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
    localStorage.removeItem('rain:ia-espera')
    globalThis.fetch = async () => new Response('{}', { status })
    await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), new RegExp(codigo))
    assert.equal(codigoIA(new Error(codigo)), codigo)
  }
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), { status: 200 })
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /vacio/)
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /red/)
})

test('el límite gratuito guarda la espera y no vuelve a llamar mientras dura', async () => {
  globalThis.localStorage = new Memoria()
  let llamadas = 0
  globalThis.fetch = async () => {
    llamadas += 1
    return new Response(
      JSON.stringify({ status: 402, error: { code: 'FREE_LIMIT', message: 'Free limit reached: 1 reply every 45 seconds per network. Retry after 12s' } }),
      { status: 402, headers: { 'Content-Type': 'application/json' } },
    )
  }
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /limite/)
  assert.equal(llamadas, 1)
  const espera = segundosEspera()
  assert.ok(espera >= 1 && espera <= 12, 'espera inesperada: ' + espera)
  await assert.rejects(() => analizarSesion(SESION, { proveedor: 'gratis' }, 'es'), /limite/)
  assert.equal(llamadas, 1, 'no debe llamar mientras está en espera')
  localStorage.removeItem('rain:ia-espera')
})

test('listarModelos consulta /models con la clave, deduplica y ordena', async () => {
  let url = ''
  let cabeceras = null
  globalThis.fetch = async (u, opciones = {}) => {
    url = u
    cabeceras = opciones.headers
    return new Response(JSON.stringify({ data: [{ id: 'zeta' }, { id: 'alpha' }, { id: 'alpha' }, {}] }), { status: 200 })
  }
  const cfg = { proveedor: 'openrouter', modelo: 'x', clave: 'clave-1' }
  const lista = await listarModelos(cfg)
  assert.equal(url, 'https://openrouter.ai/api/v1/models')
  assert.equal(cabeceras.Authorization, 'Bearer clave-1')
  assert.deepEqual(lista, ['alpha', 'zeta'])

  await listarModelos({ proveedor: 'groq', modelo: 'x', clave: 'clave-2' })
  assert.equal(url, 'https://api.groq.com/openai/v1/models')
  assert.equal(cabeceras.Authorization, 'Bearer clave-2')

  globalThis.fetch = async () => new Response('{}', { status: 401 })
  await assert.rejects(() => listarModelos(cfg), /clave/)
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [] }), { status: 200 })
  await assert.rejects(() => listarModelos(cfg), /modelos/)
  globalThis.fetch = async () => new Response(JSON.stringify({ models: ['b', 'a'] }), { status: 200 })
  assert.deepEqual(await listarModelos(cfg), ['a', 'b'])
})

test('probarConexionIA prueba el proveedor y reintenta sin parámetros opcionales si el modelo los rechaza', async () => {
  globalThis.localStorage = new Memoria()
  const llamadas = []
  globalThis.fetch = async (url, opciones = {}) => {
    llamadas.push({ url, auth: opciones.headers?.Authorization, body: JSON.parse(opciones.body) })
    if (llamadas.length === 1) {
      return new Response(
        JSON.stringify({ error: { message: "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead." } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify({ model: 'modelo-x', choices: [{ message: { content: 'Conexión correcta' } }] }), { status: 200 })
  }
  const cfg = { proveedor: 'openrouter', modelo: 'modelo-x', clave: 'clave-1' }
  const res = await probarConexionIA(cfg, 'es')
  assert.equal(res.texto, 'Conexión correcta')
  assert.equal(llamadas.length, 2)
  assert.equal(llamadas[0].url, 'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(llamadas[0].auth, 'Bearer clave-1')
  assert.equal(llamadas[0].body.max_tokens, 120)
  assert.equal(llamadas[1].body.max_tokens, undefined)
  assert.equal(llamadas[1].body.temperature, undefined)
  assert.equal(llamadas[1].body.model, 'modelo-x')

  // Un 400 de verdad conserva el mensaje del proveedor como detalle.
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { message: 'modelo inexistente' } }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  try {
    await probarConexionIA(cfg, 'es')
    assert.fail('debería fallar')
  } catch (e) {
    assert.equal(e.message, 'config')
    assert.match(e.detalle, /modelo inexistente/)
  }

  // Un 200 con error dentro del JSON también se detecta.
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { message: 'Cuota agotada' } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  try {
    await probarConexionIA(cfg, 'es')
    assert.fail('debería fallar')
  } catch (e) {
    assert.equal(e.message, 'servidor')
    assert.match(e.detalle, /Cuota agotada/)
  }

  // Si el modelo solo devuelve reasoning_content, se usa como texto.
  assert.equal(extraerTexto({ choices: [{ message: { content: null, reasoning_content: 'Piensa y responde' } }] }), 'Piensa y responde')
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
  const res = await guardarAjustesIA({ proveedor: 'openrouter', modelo: 'modelo-x', clave: 'sk-secreta', contexto: false })
  assert.equal(res.destino, 'remoto')
  assert.equal(urlPut, HREF + RUTA_IA)
  assert.equal(cuerpoPut.clave, 'sk-secreta')
  assert.equal(cuerpoPut.proveedor, 'openrouter')
  assert.equal(cuerpoPut.baseUrl, 'https://openrouter.ai/api/v1')
  assert.equal(cuerpoPut.contexto, false)
  const local = JSON.parse(localStorage.getItem('rain:ia'))
  assert.equal(local.clave, 'sk-secreta')
  assert.equal(local.contexto, false)
  assert.equal(ia.estado, 'remoto')
  assert.equal(localStorage.getItem('rain:ia-pendiente'), null)
})

test('si falla la subida queda pendiente y se reintenta al cargar; lo remoto manda', async () => {
  globalThis.localStorage = new Memoria()
  conCuenta()
  ia.estado = ''
  ia.codigoError = ''
  globalThis.fetch = async () => new Response('{}', { status: 500 })
  const res = await guardarAjustesIA({ proveedor: 'openrouter', modelo: 'modelo-x', clave: 'sk-local' })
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
    return new Response(JSON.stringify({ v: 1, proveedor: 'groq', modelo: 'remoto-1', clave: 'sk-remota' }), { status: 200 })
  }
  await cargarAjustesIA({ forzar: true })
  assert.equal(leido, HREF + RUTA_IA)
  assert.equal(ia.proveedor, 'groq')
  assert.equal(ia.baseUrl, 'https://api.groq.com/openai/v1')
  assert.equal(ia.clave, 'sk-remota')
  assert.equal(ia.modelo, 'remoto-1')
  assert.equal(JSON.parse(localStorage.getItem('rain:ia')).clave, 'sk-remota')
})
