---
title: "Contribuir a la documentación"
description: "Cómo editar, traducir y compilar el sitio de documentación de Rapira."
---

El sitio de documentación de Rapira usa Hugo y Pagefind. Cada página es un archivo HTML estático con CSS plano y JavaScript mínimo.

## Estructura del repositorio

El contenido vive bajo `content/` con un directorio por idioma: `en`, `ru`, `es`, `zh` y `pl`.

```text
content/en/docs/     # Documentación en inglés (canónica)
content/en/blog/     # Entradas del blog en inglés
content/ru/          # Traducción al ruso
content/es/          # Traducción al español
content/zh/          # Traducción al chino
content/pl/          # Traducción al polaco
data/nav.toml        # Orden compartido de la barra lateral
i18n/                # Etiquetas traducidas de navegación e interfaz
static/blog/         # Imágenes de portada y figuras del blog
```

El inglés es la fuente canónica. Aplica cada cambio de contenido al inglés y a las cuatro traducciones. No traduzcas identificadores, opciones de CLI, claves de configuración ni código funcional.

## Estilo de escritura

Escribe la documentación en inglés siguiendo ASD-STE100 Simplified Technical English. Usa voz activa y frases cortas. No dividas manualmente las líneas dentro de un párrafo y separa los párrafos con una línea en blanco.

## Funciones de Markdown

### Avisos

Usa la sintaxis de alertas de GitHub: `[!TIP]`, `[!NOTE]`, `[!WARNING]` y `[!CAUTION]`. Añade una primera línea en negrita cuando el aviso necesite un título.

> [!TIP]
> **Título específico**
>
> Incluye consejos prácticos dentro de un bloque de consejo.

> [!NOTE]
> Usa un bloque de nota para contexto adicional.

> [!WARNING]
> Avisa sobre cambios incompatibles o riesgos operativos.

> [!CAUTION]
> Usa este bloque para acciones destructivas o riesgos de seguridad.

### Iconos e insignias de encabezados

Añade atributos de encabezado de Goldmark para destacar secciones importantes. Usa `icon` para un icono SVG en línea (`warning`, `package`, `layers`, `stream`, `bolt` o `download`). Usa `badge` para un banner de sección y una insignia (`breaking`, `major` o una etiqueta personalizada).

```markdown
### Cambios incompatibles {#example-breaking icon="warning" badge="breaking"}

### Nuevo comando de empaquetado {#example-major icon="package" badge="major"}

#### Comprueba esta opción {icon="warning"}
```

#### Ejemplo de aviso {icon="warning"}

#### Ejemplo de función principal {icon="package" badge="major"}

### Bloques de código y pestañas

Usa bloques de código estándar con su lenguaje. Hugo resalta el código al compilar mediante clases CSS de Chroma para que cada tema del sitio aplique sus propios colores automáticamente.

```rust
fn main() {
    println!("Hello from Rapira");
}
```

Usa los shortcodes `code-group` y `code-tab` para mostrar comandos alternativos de una misma tarea:

{{< code-group >}}
{{< code-tab label="Linux" >}}
```bash
curl -fsSL https://rapira.rs/install.sh | sh
```
{{< /code-tab >}}
{{< code-tab label="macOS" >}}
```bash
brew install rapira-rs/tap/rapira
```
{{< /code-tab >}}
{{< /code-group >}}

### Diagramas

Usa shortcodes SVG en línea con variables CSS del tema para que los diagramas se adapten a todos los temas sin bibliotecas de renderizado en el cliente.

{{< build-diagram write="Markdown" build="Hugo + Pagefind" site="Sitio estático" rss="Feed RSS" >}}

### Preguntas desplegables (FAQ)

Usa `<details class="faq-item">` dentro de `<section class="faq-section">` para preguntas opcionales al final de una sección.

<section class="faq-section">
<details class="faq-item">
<summary>¿Necesita el sitio Node.js para compilarse?</summary>
<div class="faq-answer">

No. El sitio se compila con Hugo Extended, Pagefind y Python 3 para los metadatos de lanzamientos.

</div>
</details>
</section>

### Tablas

Usa tablas estándar de GitHub Flavored Markdown.

| Función | Herramienta |
| --- | --- |
| Generación estática | Hugo Extended |
| Búsqueda multilingüe | Pagefind Extended |
| Resaltado de sintaxis | Clases CSS de Chroma |

## Añadir una página

1. Crea el archivo Markdown en `content/en/docs/` y en cada idioma.
2. Añade la entrada en `data/nav.toml` y su etiqueta traducida en cada archivo `i18n/<lang>.toml`.
3. Usa enlaces internos limpios como `/es/docs/configuration/`. La compilación falla si encuentra enlaces internos rotos.

## Añadir una entrada al blog

Crea la entrada en `content/en/blog/<slug>.md` y sus traducciones en `ru`, `es`, `zh` y `pl`. Guarda las imágenes en `static/blog/<slug>/`. Hugo genera las miniaturas del blog automáticamente al compilar.

```yaml
---
title: "Título de la entrada"
date: 2026-01-01
description: "Resumen breve para la lista del blog y RSS."
author: Rapira Team
image: /blog/<slug>/preview.jpg
---
```

Define `imageDark` de forma opcional si la portada tiene una variante para temas oscuros.

## Compilación local

Instala Hugo Extended (`v0.171.0` o superior) y `pagefind_extended`.

```bash
python3 scripts/fetch-releases.py   # Descargar releases y estrellas en data/releases.json.
hugo server                         # Iniciar el servidor local con recarga en vivo.
hugo --gc --minify                  # Compilar el sitio estático en public/.
pagefind_extended --site public     # Generar índices de búsqueda en public/pagefind/.
```
