# RAIN

PWA de calma y autocuidado para acompañar los impulsos de **comida, tabaco, alcohol, marihuana y apego a personas**. Guía sesiones con la técnica **RAIN** (Reconocer, Permitir, Investigar, Nutrir) y guarda tus datos en **tu propio remoteStorage**.

- **Sin servidor propio, sin cuentas de la app, sin anuncios y sin analíticas.**
- Instalable como aplicación (PWA) y funciona sin conexión: las sesiones se guardan en el dispositivo y se suben solas cuando vuelve la red.
- Interfaz en español e inglés, tema claro y oscuro, y modo sin color.

> Esta app es una herramienta de autocuidado y no sustituye la atención médica o psicológica. Si estás en peligro o necesitas ayuda urgente, llama al 112 en España (o a los servicios de emergencia de tu país).

## Qué incluye

- **Sesión guiada RAIN** en cuatro pasos, con preguntas distintas para cada impulso (comida, tabaco, alcohol, marihuana y apego). Cada paso tiene su propia pista y un campo de notas adaptado: **Investigar** es para entender qué hay debajo y **Nutrir** para elegir una acción concreta.
- **Intensidad antes y después** de cada sesión para ver si el impulso baja: la fuerza del impulso se mide de 0 a 10 (`Impulso antes` al empezar e `Impulso después` al terminar).
- **Cada sesión tiene su propia URL** (`/sesion/<id>`): las sesiones recientes del inicio son pinchables y se pueden compartir con un enlace.
- **Borrador automático**: si cierras la app a medias, al volver puedes continuar.
- **Pausa de respiración** de 60 segundos (4 s inhalar, 2 s mantener, 6 s exhalar), también disponible dentro del paso «Permitir».
- **Historial** con filtro por área: cada tarjeta es pinchable y abre la sesión en su propia URL (`/sesion/<id>`), con borrado en dos pasos.
- **Análisis opcional con IA** desde el detalle de una sesión (también enlazado desde el inicio): un consejo breve que se guarda en la propia sesión y en tu remoteStorage. En Ajustes solo se ofrecen proveedores con **CORS verificado**: primero la opción gratuita sin clave (Pollinations) y después OpenRouter, Groq y Google Gemini con clave gratuita. Se elige proveedor, clave y modelo, y se decide si se dan como contexto hasta 5 análisis anteriores. El prompt incluye el contexto de la app y su objetivo, además de instrucciones específicas según la adicción (comida, tabaco, alcohol, marihuana o apego).
- **Probar IA** en Ajustes: hace una petición corta real con la configuración actual y muestra la respuesta o el error con su detalle, sin tener que analizar una sesión.
- **Guía RAIN** con los cuatro pasos, una ficha por impulso y notas de cuidado (incluida una advertencia sobre la abstinencia de alcohol y recursos de ayuda).
- **Ajustes**: idioma, conexión a remoteStorage, sincronización, recarga completa del almacén, análisis con IA y descarga de una copia local en JSON.

## Datos: tu remoteStorage

La app pide el permiso mínimo `rain:rw` sobre tu almacén y escribe **un documento por sesión**:

```text
rain/registros/<id>.json
rain/ia.json
```

```json
{
  "v": 1,
  "id": "6f1c…",
  "inicio": "2026-12-27T10:00:00.000Z",
  "adiccion": "tabaco",
  "intensidadAntes": 7,
  "intensidadDespues": 3,
  "pasos": { "r": "…", "a": "…", "i": "…", "n": "…" },
  "plan": "Beber un vaso de agua",
  "duracionSeg": 180,
  "creado": "2026-12-27T10:03:00.000Z",
  "consejoIA": { "texto": "…", "modelo": "…", "proveedor": "gratis", "fecha": "2026-12-27T10:10:00.000Z", "contextoUsado": 2 }
}
```

- El análisis con IA es **opcional y se pide sesión a sesión** desde el historial o desde la URL de la sesión. Con la opción gratuita, el texto de la sesión se envía a Pollinations.AI; con una API compatible con OpenAI, se envía al proveedor configurado. El consejo recibido se guarda dentro de la propia sesión (`consejoIA`) y también en tu remoteStorage.
- Si la opción de contexto está activa, el análisis incluye hasta 5 consejos guardados anteriores (recortados) para que la IA no repita ideas; `contextoUsado` indica cuántos se incluyeron. Se puede desactivar en Ajustes. Además, el prompt lleva siempre el contexto de RAIN (app de autocuidado, datos privados en remoteStorage, objetivo de acompañar sin juzgar) y el contexto del área concreta (por ejemplo, la advertencia de no dejar el alcohol de golpe sin supervisión médica o el aviso del 016 en apego).
- La opción gratuita de Pollinations permite **1 análisis cada 45 segundos por red**. Si responde que hay que esperar, la app muestra «Esperando X segundos para el análisis…» con una cuenta atrás y relanza el análisis automáticamente cuando termina (hasta 3 reintentos por clic). Para análisis frecuentes se puede usar una clave gratuita de OpenRouter, Groq o Google Gemini (los tres permiten CORS para chat desde el navegador; OpenCode Go no, por eso no aparece).
- En los proveedores con clave, el botón **«Ver modelos»** consulta `GET {URL base}/models` con la clave y muestra la lista para elegir el modelo. Si el modelo rechaza parámetros opcionales (`max_tokens` o `temperature`), la app reintenta con el cuerpo mínimo.
- Los ajustes de IA (proveedor, modelo, clave y contexto) se guardan en `rain/ia.json` de tu remoteStorage y en una caché local del dispositivo; la URL base es fija para cada proveedor permitido. La clave solo se envía al proveedor elegido al pedir un análisis; si no hay remoteStorage conectado, queda solo en este dispositivo y se sube al conectar.
- Las URLs `/sesion/<id>` abren la sesión desde el almacén local o, si hay remoteStorage conectado, tras sincronizar. Compartir el enlace sirve para dispositivos con acceso a ese mismo remoteStorage; el enlace no expone datos por sí solo.

