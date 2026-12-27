export const ADICCIONES = [
  { id: 'comida', icono: 'fa-solid fa-bowl-food', aviso: false },
  { id: 'tabaco', icono: 'fa-solid fa-smoking', aviso: false },
  { id: 'alcohol', icono: 'fa-solid fa-wine-glass', aviso: true },
  { id: 'marihuana', icono: 'fa-solid fa-cannabis', aviso: false },
  { id: 'apego', icono: 'fa-solid fa-heart', aviso: true },
]

export const PASOS = [
  { id: 'r', icono: 'fa-solid fa-eye' },
  { id: 'a', icono: 'fa-solid fa-hand' },
  { id: 'i', icono: 'fa-solid fa-magnifying-glass' },
  { id: 'n', icono: 'fa-solid fa-seedling' },
]

export function esAreaValida(id) {
  return ADICCIONES.some((a) => a.id === id)
}

export function areaPorId(id) {
  return ADICCIONES.find((a) => a.id === id) || null
}

// Las dos preguntas de cada paso para cada área viven en los idiomas como
// claves prompt.<area>.<paso>.<1|2>.
export function clavesPreguntas(area, paso) {
  return [1, 2].map((n) => `prompt.${area}.${paso}.${n}`)
}
