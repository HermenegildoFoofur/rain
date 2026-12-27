import { reactive } from 'vue'

// ------------------------------------------------------------------ constantes
const PENDIENTE = 'rain:pendiente'
const CUENTAS = 'rain:almacenes'
const ACTIVA = 'rain:activa'
const CARPETA = 'rain'
const SUB = 'rain/registros/'

export const auth = reactive({ procesando: false, codigoError: '' })

// ------------------------------------------------------------------ utilidades
export function baseApp() {
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/'
  try {
    return new URL(base, location.origin).href
  } catch (e) {
    return base
  }
}

export function b64url(datos) {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function parsearDireccion(entrada) {
  const texto = String(entrada || '').trim()
  const m = texto.match(/^([^@\s/]+)@([A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d+)?)$/)
  if (!m) throw new Error('formatoDireccion')
  const usuario = m[1]
  const host = m[2].toLowerCase()
  if (!host.includes('.') && !host.includes(':') && host !== 'localhost') throw new Error('formatoDireccion')
  return { usuario, host, direccion: `${usuario}@${host}` }
}

// El endpoint de token se deriva del de autorización: /oauth/<usuario> → /oauth/token
// (conservando el prefijo si el servidor está montado bajo una ruta).
export function urlToken(authUrl) {
  let u
  try {
    u = new URL(authUrl)
  } catch (e) {
    throw new Error('estado')
  }
  const ruta = u.pathname.replace(/\/+$/, '')
  if (/\/oauth\/[^/]+$/.test(ruta)) {
    u.pathname = ruta.replace(/\/oauth\/[^/]+$/, '/oauth/token')
  } else if (/\/oauth$/.test(ruta)) {
    u.pathname = ruta + '/token'
  } else {
    throw new Error('estado')
  }
  u.search = ''
  u.hash = ''
  return u.toString()
}

async function retoDe(verifier) {
  const datos = new TextEncoder().encode(verifier)
  const hash = await crypto.subtle.digest('SHA-256', datos)
  return b64url(hash)
}

function leerJSON(clave, porDefecto) {
  try {
    const v = JSON.parse(localStorage.getItem(clave) || 'null')
    return v == null ? porDefecto : v
  } catch (e) {
    return porDefecto
  }
}

function escribirJSON(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor))
  } catch (e) { /* sin almacenamiento */ }
}

function limpiarUrl() {
  try {
    history.replaceState({}, '', location.pathname)
  } catch (e) { /* nada */ }
}

// ------------------------------------------------------------------ peticiones
export async function pedir(url, opciones = {}, ms = 12000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { ...opciones, signal: ctrl.signal })
  } catch (e) {
    throw new Error('red')
  } finally {
    clearTimeout(t)
  }
}

// ------------------------------------------------------------------ cuentas
export function listarAlmacenes() {
  const l = leerJSON(CUENTAS, [])
  return Array.isArray(l) ? l.filter((a) => a && typeof a === 'object' && a.href) : []
}

export function almacenActivo() {
  const lista = listarAlmacenes()
  let href = ''
  try {
    href = localStorage.getItem(ACTIVA) || ''
  } catch (e) { /* nada */ }
  return lista.find((a) => a.href === href) || lista[0] || null
}

export function guardarAlmacen(registro) {
  // Reautorizar la misma cuenta sustituye su entrada; otra cuenta se añade.
  const lista = listarAlmacenes().filter((a) => a.href !== registro.href)
  lista.push(registro)
  escribirJSON(CUENTAS, lista)
  try {
    localStorage.setItem(ACTIVA, registro.href)
  } catch (e) { /* nada */ }
}

export function desconectarActivo() {
  const activo = almacenActivo()
  if (!activo) return
  const lista = listarAlmacenes().filter((a) => a.href !== activo.href)
  escribirJSON(CUENTAS, lista)
  try {
    localStorage.setItem(ACTIVA, lista[0]?.href || '')
  } catch (e) { /* nada */ }
}

export function configurado() {
  const a = almacenActivo()
  return Boolean(a && a.token && a.href)
}

export function urlServidor(almacen) {
  try {
    return new URL(almacen.href).origin + '/'
  } catch (e) {
    return ''
  }
}