- La conexión usa **WebFinger** (`usuario@servidor` → `rel: remotestorage`) y **OAuth con `response_type=code` + PKCE S256**; nunca el flujo implícito. El token y la lista de cuentas viven en `localStorage`; la copia local y la cola de subida, en IndexedDB.
- Al leer se lista la carpeta y solo se descargan los documentos cuyo **ETag** ha cambiado. Los guardados que responden `304 Not Modified` cuentan como éxito.
- Si no hay red al guardar, la sesión queda local y **pendiente**; al volver la conexión (o al pulsar «Sincronizar con mi remoteStorage») se sube. Los borrados fallidos también se reintentan.
- «Recargar todo del almacén» descarta la caché local no pendiente y vuelve a bajar las sesiones.
- Funciona con cualquier servidor remoteStorage (incluido [RemoteMongo](https://github.com/HermenegildoFoofur/RemoteMongo) autoalojado). El servidor debe ir por HTTPS.

## Desarrollo

```bash
npm install
npm run dev       # Vite en local
npm test          # pruebas de PKCE, sincronización y claves de idioma
npm run build     # compila a dist/ (incluye 404.html para rutas limpias)
```

- **Vue 3** empaquetado con Vite, **Vue Router** con rutas limpias (sin `#`), **vue-i18n**, **Tailwind CSS 4** con los tokens y fuentes de la casa (Cuprum y Rajdhani, servidas localmente) y **Font Awesome 6** instalado en el paquete.
- La app se monta siempre antes de canjear el permiso OAuth; si el intercambio falla o tarda, la pantalla sigue respondiendo y muestra el error.
- El service worker se registra con `updateViaCache: 'none'` y recarga la página cuando una versión nueva toma el control, para que los cambios lleguen sin borrar la caché a mano.
- Los iconos son propios: los SVG de origen están en `scripts/iconos/` y los PNG/ICO de `public/` se generan a partir de ellos.
- Para añadir un idioma: crea `src/idiomas/<código>.js` con `{ idioma, nombre, mensajes }`. El selector de Ajustes y la detección del navegador lo recogen solos; `es` es el idioma de reserva.

## Publicación en GitHub Pages

El workflow `.github/workflows/deploy.yml` ejecuta las pruebas y el build en cada push a `main` y publica `dist/` en Pages. Para un proyecto normal la app vive en `https://<usuario>.github.io/rain/`; con dominio propio se define la variable del repositorio `BASE_PATH=/`.

```bash
gh api -X POST repos/<owner>/rain/pages -f build_type=workflow
```

La primera vez hay que activar Pages con `build_type=workflow`. `dist/404.html` es una copia de `index.html` para que recargar en `/rain/historial` o abrir un enlace directo pinte la app.

## Estructura

```text
index.html              carga, tema antes de pintar y pantalla de espera
src/main.js             arranque, retorno OAuth y registro del service worker
src/App.vue             cabecera, menú, tema, i18n y avisos de conexión
src/rs.js               descubrimiento, PKCE, cuentas y operaciones remoteStorage
src/almacenLocal.js     IndexedDB (con reserva en localStorage/memoria)
src/sesiones.js         estado, sincronización, cola de subida y borrados
src/ia.js               ajustes de IA, proveedores, prompt, contexto y llamada al análisis
src/contextoIA.js       contexto fijo de la app y por adicción para el prompt
src/adicciones.js       áreas y pasos
src/idiomas/            textos es/en
src/vistas/             Inicio, Sesión, Pausa, Historial, SesionDetalle, Guía, Ajustes, Conectar, Acerca
src/componentes/        PausaRespiracion, AnalisisIA
public/                 manifiesto, service worker, iconos y capturas de atajos
tests/                  node --test (sin navegador)
```

## Licencia

AGPL-3.0-or-later. Software libre de verdad: si publicas una versión modificada, comparte también el código.
