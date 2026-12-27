import { reactive } from 'vue'
import * as rs from './rs.js'
import * as local from './almacenLocal.js'

export const estado = reactive({
  sesiones: [],
  pendientes: [],
  cargando: true,
  listo: false,
  sincronizando: false,
  recargando: false,
  conectado: false,
  cuenta: '',
  codigoError: '',
  porSubir: 0,
  ultimaSync: null,
})

const CLAVE_BORRAR = 'rain:borrar'
let mapa = new Map()
let iniciado = false

export function docValido(doc) {
  return Boolean(
    doc &&
      typeof doc === 'object' &&
      typeof doc.id === 'string' &&
      doc.id &&
      typeof doc.inicio === 'string' &&
      doc.inicio &&
      typeof doc.adiccion === 'string' &&
      doc.adiccion &&
      doc.pasos &&
      typeof doc.pasos === 'object',
  )
}

function codigoDe(e) {
  const c = String(e?.message || '')
  return ['red', 'permiso', 'servidor', 'formato', 'estado'].includes(c) ? c : 'desconocido'
}

function leerBorrados() {
  try {
    const j = JSON.parse(localStorage.getItem(CLAVE_BORRAR) || '[]')
    return Array.isArray(j) ? j : []
  } catch (e) {
    return []
  }
}

function guardarBorrados(lista) {
  try {
    localStorage.setItem(CLAVE_BORRAR, JSON.stringify(lista))
  } catch (e) { /* nada */ }
}

function anotarBorrado(id) {
  const l = leerBorrados()
  if (!l.includes(id)) {
    l.push(id)
    guardarBorrados(l)
  }
}

function quitarBorrado(id) {
  guardarBorrados(leerBorrados().filter((x) => x !== id))
}

export function nuevoId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch (e) { /* siguiente */ }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function actualizarCuenta() {
  const a = rs.almacenActivo()
  estado.conectado = Boolean(a && a.token)
  estado.cuenta = a ? `${a.usuario}@${a.host}` : ''
  return estado.conectado ? a : null
}

function publicar() {
  const docs = [...mapa.values()]
    .filter((r) => r && docValido(r.doc))
    .map((r) => r.doc)
    .sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)))
  estado.sesiones = docs
  estado.pendientes = [...mapa.values()].filter((r) => r && r.pendiente && docValido(r.doc)).map((r) => r.id)
  estado.porSubir = estado.pendientes.length
}

async function recargarMapaLocal() {
  const regs = await local.todosLosRegistros()
  mapa = new Map(regs.filter((r) => r && docValido(r.doc)).map((r) => [r.id, r]))
  publicar()
}

async function sincronizarRemoto(almacen) {
  let fallo = null

  // 1) Borrados pendientes de otras sesiones.
  for (const id of [...leerBorrados()]) {
    try {
      await rs.borrarRegistro(almacen, id)
      quitarBorrado(id)
    } catch (e) {
      const c = codigoDe(e)
      if (c === 'permiso') throw e
      if (!fallo) fallo = e
    }
  }
  const borrados = new Set(leerBorrados())

  // 2) Listado remoto: solo se descarga lo que cambió de ETag.
  const listing = await rs.listarRegistros(almacen)
  const idsRemotos = new Set(Object.keys(listing))

  for (const id of idsRemotos) {
    if (borrados.has(id)) continue
    const etag = listing[id]
    const localReg = mapa.get(id)
    if (localReg && localReg.pendiente) continue
    if (localReg && localReg.etag && localReg.etag === etag && docValido(localReg.doc)) continue
    try {
      const doc = await rs.leerRegistro(almacen, id)
      if (!doc || !docValido(doc)) continue
      const reg = { id, doc, etag: etag || null, pendiente: false, origen: 'remoto', actualizado: Date.now() }
      await local.guardarRegistro(reg)
      mapa.set(id, reg)
    } catch (e) {
      const c = codigoDe(e)
      if (c === 'permiso') throw e
      if (!fallo) fallo = e
    }
  }

  // 3) Lo que ya no está en el almacén y no está pendiente de subir, se va.
  for (const [id, reg] of [...mapa.entries()]) {
    if (!idsRemotos.has(id) && !reg.pendiente) {
      mapa.delete(id)
      await local.eliminarRegistro(id)
    }
  }

  // 4) Subir la cola pendiente (incluye lo creado sin conexión).
  for (const [id, reg] of [...mapa.entries()]) {
    if (!reg.pendiente) continue
    if (!docValido(reg.doc)) continue
    try {
      const etag = await rs.escribirRegistro(almacen, reg.doc)
      const nuevo = { ...reg, pendiente: false, origen: 'remoto', etag: etag || reg.etag || null, actualizado: Date.now() }
      await local.guardarRegistro(nuevo)
      mapa.set(id, nuevo)
    } catch (e) {
      const c = codigoDe(e)
      if (c === 'permiso') {
        fallo = e
        break
      }
      if (!fallo) fallo = e
    }
  }

  publicar()
  if (fallo) throw fallo
}

