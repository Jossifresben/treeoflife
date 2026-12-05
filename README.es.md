# Árbol de la Vida

[English](README.md)

Una guía bilingüe (español e inglés) del Árbol de la Vida de la Cábala para lectores curiosos que no son académicos. Es un sitio estático: un árbol interactivo, un recorrido guiado por su historia y una página para cada sefirá y cada letra, vistas desde hasta tres lentes (Cabalá, Interior, Hermética). Cada texto lleva su procedencia: una etiqueta con la tradición de la que viene y las obras en que se apoya.

El sitio es de código abierto y de acceso abierto.

## Ponerlo en marcha

```
npm install
npm run dev            # servidor de desarrollo, en modo preview
npm test               # las pruebas (también construyen dos veces el sitio de prueba)
npm run build:preview  # una compilación completa que incluye borradores
```

## Modos y aprobación

`TOL_MODE` decide qué se publica.

- `preview` compila todas las entradas, borradores incluidos, cada uno marcado como borrador. Lo usan `npm run dev` y `npm run build:preview`.
- `production` (el valor por defecto, y el que usa `npm run build`) compila solo las entradas cuyas versiones en español y en inglés están aprobadas. Un capítulo se publica solo si todas sus secciones lo están. Un solo idioma aprobado nunca se publica.

La compilación de producción del sitio real necesita `src/data/layouts/ari.json`, que todavía no está en este repositorio (lo añade el Plan 2). Hasta entonces `npm run build` falla a propósito. Usa `npm run build:preview`.

## Scripts de datos

Descargan datos una vez y escriben archivos que se guardan en el repositorio, así que la compilación del sitio nunca usa la red.

- `npm run import:zohar` lee una copia local de zohar-symbols (`ZOHAR_SYMBOLS_DIR`, por defecto `../zohar-symbols`) y escribe `src/data/zohar/zohar.json` y `SNAPSHOT.md`: los pasajes del Zohar y las interpretaciones que muestra el sitio.
- `npm run fetch:places` pide a Wikidata las coordenadas de los lugares del mapa del recorrido y escribe `src/data/places.json`.
- `npm run build:basemap` descarga los datos de tierra de Natural Earth y dibuja la tierra del mapa en `src/data/map/land.svg`.

## Licencias y créditos

- Código: MIT (`LICENSE`).
- Texto: CC BY-SA 4.0 (`LICENSE-CONTENT.md`).
- El texto del Zohar viene de Wikisource en hebreo (CC BY-SA 4.0) a través de zohar-symbols y zohar.digital. Sus traducciones e interpretaciones las generó un modelo y ningún especialista las ha revisado.
- Coordenadas de los lugares: Wikidata (CC0). Mapa base: Natural Earth (dominio público).
- Tipografías (Source Serif 4, Inter, Frank Ruhl Libre): SIL OFL 1.1, con sus licencias en `public/fonts`.

Para citar este trabajo, consulta `CITATION.cff`.