// ------------------------------------------------------------------ descubrimiento
export async function descubrir(entrada) {
  const { usuario, host, direccion } = parsearDireccion(entrada)
  const url = `https://${host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${usuario}@${host}`)}`
  const r = await pedir(url, { headers: { Accept: 'application/jrd+json, application/json' } }, 12000)
  if (!r.ok) throw new Error('descubrimiento')
  let j
  try {
    j = await r.json()
  } catch (e) {
    throw new Error('formato')
  }
  const links = Array.isArray(j?.links) ? j.links : []
  const link = links.find((l) => String(l?.rel || '').toLowerCase() === 'remotestorage')
  if (!link) throw new Error('descubrimiento')
  const props = link.properties || {}
  const auth = props['auth-endpoint'] || props['http://tools.ietf.org/html/rfc6749#section-4.2']
  let href = String(link.href || '').trim()
  if (!href || !auth) throw new Error('descubrimiento')
  if (!href.endsWith('/')) href += '/'
  return { usuario, host, direccion, href, auth: String(auth) }
}

// ------------------------------------------------------------------ permiso PKCE
export async function iniciarConexion(entrada) {
  auth.codigoError = ''
  auth.procesando = true
  try {
    const desc = await descubrir(entrada)
    const base = baseApp()
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)))
    const challenge = await retoDe(verifier)
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)))
    const u = new URL(desc.auth)
    u.searchParams.set('client_id', base)
    u.searchParams.set('redirect_uri', base)
    u.searchParams.set('scope', `${CARPETA}:rw`)
    u.searchParams.set('response_type', 'code')
    u.searchParams.set('state', state)
    u.searchParams.set('code_challenge', challenge)
    u.searchParams.set('code_challenge_method', 'S256')
    const pendiente = {
      dir: desc.direccion,
      usuario: desc.usuario,
      host: desc.host,
      href: desc.href,
      auth: desc.auth,
      verifier,
      state,
      authorize: u.toString(),
    }
    escribirJSON(PENDIENTE, pendiente)
    auth.procesando = false
    return pendiente
  } catch (e) {
    auth.procesando = false
    auth.codigoError = codigoValido(e)
    throw e
  }
}

function codigoValido(e) {
  const c = String(e?.message || '')
  return ['formatoDireccion', 'red', 'servidor', 'formato', 'permiso', 'estado', 'descubrimiento'].includes(c) ? c : 'desconocido'
}

// Procesa la vuelta del permiso (?code=&state=). Se llama después de montar la
// app para que un fallo o una espera larga nunca dejen la página en blanco.
export async function procesarRetorno() {
  let p
  try {
    p = new URLSearchParams(location.search)
  } catch (e) {
    return { ok: false, motivo: null }
  }
  const code = p.get('code')
  const error = p.get('error')
  if (!code && !error) return { ok: false, motivo: null }

  const pend = leerJSON(PENDIENTE, null)
  const state = p.get('state')
  const rsUser = p.get('rs_user')
  limpiarUrl()

  if (error) {
    auth.codigoError = error === 'access_denied' ? 'cancelado' : 'permiso'
    return { ok: false, motivo: 'cancelado' }
  }
  if (!pend || !state || state !== pend.state) {
    auth.codigoError = 'estado'
    return { ok: false, motivo: 'estado' }
  }

  auth.procesando = true
  auth.codigoError = ''
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: baseApp(),
      redirect_uri: baseApp(),
      code_verifier: pend.verifier,
    })
    const r = await pedir(
      urlToken(pend.auth),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body,
      },
      15000,
    )
    if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? 'permiso' : 'servidor')
    let data
    try {
      data = await r.json()
    } catch (e) {
      throw new Error('formato')
    }
    if (!data?.access_token) throw new Error('permiso')
    if (data.scope) {
      const partes = String(data.scope).split(/\s+/).filter(Boolean)
      if (partes.some((s) => !/^rain:(r|rw)$/.test(s))) throw new Error('permiso')
    }
    if (data.access_token) {
      const cuenta = {
        usuario: pend.usuario,
        host: pend.host,
        direccion: pend.dir,
        href: pend.href,
        auth: pend.auth,
        token: data.access_token,
        rs_user: rsUser || data.rs_user || null,
        creado: new Date().toISOString(),
      }
      guardarAlmacen(cuenta)
      try {
        localStorage.removeItem(PENDIENTE)
      } catch (e) { /* nada */ }
      const prueba = await probarAlmacen(cuenta)
      if (!prueba.ok) {
        desconectarActivo()
        throw new Error('servidor')
      }
    } else {
      throw new Error('permiso')
    }
    return { ok: true }
  } catch (e) {
    auth.codigoError = codigoValido(e)
    return { ok: false, motivo: auth.codigoError }
  } finally {
    auth.procesando = false
  }
}

// ------------------------------------------------------------------ documentos
function cabeceras(almacen, extra = {}) {
  return { Authorization: `Bearer ${almacen.token}`, ...extra }
}

function rutaDe(id) {
  return `${SUB}${encodeURIComponent(id)}.json`
}

export function estadoDeError(r) {
  if (r.status === 401 || r.status === 403) return new Error('permiso')
  return new Error('servidor')
}

// Comprueba que el almacén responde de verdad tras conceder el permiso.
export async function probarAlmacen(almacen) {
  try {
    const r = await pedir(almacen.href + SUB, { headers: cabeceras(almacen, { Accept: 'application/ld+json' }) }, 12000)
    if (r.ok || r.status === 404) return { ok: true }
    return { ok: false }
  } catch (e) {
    return { ok: false }
  }
}

// ------------------------------------------------------------------ documentos sueltos
function rutaDeDoc(ruta) {
  return String(ruta || '').replace(/^\/+/, '').replace(/\/{2,}/g, '/')
}

export async function leerDoc(almacen, ruta) {
  const r = await pedir(almacen.href + rutaDeDoc(ruta), {
    headers: cabeceras(almacen, { Accept: 'application/json' }),
  })
  if (r.status === 404) return null
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok) throw new Error('servidor')
  try {
    return await r.json()
  } catch (e) {
    throw new Error('formato')
  }
}

export async function escribirDoc(almacen, ruta, doc) {
  const r = await pedir(almacen.href + rutaDeDoc(ruta), {
    method: 'PUT',
    headers: cabeceras(almacen, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(doc),
  })
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok && r.status !== 304) throw new Error('servidor')
  return true
}

// Devuelve { id: etag }. Un 404 en la carpeta es un almacén vacío, no un fallo.
export async function listarRegistros(almacen) {
  const r = await pedir(almacen.href + SUB, {
    headers: cabeceras(almacen, { Accept: 'application/ld+json' }),
  })
  if (r.status === 404) return {}
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok) throw new Error('servidor')
  let j
  try {
    j = await r.json()
  } catch (e) {
    throw new Error('formato')
  }
  const items = j && typeof j === 'object' && j.items && typeof j.items === 'object' ? j.items : (j && typeof j === 'object' ? j : {})
  const salida = {}
  for (const [clave, meta] of Object.entries(items)) {
    if (!clave.endsWith('.json')) continue
    if (!meta || typeof meta !== 'object') continue
    const id = clave.slice(0, -'.json'.length)
    if (!id || id.includes('/')) continue
    let etag = null
    for (const k of Object.keys(meta)) {
      if (k.toLowerCase() === 'etag') etag = meta[k]
    }
    salida[id] = etag || null
  }
  return salida
}

export async function leerRegistro(almacen, id) {
  const r = await pedir(almacen.href + rutaDe(id), {
    headers: cabeceras(almacen, { Accept: 'application/json' }),
  })
  if (r.status === 404) return null
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok) throw new Error('servidor')
  try {
    return await r.json()
  } catch (e) {
    throw new Error('formato')
  }
}

// Un 304 significa que el recurso ya tiene ese contenido: es un guardado bueno.
export async function escribirRegistro(almacen, doc) {
  const r = await pedir(almacen.href + rutaDe(doc.id), {
    method: 'PUT',
    headers: cabeceras(almacen, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(doc),
  })
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok && r.status !== 304) throw new Error('servidor')
  return (r.headers && typeof r.headers.get === 'function' ? r.headers.get('ETag') : null) || null
}

export async function borrarRegistro(almacen, id) {
  const r = await pedir(almacen.href + rutaDe(id), {
    method: 'DELETE',
    headers: cabeceras(almacen),
  })
  if (r.status === 401 || r.status === 403) throw new Error('permiso')
  if (!r.ok && r.status !== 404) throw new Error('servidor')
  return true
}