export async function cargar({ inicial = false, recargar = false } = {}) {
  if (inicial) estado.cargando = true
  estado.codigoError = ''
  const almacen = actualizarCuenta()
  try {
    if (recargar) await local.limpiarCache()
    await recargarMapaLocal()
    if (almacen) {
      await sincronizarRemoto(almacen)
      estado.ultimaSync = new Date().toISOString()
    }
  } catch (e) {
    estado.codigoError = codigoDe(e)
  } finally {
    publicar()
    estado.cargando = false
    estado.listo = true
  }
}

export async function sincronizar({ recargar = false } = {}) {
  const almacen = actualizarCuenta()
  if (!almacen) return
  if (estado.sincronizando || estado.recargando) return
  if (recargar) estado.recargando = true
  else estado.sincronizando = true
  estado.codigoError = ''
  try {
    if (recargar) await local.limpiarCache()
    await recargarMapaLocal()
    await sincronizarRemoto(almacen)
    estado.ultimaSync = new Date().toISOString()
  } catch (e) {
    estado.codigoError = codigoDe(e)
  } finally {
    estado.sincronizando = false
    estado.recargando = false
    publicar()
  }
}

export async function guardarSesion(doc) {
  const registro = { id: doc.id, doc, etag: null, pendiente: true, origen: 'local', actualizado: Date.now() }
  await local.guardarRegistro(registro)
  mapa.set(doc.id, registro)
  publicar()
  const almacen = actualizarCuenta()
  if (!almacen) return { destino: 'local' }
  try {
    const etag = await rs.escribirRegistro(almacen, doc)
    const nuevo = { ...registro, pendiente: false, origen: 'remoto', etag: etag || null, actualizado: Date.now() }
    await local.guardarRegistro(nuevo)
    mapa.set(doc.id, nuevo)
    publicar()
    estado.ultimaSync = new Date().toISOString()
    return { destino: 'remoto' }
  } catch (e) {
    estado.codigoError = codigoDe(e)
    return { destino: 'pendiente' }
  }
}

// Guarda una sesión existente modificada (por ejemplo, al añadirle un consejo
// de la IA). Mantiene la cola de pendientes si no hay conexión.
export async function actualizarSesion(doc) {
  let plano
  try {
    plano = JSON.parse(JSON.stringify(doc))
  } catch (e) {
    throw new Error('formato')
  }
  if (!docValido(plano)) throw new Error('formato')
  const previo = mapa.get(plano.id)
  const registro = { id: plano.id, doc: plano, etag: previo?.etag || null, pendiente: true, origen: previo?.origen || 'local', actualizado: Date.now() }
  await local.guardarRegistro(registro)
  mapa.set(plano.id, registro)
  publicar()
  const almacen = actualizarCuenta()
  if (!almacen) return { destino: 'local' }
  try {
    const etag = await rs.escribirRegistro(almacen, plano)
    const nuevo = { ...registro, pendiente: false, origen: 'remoto', etag: etag || registro.etag || null, actualizado: Date.now() }
    await local.guardarRegistro(nuevo)
    mapa.set(plano.id, nuevo)
    publicar()
    estado.ultimaSync = new Date().toISOString()
    return { destino: 'remoto' }
  } catch (e) {
    estado.codigoError = codigoDe(e)
    return { destino: 'pendiente' }
  }
}

export async function borrarSesion(id) {
  const almacen = actualizarCuenta()
  mapa.delete(id)
  await local.eliminarRegistro(id)
  publicar()
  if (!almacen) return { ok: true, pendiente: false }
  try {
    await rs.borrarRegistro(almacen, id)
    return { ok: true, pendiente: false }
  } catch (e) {
    anotarBorrado(id)
    estado.codigoError = codigoDe(e)
    return { ok: true, pendiente: true, codigo: codigoDe(e) }
  }
}

export async function desconectar() {
  const almacen = actualizarCuenta()
  if (almacen) rs.desconectarActivo()
  await local.marcarTodosPendientes()
  for (const [id, reg] of [...mapa.entries()]) {
    mapa.set(id, { ...reg, pendiente: true, etag: null })
  }
  estado.ultimaSync = null
  estado.codigoError = ''
  actualizarCuenta()
  publicar()
}

export async function iniciar() {
  if (!iniciado) {
    iniciado = true
    try {
      window.addEventListener('online', () => {
        if (estado.conectado && estado.porSubir > 0) sincronizar()
      })
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && estado.conectado && estado.porSubir > 0) sincronizar()
      })
    } catch (e) { /* sin window */ }
  }
  await cargar({ inicial: true })
}
