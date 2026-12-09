# Árbol de la Vida

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24899326.svg)](https://doi.org/10.5281/zenodo.24899326)

[English](README.md) · **Sitio en línea: [etzhachaim.netlify.app](https://etzhachaim.netlify.app)**

Una guía bilingüe (español e inglés) del Árbol de la Vida de la Cabalá, escrita para lectores curiosos que no son
académicos. Muestra el árbol, cuenta de dónde viene y da a cada sefirá una página vista desde tres tradiciones: la
Cabalá, la tradición hermética y el jasidismo. Cada afirmación se apoya en una fuente citada que el lector puede
comprobar.

![La página de inicio: el árbol dibujado según el Gra, los botones de las lentes, la lista de las sefirot y el comienzo de los senderos](docs/screenshots/home-en.png)

## Qué hay en el sitio

### El árbol

La página de inicio dibuja las diez sefirot, la escondida Dáat y los veintidós senderos. Tres botones cambian la
**lente**:

| Lente | El árbol que dibuja | De dónde leen sus páginas |
|---|---|---|
| **Cabalá** | El árbol del Gra, tal como se imprimió con su comentario al Séfer Yetsirá | *Sha’arei Orá* de Gikatilla, los *Tikunei ha-Zohar*, *Pardes Rimonim* de Cordovero |
| **Cábala hermética** | El árbol de Kircher (*Oedipus Aegyptiacus*) | Lévi, *The Kabbalah Unveiled* de Mathers, *777* de Crowley, el *Aesch Mezareph* alquímico |
| **Jasidismo** | El mismo dibujo, que solo sitúa las sefirot: sin letras ni atribuciones en los senderos | El *Tanya* y *Likutei Torá*: cada sefirá como una fuerza del alma |

Al cambiar de lente, los círculos y las líneas se mueven al otro árbol, y con ellos cambian todos los enlaces y los
textos. Los botones de las lentes se quedan arriba de la ventana mientras se desplaza la página. Debajo del árbol vienen
las sefirot, los veintidós senderos y luego las **imágenes históricas** de la lente elegida: láminas de Cordovero, Ricius, Kircher, Fludd y
otros, cada una con su propio crédito y su licencia. Junto a la lente de Cabalá, las imágenes de la tradición judía
nunca quedan en minoría.

### El relato

Una lectura guiada en cinco capítulos. El texto avanza a un lado, y el árbol del otro cambia con él:

1. **Qué es el Árbol de la Vida:** el jardín, el árbol de la vida del Génesis y la luz anterior a todo lo creado (Isaac Luria, a
   través del *Ets Jaim* de Jaim Vital).
2. **Diez luces:** el árbol se arma sefirá a sefirá, derecha, izquierda y medio, y termina con la escondida Dáat.
3. **Veintidós senderos:** los treinta y dos senderos del Séfer Yetsirá, las tres madres, las siete dobles y las doce
   simples, cada letra dibujada sobre su línea, y la figura del propio Gra.
4. **Cómo se despliega el mundo:** una escena animada, desde la luz de Ein Sof hasta los cuatro mundos.
5. **De dónde viene:** la historia del árbol, época por época, sobre un mapa, desde los textos de la Merkavá hasta hoy. Cada
   época lleva su etiqueta (linaje, influencia discutida o añadido moderno), y cuatro láminas antiguas muestran el árbol
   tal como se dibujó.

![El relato en español: «La figura del Gra», con la letra hebrea de cada sendero sobre el árbol](docs/screenshots/walk-es.png)

### Una página para cada sefirá, en cada lente

Cada página da el nombre hebreo de la sefirá, su significado, su nombre divino y su lugar en el cuerpo (en el
jasidismo, su fuerza del alma), un texto breve construido a partir de las fuentes, y los símbolos que le da el Zohar,
con un pasaje del Zohar.

### Los veintidós senderos

Un clic en un sendero, sobre el árbol o en la lista que lo sigue, abre una ventana con la entrada de ese sendero. En las
lentes de la Cabalá y del jasidismo, la entrada da lo que el Séfer Yetsirá, en la versión del Gra, forma con su letra
(un elemento, planeta o signo en el mundo, una estación, un día o un mes en el año, una parte del cuerpo en el alma) y
el lugar del sendero en el árbol del Gra. En la lente hermética, da la letra, su planeta o signo y su arcano del tarot
según las tablas del *777* de Crowley, y lo que dice de la carta *The Pictorial Key to the Tarot* de Waite. Cada entrada
tiene además su propia página.

### Sobre el sitio

La página *Sobre el sitio* dice qué es el sitio y quién lo hace, declara que sus textos, sus traducciones y su código se
escribieron con Claude Opus 5.5, y termina con las fuentes: todas las obras que cita el sitio y los datos y textos que
usa.

## Cómo está hecho

- **Procedencia en cada texto.** Cada sección lleva una etiqueta que dice de dónde viene su contenido (Tradición,
  Desarrollo posterior, Cábala cristiana, Esoterismo occidental, Lectura moderna o Lectura de Jossi Fresco), el
  período, y las obras y los pasajes en que se apoya.
- **Las citas salen de extractos guardados.** Cada cita primaria apunta a un extracto guardado en el repositorio
  (`src/data/excerpts/`), descargado de Sefaria, de Wikisource, de otro texto en línea o de un escaneo comprobado,
  nunca escrito de memoria.
  Los versículos de la Biblia citan el Tanaj hebreo, la Reina-Valera 1909 y la JPS 1917. Las demás líneas citadas
  llevan una traducción hecha por un modelo de lenguaje a partir del original, que el editor del sitio revisa antes de
  publicar cada página.
- **Los números salen de registros.** Una fecha que muestra el sitio sale de un registro descargado (Sefaria,
  Wikidata, Wikimedia Commons) y guardado en `src/data/records/`. Las pruebas comprueban las fechas de cada página con
  esos registros, y la compilación rechaza una imagen cuyo texto muestre un número que ningún registro contenga.
- **Primero en español, siempre en los dos idiomas.** Cada página se escribe en español y se adapta al inglés. Una
  página se publica solo cuando sus dos versiones están aprobadas; un solo idioma nunca se publica.
- **Las imágenes se aprueban una por una.** Una imagen se publica solo después de un commit `approve: images (<id>)`, y
  las pruebas leen el historial de git para comprobarlo.
- **Nada de otros servidores.** Las tipografías (EB Garamond, Frank Ruhl Libre) se sirven desde el propio
  sitio. No hay analítica, ni rastreadores, ni peticiones a terceros, y las pruebas lo comprueban en cada página
  compilada.
- **Funciona sin JavaScript.** Sin él, el árbol se dibuja igual y aparece como lista de enlaces, y se muestran todos los
  grupos de imágenes. Los temas claro y oscuro siguen al sistema, con un interruptor en la cabecera.

## Ponerlo en marcha

```
npm install
npm run dev            # servidor de desarrollo, en modo preview (muestra los borradores, marcados)
npm test               # las pruebas: pruebas unitarias y cuatro compilaciones completas
npm run build          # la compilación de producción, en dist/
npm run build:preview  # una compilación completa que incluye borradores
```

Node 22.23.4 o posterior. `npx astro check` comprueba los tipos del proyecto.

## Modos y aprobación

`TOL_MODE` decide qué se publica.

- `preview` compila todas las entradas, borradores incluidos, cada uno marcado como borrador. Lo usan `npm run dev` y
  `npm run build:preview`.
- `production` (el valor por defecto, y el que usa `npm run build`) compila solo las entradas cuyas versiones en
  español y en inglés están aprobadas, y solo las imágenes aprobadas. Un capítulo se publica solo si todas sus
  secciones lo están.

La compilación de producción del sitio real necesita `src/data/layouts/gra.json`, el árbol del Gra; sin él,
`npm run build` falla a propósito.

## Dónde está cada cosa

| Ruta | Qué contiene |
|---|---|
| `src/content/pages/{es,en}/` | Los textos: `tree/` (las páginas de las sefirot, una por lente) y `walk/` (los capítulos y sus secciones), en Markdown con front matter |
| `src/data/layouts/` | Los dos árboles (el del Gra y el de Kircher): la posición de cada sefirá y el trazado de los 22 senderos |
| `src/data/works.json` | El registro de todas las obras citadas: edición, licencia y de dónde se descarga su texto |
| `src/data/excerpts/` | Los extractos guardados a los que apunta cada cita |
| `src/data/records/` | Los registros descargados que respaldan cada fecha y cada número |
| `src/data/images/` | Las imágenes históricas: un archivo de datos y la copia alojada de cada una |
| `src/data/zohar/` | Los pasajes y los símbolos del Zohar, importados de zohar-symbols |
| `src/components/`, `src/lib/` | Los componentes de Astro y la lógica que comparten |
| `scripts/` | Los scripts de datos (abajo) |
| `tests/` | Vitest: pruebas unitarias y pruebas de compilación que leen el HTML generado |

## Scripts de datos

Descargan datos una vez y escriben archivos que se guardan en el repositorio, así que la compilación del sitio nunca
usa la red.

- `npm run fetch:excerpt -- <obra> <lugar>` guarda el pasaje que cita una página, tomado de la fuente de la obra (o de
  un escaneo local cuyo hash coincide con el del registro).
- `npm run fetch:records` guarda el registro de índice de Sefaria de cada obra de Sefaria citada.
- `npm run fetch:first-published -- <obra> <qid>` guarda, desde Wikidata, cuándo apareció una obra por primera vez.
- `npm run fetch:image-record -- commons|wikidata …` guarda el registro que respalda una imagen histórica.
- `npm run host:image -- <id> …` aloja la copia de una imagen y escribe su tamaño y su hash en su archivo de datos.
- `npm run import:zohar` lee una copia local de zohar-symbols (`ZOHAR_SYMBOLS_DIR`, por defecto `../zohar-symbols`) y
  escribe `src/data/zohar/zohar.json` y `SNAPSHOT.md`.
- `npm run fetch:places` pide a Wikidata las coordenadas de los lugares del mapa del relato.
- `npm run build:basemap` dibuja la tierra del mapa a partir de Natural Earth en `src/data/map/land.svg`.
- `npm run og:images` dibuja con Chrome sin interfaz las imágenes de vista previa de los enlaces (`public/og/`).
- `npm run readme:screenshots` toma desde el sitio en línea las capturas de este README.

## Publicación

`netlify.toml` compila con `npm run build` y publica `dist/` con Node 24; `render.yaml` hace lo mismo en Render. Las
vistas previas de los enlaces usan la dirección que Netlify da a la compilación (`URL`) y, si no la hay,
`https://etzhachaim.netlify.app`.

## Licencias y créditos

- Código: MIT (`LICENSE`).
- Texto: CC BY-SA 4.0 (`LICENSE-CONTENT.md`).
- Cada imagen histórica conserva su propia licencia y su crédito, que se muestran junto a ella. Todas son de dominio
  público, de Wikimedia Commons y de un escaneo del *777* de Crowley.
- El texto del Zohar viene de Wikisource en hebreo (CC BY-SA 4.0) a través de zohar-symbols y zohar.digital. Sus
  traducciones e interpretaciones las generó un modelo y ningún especialista las ha revisado.
- Coordenadas de los lugares: Wikidata (CC0). Mapa base: Natural Earth (dominio público).
- Tipografías (EB Garamond, Frank Ruhl Libre): SIL OFL 1.1, con sus licencias en `public/fonts`.

Para citar este trabajo, consulta `CITATION.cff` o usa su DOI, que siempre lleva a la versión más reciente archivada en
Zenodo: [10.5281/zenodo.24899326](https://doi.org/10.5281/zenodo.24899326).
