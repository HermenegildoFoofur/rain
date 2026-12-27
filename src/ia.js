import { reactive } from 'vue'
import { almacenActivo, leerDoc, escribirDoc } from './rs.js'

// Ajustes de análisis con IA. La configuración (incluida la clave, si la hay)
// vive en localStorage como caché y en `rain/ia.json` del remoteStorage de la
// persona. Solo se envía la clave al proveedor elegido al pedir un análisis.
const CLAVE_LOCAL = 'rain:ia'
const CLAVE_PENDIENTE = 'rain:ia-pendiente'
export const RUTA_IA = 'rain/ia.json'
export const POLLINATIONS_URL = 'https://text.pollinations.ai/openai'

const BASE_POR_DEFECTO = 'https://api.openai.com/v1'
const MODELO_POR_DEFECTO = 'gpt-4o-mini'

export const ia = reactive({
  proveedor: 'gratis', // 'gratis' | 'openai'
  baseUrl: BASE_POR_DEFECTO,
  modelo: MODELO_POR_DEFECTO,
  clave: '',
  cargada: false,
  guardando: false,
  estado: '', // '' | 'remoto' | 'local' | 'pendiente'
  codigoError: '',
})

export function configLimpia(c = {}) {
  const proveedor = c && c.proveedor === 'openai' ? 'openai' : 'gratis'
  const baseUrl = c && typeof c.baseUrl === 'string' && c.baseUrl.trim() ? c.baseUrl.trim() : BASE_POR_DEFECTO
  const modelo = c && typeof c.modelo === 'string' && c.modelo.trim() ? c.modelo.trim() : MODELO_POR_DEFECTO
  const clave = c && typeof c.clave === 'string' ? c.clave.trim() : ''
  return { v: 1, proveedor, baseUrl, modelo, clave }
}

export function configActual() {
  return configLimpia(ia)
}

function guardarLocal(c) {
  try {
    localStorage.setItem(CLAVE_LOCAL, JSON.stringify(c))
  } catch (e) { /* sin almacenamiento */ }
}

function leerLocal() {
  try {
    const raw = localStorage.getItem(CLAVE_LOCAL)
    if (!raw) return null
    const c = JSON.parse(raw)
    return c && typeof c === 'object' ? configLimpia(c) : null
  } catch (e) {
    return null
  }
}

function estaPendiente() {
  try {
    return localStorage.getItem(CLAVE_PENDIENTE) === '1'
  } catch (e) {
    return false
  }
}

function marcarPendiente() {
  try {
    localStorage.setItem(CLAVE_PENDIENTE, '1')
  } catch (e) { /* nada */ }
}

function quitarPendiente() {
  try {
    localStorage.removeItem(CLAVE_PENDIENTE)
  } catch (e) { /* nada */ }
}

function codigoDeError(e) {
  const c = String(e?.message || '')
  return ['red', 'permiso', 'servidor', 'formato'].includes(c) ? c : 'servidor'
}

async function subirAjustesIA(c) {
  const almacen = almacenActivo()
  if (!almacen || !almacen.token) return { destino: 'local' }
  try {
    await escribirDoc(almacen, RUTA_IA, c)
    quitarPendiente()
    return { destino: 'remoto' }
  } catch (e) {
    const codigo = codigoDeError(e)
    if (codigo !== 'permiso') marcarPendiente()
    return { destino: 'pendiente', codigo }
  }
}

// Lee la configuración local y, si hay remoteStorage conectado, la remota
// (que manda). Si hay cambios pendientes de subir, los reintenta.
export async function cargarAjustesIA({ forzar = false } = {}) {
  if (ia.cargada && !forzar) return ia
  const local = leerLocal()
  if (local) Object.assign(ia, local)

  const almacen = almacenActivo()
  if (almacen && almacen.token) {
    try {
      if (estaPendiente()) {
        const res = await subirAjustesIA(configActual())
        if (res.destino === 'remoto') ia.estado = 'remoto'
      } else {
        const doc = await leerDoc(almacen, RUTA_IA)
        if (doc && typeof doc === 'object') {
          const c = configLimpia(doc)
          Object.assign(ia, c)
          guardarLocal(c)
        } else if (local && (local.clave || local.proveedor === 'openai')) {
          await subirAjustesIA(configActual())
        }
      }
    } catch (e) {
      /* se queda la copia local; se reintentará al guardar o al volver a cargar */
    }
  }
  ia.cargada = true
  return ia
}

export async function guardarAjustesIA(config) {
  const c = configLimpia(config)
  Object.assign(ia, c)
  guardarLocal(c)
  ia.guardando = true
  ia.estado = ''
  ia.codigoError = ''
  try {
    const res = await subirAjustesIA(c)
    ia.estado = res.destino === 'remoto' ? 'remoto' : res.destino
    if (res.codigo) ia.codigoError = res.codigo
    return res
  } finally {
    ia.guardando = false
  }
}

export function iaLista(c = ia) {
  if (c.proveedor === 'gratis') return true
  return Boolean(String(c.clave || '').trim() && String(c.baseUrl || '').trim() && String(c.modelo || '').trim())
}

const NOMBRES_AREA = {
  comida: ['Comida', 'Food'],
  tabaco: ['Tabaco', 'Tobacco'],
  alcohol: ['Alcohol', 'Alcohol'],
  marihuana: ['Marihuana', 'Marijuana'],
  apego: ['Apego', 'Attachment'],
}

