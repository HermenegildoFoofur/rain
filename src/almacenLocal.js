// Copia local de las sesiones y cola de subida. En el navegador usa IndexedDB;
// donde no existe (pruebas, navegadores antiguos) cae a localStorage o memoria.

const DB = 'rain-local'
const STORE = 'registros'
const CLAVE_FALLBACK = 'rain:local-registros'

let dbPromesa = null
let memoria = {}

function idbDisponible() {
  return typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.open === 'function'
}

function abrir() {
  if (!idbDisponible()) return Promise.resolve(null)
  if (dbPromesa) return dbPromesa
  dbPromesa = new Promise((resolve) => {
    let req
    try {
      req = indexedDB.open(DB, 1)
    } catch (e) {
      resolve(null)
      return
    }
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
    req.onblocked = () => resolve(null)
  })
  return dbPromesa
}

function tieneLS() {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null
  } catch (e) {
    return false
  }
}

function leerFallback() {
  if (!tieneLS()) return { ...memoria }
  try {
    const j = JSON.parse(localStorage.getItem(CLAVE_FALLBACK) || '{}')
    return j && typeof j === 'object' ? j : {}
  } catch (e) {
    return {}
  }
}

function escribirFallback(mapa) {
  if (!tieneLS()) {
    memoria = mapa
    return
  }
  try {
    localStorage.setItem(CLAVE_FALLBACK, JSON.stringify(mapa))
  } catch (e) { /* cuota llena: se queda en memoria */ }
}

export async function todosLosRegistros() {
  const db = await abrir()
  if (!db) return Object.values(leerFallback())
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll()
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : [])
      req.onerror = () => resolve([])
    } catch (e) {
      resolve(Object.values(leerFallback()))
    }
  })
}

export async function guardarRegistro(registro) {
  const db = await abrir()
  if (!db) {
    const m = leerFallback()
    m[registro.id] = registro
    escribirFallback(m)
    return registro
  }
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(registro)
      tx.oncomplete = () => resolve(registro)
      tx.onerror = () => reject(tx.error || new Error('idb'))
    } catch (e) {
      reject(e)
    }
  })
}

export async function eliminarRegistro(id) {
  const db = await abrir()
  if (!db) {
    const m = leerFallback()
    delete m[id]
    escribirFallback(m)
    return
  }
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error || new Error('idb'))
    } catch (e) {
      reject(e)
    }
  })
}

export async function limpiarCache() {
  const todos = await todosLosRegistros()
  let n = 0
  for (const reg of todos) {
    if (reg && !reg.pendiente) {
      await eliminarRegistro(reg.id)
      n++
    }
  }
  return n
}

export async function marcarTodosPendientes() {
  const todos = await todosLosRegistros()
  for (const reg of todos) {
    if (!reg) continue
    await guardarRegistro({ ...reg, pendiente: true, etag: null })
  }
  return todos.length
}
