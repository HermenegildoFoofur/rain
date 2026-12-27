import { reactive } from 'vue'
import { almacenActivo, leerDoc, escribirDoc } from './rs.js'
import { contextoParaPrompt } from './contextoIA.js'

// Ajustes de análisis con IA. La configuración (incluida la clave, si la hay)
// vive en localStorage como caché y en `rain/ia.json` del remoteStorage de la
// persona. Solo se envía la clave al proveedor elegido al pedir un análisis.
const CLAVE_LOCAL = 'rain:ia'
const CLAVE_PENDIENTE = 'rain:ia-pendiente'
const CLAVE_ESPERA = 'rain:ia-espera'
export const RUTA_IA = 'rain/ia.json'
export const POLLINATIONS_URL = 'https://text.pollinations.ai/openai'
export const ESPERA_GRATIS_SEG = 45

const MODELO_POR_DEFECTO = 'openai'

// Solo proveedores comprobados con CORS para POST /chat/completions. El
// gratuito sin clave va primero; el resto usan clave gratuita.
export const PROVEEDORES = [
  { id: 'gratis', baseUrl: POLLINATIONS_URL, sinClave: true },
  { id: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', sinClave: false },
  { id: 'groq', baseUrl: 'https://api.groq.com/openai/v1', sinClave: false },
  { id: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', sinClave: false },
]

export const ia = reactive({
  proveedor: 'gratis', // 'gratis' | 'openrouter' | 'groq' | 'gemini'
  baseUrl: POLLINATIONS_URL,
  modelo: MODELO_POR_DEFECTO,
  clave: '',
  contexto: true,
  cargada: false,
  guardando: false,
  estado: '', // '' | 'remoto' | 'local' | 'pendiente'
  codigoError: '',
})

export function configLimpia(c = {}) {
  const contexto = !(c && c.contexto === false)
  let proveedor = c && typeof c.proveedor === 'string' ? c.proveedor : 'gratis'
  const baseVieja = c && typeof c.baseUrl === 'string' ? c.baseUrl : ''
  // Migración de la configuración anterior de URL libre: si era uno de los
  // proveedores permitidos se conserva; si no (por ejemplo OpenCode Go, sin
  // CORS para chat), se vuelve al gratuito para no fallar en silencio.
  if (proveedor === 'openai') {
    if (/openrouter\.ai/i.test(baseVieja)) proveedor = 'openrouter'
    else if (/api\.groq\.com/i.test(baseVieja)) proveedor = 'groq'
    else if (/generativelanguage\.googleapis\.com/i.test(baseVieja)) proveedor = 'gemini'
    else proveedor = 'gratis'
  }
  if (!PROVEEDORES.some((p) => p.id === proveedor)) proveedor = 'gratis'
  const preset = PROVEEDORES.find((p) => p.id === proveedor)
  const clave = c && typeof c.clave === 'string' ? c.clave.trim() : ''
  const modelo = c && typeof c.modelo === 'string' ? c.modelo.trim() : ''
  if (preset.sinClave) {
    return { v: 1, proveedor: 'gratis', baseUrl: preset.baseUrl, modelo: MODELO_POR_DEFECTO, clave: '', contexto }
  }
  return { v: 1, proveedor: preset.id, baseUrl: preset.baseUrl, modelo, clave, contexto }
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

function guardarEspera(seg) {
  try {
    localStorage.setItem(CLAVE_ESPERA, String(Date.now() + Math.max(1, Number(seg) || ESPERA_GRATIS_SEG) * 1000))
  } catch (e) { /* nada */ }
}

function limpiarEspera() {
  try {
    localStorage.removeItem(CLAVE_ESPERA)
  } catch (e) { /* nada */ }
}

export function segundosEspera() {
  try {
    const hasta = Number(localStorage.getItem(CLAVE_ESPERA) || 0)
    if (!Number.isFinite(hasta)) return 0
    return Math.max(0, Math.ceil((hasta - Date.now()) / 1000))
  } catch (e) {
    return 0
  }
}

async function segundosDeLimite(r) {
  const h = r.headers.get('retry-after')
  if (h && /^\d+$/.test(h.trim())) return Math.max(1, parseInt(h.trim(), 10))
  try {
    const j = await r.clone().json()
    const m = String(j?.error?.message || '').match(/Retry after (\d+)\s*s/i)
    if (m) return Math.max(1, parseInt(m[1], 10))
  } catch (e) { /* sin cuerpo */ }
  return ESPERA_GRATIS_SEG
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
  const permitido = PROVEEDORES.some((p) => p.id === c.proveedor && !p.sinClave)
  return Boolean(permitido && String(c.clave || '').trim() && String(c.modelo || '').trim())
}

const NOMBRES_AREA = {
  comida: ['Comida', 'Food'],
  tabaco: ['Tabaco', 'Tobacco'],
  alcohol: ['Alcohol', 'Alcohol'],
  marihuana: ['Marihuana', 'Marijuana'],
  apego: ['Apego', 'Attachment'],
}

// Últimos consejos guardados para dárselos a la IA como contexto. Se recortan
// para no mandar prompts enormes y se ordenan del más reciente al más antiguo.
export function contextoPrevio(sesiones, max = 5) {
  return (Array.isArray(sesiones) ? sesiones : [])
    .filter((s) => s && s.consejoIA && typeof s.consejoIA.texto === 'string' && s.consejoIA.texto.trim())
    .slice()
    .sort((a, b) => String(b.consejoIA.fecha || b.inicio || '').localeCompare(String(a.consejoIA.fecha || a.inicio || '')))
    .slice(0, max)
    .map((s) => ({
      texto: String(s.consejoIA.texto).trim().slice(0, 700),
      fecha: String(s.consejoIA.fecha || s.inicio || '').slice(0, 10),
      adiccion: String(s.adiccion || ''),
    }))
}

export function construirMensajes(sesion, idioma = 'es', contexto = []) {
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

  let bloqueContexto = ''
  if (Array.isArray(contexto) && contexto.length) {
    const previos = contexto
      .slice(0, 5)
      .filter((c) => c && String(c.texto || '').trim())
      .map((c) => {
        const nombreArea = NOMBRES_AREA[c.adiccion] ? NOMBRES_AREA[c.adiccion][es ? 0 : 1] : String(c.adiccion || '')
        const fecha = c.fecha ? `${c.fecha}: ` : ''
        const etiqueta = nombreArea ? `(${nombreArea}) ` : ''
        return `- ${fecha}${etiqueta}${String(c.texto).replace(/\s+/g, ' ').trim().slice(0, 700)}`
      })
    if (previos.length) {
      bloqueContexto = es
        ? `\n\nAnálisis previos guardados (úsalos como contexto si ayudan, sin repetirlos literalmente):\n${previos.join('\n')}`
        : `\n\nPreviously saved analyses (use them as context if helpful, without repeating them word for word):\n${previos.join('\n')}`
    }
  }

  const instrucciones = es
    ? 'Eres un acompañante sereno y práctico especializado en la técnica RAIN (Reconocer, Permitir, Investigar, Nutrir). Analizas las notas de una persona sobre un impulso o hábito (comida, tabaco, alcohol, marihuana o apego). Si se incluyen análisis previos, úsalos solo como contexto para no repetir consejos y responder mejor a la sesión actual; céntrate en la sesión actual. Responde en español, en segunda persona, con tono cálido y sin juzgar. Da un consejo breve (máximo 160 palabras): 2 o 3 observaciones útiles y 1 pregunta pequeña para seguir. No diagnostiques, no recetes medicación ni sustituyas a un profesional. Si detectas riesgo de autolesión, abstinencia peligrosa o violencia, invita con claridad a buscar ayuda profesional o de emergencia. Usa texto plano con guiones, sin markdown. No menciones literalmente los análisis previos ni digas que te los han pasado.'
    : 'You are a calm, practical companion specialised in the RAIN technique (Recognize, Allow, Investigate, Nurture). You analyse a person’s notes about an urge or habit (food, tobacco, alcohol, marijuana or attachment). If previous analyses are included, use them only as context to avoid repeating advice and to respond better to the current session; focus on the current session. Reply in English, in the second person, with a warm and non-judgemental tone. Give brief advice (maximum 160 words): 2 or 3 useful observations and 1 small question to continue. Do not diagnose, prescribe medication or replace a professional. If you detect risk of self-harm, dangerous withdrawal or violence, clearly invite the person to seek professional or emergency help. Use plain text with dashes, no markdown. Do not mention the previous analyses literally or say that they were sent to you.'
  const { app, area: contextoArea } = contextoParaPrompt(sesion?.adiccion, idioma)
  const sistema = [instrucciones, app, contextoArea].filter(Boolean).join('\n\n')
  const usuario = es
    ? `Analiza esta sesión RAIN y dame un consejo práctico:\n\n${lineas.join('\n')}${bloqueContexto}`
    : `Analyse this RAIN session and give me practical advice:\n\n${lineas.join('\n')}${bloqueContexto}`
  return [
    { role: 'system', content: sistema },
    { role: 'user', content: usuario },
  ]
}

export function extraerTexto(data) {
  const msg = data?.choices?.[0]?.message
  const c = msg?.content
  if (typeof c === 'string' && c.trim()) return c
  if (Array.isArray(c)) {
    const unido = c
      .map((p) => (typeof p === 'string' ? p : p?.text || ''))
      .join('')
    if (unido.trim()) return unido
  }
  if (typeof msg?.reasoning_content === 'string' && msg.reasoning_content.trim()) return msg.reasoning_content
  if (typeof data?.choices?.[0]?.text === 'string' && data.choices[0].text.trim()) return data.choices[0].text
  if (typeof data?.text === 'string') return data.text
  return typeof c === 'string' ? c : ''
}

function urlChat(config) {
  const base = String(config.baseUrl || '').trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/.test(base)) return base
  return `${base}/chat/completions`
}

export function codigoIA(e) {
  const c = String(e?.message || '')
  const validos = ['config', 'clave', 'limite', 'tiempo', 'red', 'servidor', 'formato', 'vacio', 'modelos']
  return validos.includes(c) ? c : 'servidor'
}

function fallo(codigo, detalle = '') {
  const e = new Error(codigo)
  e.detalle = String(detalle || '').slice(0, 280)
  return e
}

function detalleDeJson(j) {
  if (!j || typeof j !== 'object') return ''
  const d = j.error?.message || j.message || (typeof j.error === 'string' ? j.error : '')
  return d ? String(d).slice(0, 280) : ''
}

async function leerDetalleRespuesta(r) {
  try {
    const j = await r.clone().json()
    const d = detalleDeJson(j)
    if (d) return d
  } catch (e) { /* no es JSON */ }
  try {
    const t = (await r.clone().text()).trim()
    if (t && !t.startsWith('<')) return t.slice(0, 280)
  } catch (e) { /* sin cuerpo */ }
  return ''
}

function urlModelos(config) {
  const base = String(config.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
  return `${base}/models`
}

export async function listarModelos(config) {
  const c = configLimpia(config)
  if (!c.baseUrl) throw new Error('config')
  const cabeceras = { Accept: 'application/json' }
  if (c.clave) cabeceras.Authorization = `Bearer ${c.clave}`
  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), 25000)
  let r
  try {
    r = await fetch(urlModelos(c), { headers: cabeceras, signal: ctrl.signal })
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
  const bruto = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : Array.isArray(data) ? data : []
  const ids = bruto
    .map((x) => (typeof x === 'string' ? x : x && typeof x.id === 'string' ? x.id : ''))
    .map((x) => x.trim())
    .filter(Boolean)
  const lista = [...new Set(ids)].sort((a, b) => a.localeCompare(b))
  if (!lista.length) throw new Error('modelos')
  return lista
}

function esErrorDeParametros(detalle) {
  return /max_tokens|max_completion_tokens|temperature|unsupported|not supported|unrecognized|invalid_request/i.test(String(detalle || ''))
}

async function errorDeRespuesta(r, esGratis, detallePrevio = '') {
  if (r.status === 402 || r.status === 429) {
    const seg = await segundosDeLimite(r)
    if (esGratis) guardarEspera(seg)
    throw fallo('limite', detallePrevio || (await leerDetalleRespuesta(r)))
  }
  const detalle = detallePrevio || (await leerDetalleRespuesta(r))
  if (r.status === 401 || r.status === 403) throw fallo('clave', detalle || `HTTP ${r.status}`)
  if (r.status === 400 || r.status === 404 || r.status === 422) throw fallo('config', detalle || `HTTP ${r.status}`)
  throw fallo('servidor', detalle || `HTTP ${r.status}`)
}

async function llamarChat(c, messages, maxTokens = 800, timeoutMs = 60000) {
  const esGratis = c.proveedor === 'gratis'
  const url = esGratis ? POLLINATIONS_URL : urlChat(c)
  const modelo = esGratis ? 'openai' : c.modelo
  const cabeceras = { 'Content-Type': 'application/json' }
  if (!esGratis) cabeceras.Authorization = `Bearer ${c.clave}`

  async function enviar(cuerpo) {
    const ctrl = new AbortController()
    const reloj = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      return await fetch(url, {
        method: 'POST',
        headers: cabeceras,
        body: JSON.stringify(cuerpo),
        signal: ctrl.signal,
      })
    } catch (e) {
      if (e && e.name === 'AbortError') throw fallo('tiempo')
      throw fallo('red', e?.message || '')
    } finally {
      clearTimeout(reloj)
    }
  }

  let r = await enviar({ model: modelo, messages, temperature: 0.7, max_tokens: maxTokens })
  if (!r.ok) {
    if (r.status === 400) {
      const detalle = await leerDetalleRespuesta(r)
      if (esErrorDeParametros(detalle)) {
        // Algunos modelos (por ejemplo de razonamiento) rechazan max_tokens o
        // temperature. Se reintenta con el cuerpo mínimo.
        r = await enviar({ model: modelo, messages })
      } else {
        throw await errorDeRespuesta(r, esGratis, detalle)
      }
    }
    if (!r.ok) throw await errorDeRespuesta(r, esGratis)
  }
  let data
  try {
    data = await r.json()
  } catch (e) {
    throw fallo('formato')
  }
  if (data && typeof data === 'object' && data.error && !Array.isArray(data.choices)) {
    throw fallo('servidor', detalleDeJson(data) || 'Error del proveedor')
  }
  return { data, modelo: (data && data.model) || modelo }
}

export async function analizarSesion(sesion, config, idioma = 'es', contexto = []) {
  const c = configLimpia(config)
  if (c.proveedor !== 'gratis' && (!c.clave || !c.modelo)) throw fallo('config')

  const esGratis = c.proveedor === 'gratis'
  if (esGratis && segundosEspera() > 0) throw fallo('limite')
  const previos = c.contexto && Array.isArray(contexto) ? contexto.slice(0, 5).filter((x) => x && String(x.texto || '').trim()) : []

  const { data, modelo: modeloUsado } = await llamarChat(c, construirMensajes(sesion, idioma, previos), 800)
  const texto = extraerTexto(data).replace(/\*\*/g, '').trim()
  if (!texto) {
    const motivo = data?.choices?.[0]?.finish_reason
    throw fallo('vacio', motivo ? `finish_reason: ${motivo}` : '')
  }
  if (esGratis) limpiarEspera()
  return {
    texto,
    modelo: modeloUsado,
    proveedor: c.proveedor,
    contextoUsado: previos.length,
  }
}

// Prueba corta para Ajustes: usa exactamente el mismo endpoint y cabeceras que
// el análisis real, sin gastar un análisis completo.
export async function probarConexionIA(config, idioma = 'es') {
  const c = configLimpia(config)
  if (c.proveedor !== 'gratis' && (!c.clave || !c.modelo)) throw fallo('config')
  const esGratis = c.proveedor === 'gratis'
  if (esGratis && segundosEspera() > 0) throw fallo('limite')
  const es = idioma !== 'en'
  const messages = es
    ? [
        { role: 'system', content: 'Estás probando una conexión. Responde con una frase corta confirmando que recibes el mensaje.' },
        { role: 'user', content: 'Prueba de conexión de RAIN. Responde brevemente.' },
      ]
    : [
        { role: 'system', content: 'You are testing a connection. Reply with one short sentence confirming that you receive the message.' },
        { role: 'user', content: 'RAIN connection test. Reply briefly.' },
      ]
  const { data, modelo } = await llamarChat(c, messages, 120, 35000)
  const texto = extraerTexto(data).replace(/\*\*/g, '').trim()
  if (!texto) {
    const motivo = data?.choices?.[0]?.finish_reason
    throw fallo('vacio', motivo ? `finish_reason: ${motivo}` : '')
  }
  if (esGratis) limpiarEspera()
  return { texto, modelo, proveedor: c.proveedor }
}