export function construirMensajes(sesion, idioma = 'es') {
  const es = idioma !== 'en'
  const area = NOMBRES_AREA[sesion?.adiccion] ? NOMBRES_AREA[sesion.adiccion][es ? 0 : 1] : String(sesion?.adiccion || '')
  const pasos = [
    ['r', es ? 'Reconocer' : 'Recognize'],
    ['a', es ? 'Permitir' : 'Allow'],
    ['i', es ? 'Investigar' : 'Investigate'],
    ['n', es ? 'Nutrir' : 'Nurture'],
  ]

  const lineas = []
  lineas.push(es ? `Área del impulso: ${area}` : `Urge area: ${area}`)
  if (sesion?.intensidadAntes != null) lineas.push(es ? `Intensidad antes: ${sesion.intensidadAntes}/10` : `Intensity before: ${sesion.intensidadAntes}/10`)
  if (sesion?.intensidadDespues != null) lineas.push(es ? `Intensidad después: ${sesion.intensidadDespues}/10` : `Intensity after: ${sesion.intensidadDespues}/10`)

  for (const [id, nombre] of pasos) {
    const texto = String(sesion?.pasos?.[id] || '').trim()
    if (texto) lineas.push(`\n${nombre}:\n${texto}`)
  }
  if (String(sesion?.plan || '').trim()) {
    lineas.push(es ? `\nPróximo paso:\n${String(sesion.plan).trim()}` : `\nNext step:\n${String(sesion.plan).trim()}`)
  }

  const sistema = es
    ? 'Eres un acompañante sereno y práctico especializado en la técnica RAIN (Reconocer, Permitir, Investigar, Nutrir). Analizas las notas de una persona sobre un impulso o hábito (comida, tabaco, alcohol, marihuana o apego). Responde en español, en segunda persona, con tono cálido y sin juzgar. Da un consejo breve (máximo 160 palabras): 2 o 3 observaciones útiles y 1 pregunta pequeña para seguir. No diagnostiques, no recetes medicación ni sustituyas a un profesional. Si detectas riesgo de autolesión, abstinencia peligrosa o violencia, invita con claridad a buscar ayuda profesional o de emergencia. Usa texto plano con guiones, sin markdown.'
    : 'You are a calm, practical companion specialised in the RAIN technique (Recognize, Allow, Investigate, Nurture). You analyse a person’s notes about an urge or habit (food, tobacco, alcohol, marijuana or attachment). Reply in English, in the second person, with a warm and non-judgemental tone. Give brief advice (maximum 160 words): 2 or 3 useful observations and 1 small question to continue. Do not diagnose, prescribe medication or replace a professional. If you detect risk of self-harm, dangerous withdrawal or violence, clearly invite the person to seek professional or emergency help. Use plain text with dashes, no markdown.'
  const usuario = es
    ? `Analiza esta sesión RAIN y dame un consejo práctico:\n\n${lineas.join('\n')}`
    : `Analyse this RAIN session and give me practical advice:\n\n${lineas.join('\n')}`
  return [
    { role: 'system', content: sistema },
    { role: 'user', content: usuario },
  ]
}

export function extraerTexto(data) {
  const c = data?.choices?.[0]?.message?.content
  if (typeof c === 'string') return c
  if (Array.isArray(c)) {
    return c
      .map((p) => (typeof p === 'string' ? p : p?.text || ''))
      .join('')
  }
  if (typeof data?.choices?.[0]?.text === 'string') return data.choices[0].text
  if (typeof data?.text === 'string') return data.text
  return ''
}

function urlChat(config) {
  const base = String(config.baseUrl || '').trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/.test(base)) return base
  return `${base}/chat/completions`
}

export function codigoIA(e) {
  const c = String(e?.message || '')
  const validos = ['config', 'clave', 'limite', 'tiempo', 'red', 'servidor', 'formato', 'vacio']
  return validos.includes(c) ? c : 'servidor'
}

export async function analizarSesion(sesion, config, idioma = 'es') {
  const c = configLimpia(config)
  if (c.proveedor === 'openai' && (!c.clave || !c.baseUrl || !c.modelo)) throw new Error('config')

  const esGratis = c.proveedor === 'gratis'
  const url = esGratis ? POLLINATIONS_URL : urlChat(c)
  const modelo = esGratis ? 'openai' : c.modelo
  const cabeceras = { 'Content-Type': 'application/json' }
  if (!esGratis) cabeceras.Authorization = `Bearer ${c.clave}`

  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), 60000)
  let r
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: cabeceras,
      body: JSON.stringify({
        model: modelo,
        messages: construirMensajes(sesion, idioma),
        temperature: 0.7,
        max_tokens: 500,
      }),
      signal: ctrl.signal,
    })
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('tiempo')
    throw new Error('red')
  } finally {
    clearTimeout(reloj)
  }

  if (r.status === 401 || r.status === 403) throw new Error('clave')
  if (r.status === 402 || r.status === 429) throw new Error('limite')
  if (r.status === 400 || r.status === 404 || r.status === 422) throw new Error('config')
  if (!r.ok) throw new Error('servidor')
  let data
  try {
    data = await r.json()
  } catch (e) {
    throw new Error('formato')
  }
  const texto = extraerTexto(data).replace(/\*\*/g, '').trim()
  if (!texto) throw new Error('vacio')
  return { texto, modelo: (data && data.model) || modelo, proveedor: c.proveedor }
}
