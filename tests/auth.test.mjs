import test from 'node:test'
import assert from 'node:assert/strict'

// localStorage en memoria para probar los módulos fuera del navegador.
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

const { iniciarConexion, procesarRetorno, listarAlmacenes, almacenActivo, auth } = await import('../src/rs.js')

const WEBFINGER = {
  links: [
    {
      rel: 'remotestorage',
      href: 'https://rs.ejemplo.org/storage/prueba/',
      properties: {
        'http://tools.ietf.org/html/rfc6749#section-4.2': 'https://rs.ejemplo.org/oauth/prueba',
      },
    },
  ],
}

test('iniciarConexion hace discovery, guarda PKCE y devuelve la URL de permiso', async () => {
  const llamadas = []
  globalThis.location = { origin: 'https://app.ejemplo.org', search: '', pathname: '/rain/' }
  globalThis.fetch = async (url) => {
    llamadas.push(String(url))
    return new Response(JSON.stringify(WEBFINGER), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  const pend = await iniciarConexion('prueba@rs.ejemplo.org')
  assert.match(llamadas[0], /^https:\/\/rs\.ejemplo\.org\/\.well-known\/webfinger\?resource=acct%3Aprueba%40rs\.ejemplo\.org$/)
  const u = new URL(pend.authorize)
  assert.equal(u.origin + u.pathname, 'https://rs.ejemplo.org/oauth/prueba')
  assert.equal(u.searchParams.get('response_type'), 'code')
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(u.searchParams.get('scope'), 'rain:rw')
  assert.equal(u.searchParams.get('client_id'), 'https://app.ejemplo.org/')
  assert.equal(u.searchParams.get('redirect_uri'), 'https://app.ejemplo.org/')
  assert.ok((u.searchParams.get('code_challenge') || '').length >= 40)
  assert.ok((u.searchParams.get('state') || '').length >= 16)
  assert.equal(u.searchParams.has('code_verifier'), false)
  const guardado = JSON.parse(localStorage.getItem('rain:pendiente'))
  assert.equal(guardado.state, u.searchParams.get('state'))
  assert.ok(guardado.verifier.length >= 40)
  assert.equal(auth.procesando, false)
})

test('procesarRetorno canjea el código, guarda la cuenta activa y limpia la URL', async () => {
  const pend = JSON.parse(localStorage.getItem('rain:pendiente'))
  globalThis.location = {
    origin: 'https://app.ejemplo.org',
    pathname: '/rain/',
    search: `?code=codigo-123&state=${pend.state}&rs_user=prueba`,
  }
  let limpio = ''
  globalThis.history = {
    replaceState(_a, _b, url) {
      limpio = url
    },
  }
  let cuerpoCanje = null
  globalThis.fetch = async (url, opciones) => {
    if (url === 'https://rs.ejemplo.org/storage/prueba/rain/registros/') {
      assert.equal(opciones.headers.Authorization, 'Bearer token-abc')
      return new Response(JSON.stringify({ error: 'no existe' }), { status: 404 })
    }
    assert.equal(url, 'https://rs.ejemplo.org/oauth/token')
    assert.equal(opciones.method, 'POST')
    cuerpoCanje = new URLSearchParams(opciones.body)
    return new Response(JSON.stringify({ access_token: 'token-abc', scope: 'rain:rw', rs_user: 'prueba' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  const res = await procesarRetorno()
  assert.equal(res.ok, true)
  assert.equal(limpio, '/rain/')
  assert.equal(cuerpoCanje.get('grant_type'), 'authorization_code')
  assert.equal(cuerpoCanje.get('code'), 'codigo-123')
  assert.equal(cuerpoCanje.get('code_verifier'), pend.verifier)
  assert.equal(cuerpoCanje.get('client_id'), 'https://app.ejemplo.org/')
  assert.equal(cuerpoCanje.get('redirect_uri'), 'https://app.ejemplo.org/')
  const activo = almacenActivo()
  assert.equal(activo?.direccion, 'prueba@rs.ejemplo.org')
  assert.equal(activo?.token, 'token-abc')
  assert.equal(activo?.rs_user, 'prueba')
  assert.equal(activo?.href, 'https://rs.ejemplo.org/storage/prueba/')
  assert.equal(listarAlmacenes().length, 1)
  assert.equal(localStorage.getItem('rain:pendiente'), null)
})

test('reautorizar la misma cuenta sustituye la entrada, no la duplica', async () => {
  globalThis.location = { origin: 'https://app.ejemplo.org', search: '', pathname: '/rain/' }
  globalThis.fetch = async () => new Response(JSON.stringify(WEBFINGER), { status: 200 })
  const p1 = await iniciarConexion('prueba@rs.ejemplo.org')
  globalThis.fetch = async () => new Response(JSON.stringify({ access_token: 'token-nuevo', scope: 'rain:rw' }), { status: 200 })
  globalThis.location.search = `?code=otro&state=${p1.state}`
  const res = await procesarRetorno()
  assert.equal(res.ok, true)
  assert.equal(listarAlmacenes().length, 1)
  assert.equal(almacenActivo().token, 'token-nuevo')
})

test('un scope más amplio del pedido se rechaza', async () => {
  globalThis.location = { origin: 'https://app.ejemplo.org', search: '', pathname: '/rain/' }
  globalThis.fetch = async () => new Response(JSON.stringify(WEBFINGER), { status: 200 })
  const p = await iniciarConexion('prueba@rs.ejemplo.org')
  globalThis.fetch = async () => new Response(JSON.stringify({ access_token: 'x', scope: 'rain:rw *:rw' }), { status: 200 })
  globalThis.location.search = `?code=z&state=${p.state}`
  const res = await procesarRetorno()
  assert.equal(res.ok, false)
  assert.equal(res.motivo, 'permiso')
})
