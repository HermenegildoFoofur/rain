import test from 'node:test'
import assert from 'node:assert/strict'
import { parsearDireccion, urlToken } from '../src/rs.js'

test('parsearDireccion acepta usuario@host y normaliza el host', () => {
  const d = parsearDireccion('  Alguien@Ejemplo.ORG  ')
  assert.equal(d.usuario, 'Alguien')
  assert.equal(d.host, 'ejemplo.org')
  assert.equal(d.direccion, 'Alguien@ejemplo.org')
  assert.equal(parsearDireccion('yo@localhost').host, 'localhost')
  assert.equal(parsearDireccion('yo@localhost:3000').host, 'localhost:3000')
})

test('parsearDireccion rechaza lo que no es una dirección', () => {
  for (const malo of ['', 'sin-arroba', '@host.net', 'usuario@', 'a b@host.net', 'a@b', 'a@http://host.net', 'a@host.net/ruta']) {
    assert.throws(() => parsearDireccion(malo), /formatoDireccion/, `debería rechazar ${JSON.stringify(malo)}`)
  }
})

test('urlToken deriva /oauth/token conservando el prefijo', () => {
  assert.equal(urlToken('https://ejemplo.org/oauth/prueba'), 'https://ejemplo.org/oauth/token')
  assert.equal(urlToken('https://ejemplo.org/remotemongo/oauth/prueba'), 'https://ejemplo.org/remotemongo/oauth/token')
  assert.equal(urlToken('https://ejemplo.org/oauth/prueba?estado=1'), 'https://ejemplo.org/oauth/token')
  assert.equal(urlToken('https://ejemplo.org/oauth'), 'https://ejemplo.org/oauth/token')
  assert.equal(urlToken('https://ejemplo.org/remotemongo/oauth'), 'https://ejemplo.org/remotemongo/oauth/token')
})

test('urlToken falla si la URL no es un endpoint oauth', () => {
  assert.throws(() => urlToken('https://ejemplo.org/storage/prueba/'), /estado/)
  assert.throws(() => urlToken('no-es-url'), /estado/)
})
