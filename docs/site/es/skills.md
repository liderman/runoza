---
title: "Habilidades y conjuntos"
---

Una habilidad es un conjunto de instrucciones que puedes reutilizar en conversaciones. Por ejemplo, una habilidad de revisión de informes podría verificar el período, las unidades y los totales cada vez. Un conjunto instala varias habilidades juntas. Para conectar sistemas externos, configura [herramientas MCP](guide:extensions/) por separado.

## Encuentra y prueba una habilidad

1. Abre **Extensiones → Habilidades** o **Extensiones → Conjuntos de habilidades**. Busca por tarea, autor o título. La búsqueda también coincide con los nombres de los miembros. Filtra por categoría, fuente o estado de instalación.
2. Selecciona una tarjeta para leer la descripción e instrucciones Markdown, inspeccionar al autor, versión, metadatos y herramientas, o descargar archivos. Abre un miembro de un conjunto o ve qué conjuntos incluyen una habilidad. Usa el corazón en una tarjeta o en el diálogo de detalles para añadirlo a **Me gustos**. Las habilidades y los conjuntos tienen clasificaciones independientes. Selecciona el corazón nuevamente para eliminar tu like. También puedes ordenar por nombre.
3. Elige **Instalar** para que el agente pueda encontrar la habilidad. Para tareas frecuentes, selecciona **Fijar**. En la lista fijada y en los resultados de búsqueda, el agente solo ve nombres y descripciones. Si elige una habilidad, la ejecuta por nombre en un subagente. Este recibe las instrucciones y devuelve un informe. Al desfijar la habilidad, sigue instalada.
4. En una conversación, abre el menú de añadir → **Habilidades** y selecciona **Probar**. Edita el prompt sugerido antes de enviar. Para proporcionar instrucciones explícitamente para una sola vuelta, escribe `/` al inicio de un mensaje, selecciona una habilidad con las teclas de flecha y Enter, luego añade argumentos. Escape cierra la lista. Si los nombres coinciden, selecciona el comando con el prefijo correcto. Para nombres inadecuados como comandos, Runóza genera un comando desde el ID de versión.

Puedes describir el resultado sin usar un comando `/`. El agente puede elegir una habilidad si sus instrucciones o recursos ayudan a obtenerlo. Por ejemplo, «Crea una presentación de tres diapositivas» puede requerir `presentations`. Para «Sugiere un título para mi presentación» suele bastar una respuesta de texto. Fijar una habilidad la hace visible y permite que el agente decida si usarla. Selecciona `/presentations` para incluir sus instrucciones explícitamente.

Puedes incluir explícitamente hasta 10 versiones de habilidades en una sola solicitud. Sus instrucciones pueden sumar hasta 64.000 caracteres después de la sustitución de argumentos. El anclaje se maneja por separado.

Puedes pedirle al agente que encuentre e instale una habilidad o un conjunto y utilícelo en la misma ejecución. La instalación no otorga permisos de comando o de dispositivo. El agente no puede instalar o publicar habilidades en modo planificador.

## Explora el catálogo integrado

Las nuevas instalaciones incluyen seis conjuntos instalados y anclados que contienen 24 habilidades. Un administrador puede ajustar estos valores predeterminados.

El conjunto de ingeniería de software incluye [artifacts](guide:artifacts/) con seis herramientas fijadas.

El conjunto Data analysis incluye [widgets](guide:widgets/) para crear respuestas interactivas.

| Conjunto | Ejemplos |
| --- | --- |
| Documentos de Office: | Crea o inspecciona archivos XLSX, PPTX, DOCX y PDF. Las bibliotecas relevantes deben estar disponibles en el espacio de trabajo. |
| Ingeniería de software | Explora el código, corrige un error, revisa los cambios, escribe pruebas, reproduce el comportamiento, prepara entornos de prueba o planifica una arquitectura. |
| Investigación | Encuentra fuentes en la web, compara la evidencia y prueba hipótesis. |
| Imágenes | Genera, analiza o procesa imágenes. |
| Navegador y computadora | Trabaja con una pestaña del navegador o una ventana de Mac compartida. |
| Análisis de datos | Procesa archivos grandes, reconcilia registros y crea gráficos. |

Si una habilidad requiere acceso al navegador, generación de imágenes o comandos, habilita la función relevante y verifica el acceso en el chat objetivo primero.

### Presentaciones en HTML, PDF y PowerPoint

En el modo Código, elige `/presentations` o describe la tarea a un modelo que pueda usar herramientas. Por ejemplo, «Crea tres diapositivas sobre la prueba piloto. Compara los 80 pedidos de enero con los 100 de febrero. Usa un fondo oscuro y guarda la presentación en HTML». Después puedes pedir «Conserva los datos, usa un fondo blanco con detalles en cobre y guarda nuevas copias en HTML, PDF y PPTX editable».

La habilidad incluye un generador en Python, cuatro temas iniciales y un ejemplo. Puedes personalizar los colores, las fuentes, las imágenes y la distribución. El HTML funciona sin conexión. Avanza con las flechas, los botones o un gesto de deslizamiento. El generador solo guarda las notas del ponente en el JSON de trabajo y en el PPTX.

Sube el original a Archivos en el [espacio de trabajo](guide:workspace/) (hasta 10 MiB) o usa un archivo de la carpeta conectada. Indica la ruta y el formato de salida. Adjuntar el resultado al chat puede requerir confirmación. En la vista web sin scripts puedes desplazarte por las diapositivas. Las páginas PDF se importan como imágenes de forma predeterminada. Si el PDF tiene texto seleccionable, puedes pedir que se reconstruyan las diapositivas a partir del texto. Los escaneos pueden requerir OCR. De otros archivos HTML con una sección `section` por diapositiva se puede recuperar el texto. Revisa el resultado. Los patrones de PowerPoint, las animaciones y los formatos complejos pueden cambiar. Los gráficos y las tablas importados pueden convertirse en texto.

Los comandos requieren acceso al espacio de trabajo y siguen las reglas habituales de aprobación. No se necesita un paquete ofimático. El terminal compartido incluido ya tiene las bibliotecas. En local basta Python 3 para HTML sencillo. Las imágenes requieren Pillow, PPTX requiere python-pptx y la salida PDF usa WeasyPrint y pypdf. Para importar páginas PDF como imágenes, añade pdftoppm o pypdfium2 a pypdf. Comprueba las fuentes de tu idioma. El [modelo revisor](guide:review/) puede evaluar la copia de un script integrado con su nombre original en un archivo nuevo en la raíz del espacio de trabajo. La ejecución se evalúa por separado.

## Escribe instrucciones personales o de proyecto

Ve a **Extension → Versiones → Crear habilidad**. Introduce un nombre de hasta 100 caracteres, como `weekly-review`. Para un comando de coincidencia, usa letras minúsculas en inglés y dígitos, separando palabras con guiones. Una descripción de hasta 500 caracteres es opcional y ayuda al agente a seleccionar la habilidad. El público predeterminado es solo tú. Para compartir, selecciona miembros del proyecto y un proyecto donde puedas escribir, o toda la organización.

En **Instrucciones**, describe los pasos, comprobaciones y salida en hasta 32.000 caracteres. Por ejemplo, “Verifica el periodo de informe y los totales contra la hoja de cálculo de origen. Lista las discrepancias con los números de fila. Si la hoja de cálculo falta, pídela.” Selecciona **Publicar**. El público elegido puede leer el contenido.

Los propietarios pueden seleccionar **Nueva versión**, editar las instrucciones y publicar para la misma audiencia. Bajo **Versiones**, elija una versión y seleccione **Comparar con la versión anterior**. La vista previa no cambia nada. **Fijar esta versión para mí** habilita esa versión para su cuenta. Una ejecución ya en progreso mantiene su propia captura de versión.

Para una habilidad de texto, **Nueva versión** abre el editor de instrucciones con un límite de 32.000 caracteres. Para una habilidad empaquetada, suba el paquete completo revisado, incluidos los archivos de soporte. La audiencia y las versiones anteriores se conservan. Para una fuente local, también puede usar **Importar / actualizar** con el mismo alcance. Una publicación separada crea una nueva entrada.

## Publicar una habilidad o conjunto para todos en la organización

1. Ve a **Extensiones → Habilidades → Publicar habilidad**. Elige un ZIP, una carpeta o varios archivos. Incluye exactamente un `SKILL.md`, al nivel superior o dentro de una carpeta común. Elige una carpeta o ZIP para preservar rutas como `scripts/check.py`. Seleccionando archivos individuales se conservan solo sus nombres.
2. Revisa el anteproyecto del nombre, descripción, instrucciones, metadatos y `allowed-tools` extraídos de `SKILL.md`. Elige una categoría de la lista fija. Una categoría desconocida predetermina a **General**. Revisa los archivos, incluidos los scripts, y elimina información privada y credenciales. Solo **Publicar** los sube y los comparte con la organización.
3. Para agrupar habilidades, abre **Conjuntos de habilidades → Crear conjunto**. Introduce un nombre de hasta 100 caracteres, una descripción Markdown de varias líneas de hasta 4.000 caracteres y una categoría. Vea una vista previa de la descripción. Selecciona 1–256 habilidades compartidas en la lista. La búsqueda conserva las selecciones anteriores. Los conjuntos no pueden incluir otros conjuntos.:

Puedes pedirle al agente que publique una habilidad de texto o un conjunto. Usa el formulario de publicación para incluir archivos. [Se aplican las reglas de aprobación de acciones](guide:permissions/). El acceso completo permite la publicación sin una solicitud adicional.:

Runóza pide al agente que escriba los nombres, las descripciones y las instrucciones de las nuevas habilidades en inglés. Puedes solicitar la habilidad y recibir los resultados en tu idioma.

En `description`, explica brevemente cuándo usar la habilidad y qué permite conseguir. Ten en cuenta las peticiones que omiten el formato de archivo. Prueba con una tarea real y con una petición similar que solo necesite una respuesta breve.

## Importar un paquete:

Crea una carpeta `weekly-review` con un archivo UTF-8 llamado `SKILL.md` en su raíz.:

```markdown
---
name: weekly-review
description: Use this skill to check a weekly report for dates and totals that differ from the source records.
category: Business
metadata:
  author: Operations team
  version: "1.0"
allowed-tools: read_file
---
Review the report for $ARGUMENTS. Compare dates and totals with the source.
List discrepancies and the row numbers where you found them.
```

1. Abre **Extensiones → Gestionar → Catálogo**. Elige **Importar carpeta** o **Importar ZIP**. Se admite una carpeta envolvente dentro del ZIP. Puedes organizar los archivos de soporte en `references/`, `assets/` y `scripts/`.
2. Revisa los nombres de archivo y el tamaño. Manténlo personal o selecciona un proyecto. **Importar y habilitar** sube el paquete a tu servidor y lo habilita sin fijarlo. La importación nunca ejecuta scripts.
3. En un chat con acceso a los archivos relevantes, prueba `/weekly-review April 1–7`. El texto del argumento reemplaza `$ARGUMENTS`.

El agente que ejecuta la habilidad recibe las rutas de los archivos del paquete y puede leer el texto con `skills_resource`. En modo Código, el agente puede usar `skills_copy` para copiar un script y sus entradas en el espacio de trabajo, luego invocar su intérprete en un comando separado. Esto requiere el intérprete y los permisos apropiados. La importación nunca ejecuta código.

**Si la importación falla**, revise el encabezado entre las líneas `---`. Incluya `name` (hasta 64 letras minúsculas y dígitos, con guiones bajos opcionales entre palabras) y un `description` no vacío (hasta 1.024 caracteres). Agregue instrucciones no vacías después de la línea de cierre `---`. En `metadata`, utilice un mapeo plano con valores de texto, número o booleano. Los límites son 128.000 bytes para `SKILL.md`, 128 archivos, 10 MiB por archivo y 20 MiB por paquete. Elimine archivos ocultos, rutas inseguras y nombres duplicados insensibles a mayúsculas/minúsculas.

Set `disable-model-invocation: true` solo para invocación manual. Esto también impide fijar. Set `user-invocable: false` para ocultar la habilidad del menú `/` y desactivar **Intentar**. Desactivar tanto la invocación automática como la manual impide el uso desde la interfaz de chat. En `allowed-tools`, proporcione hasta 128 nombres de hasta 256 caracteres cada uno como una lista o una cadena separada por espacios o comas. Esto sugiere herramientas sin otorgar acceso. Runóza no ejecuta los campos `hooks`, `context` ni `agent`.

En la aplicación de escritorio, abra **Extensiones → Gestionar → Fuentes locales** y seleccione **Actualizar**. Runóza verifica `skills` en el directorio de configuración y `.agents/skills` en los espacios de trabajo seleccionados. Elija **Importar / actualizar** para transferir los cambios al servidor. Para la instalación de carpeta, ZIP o Git desde una terminal, consulte la [guía CLI](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources).

### Importar un catálogo de plugins

Para un catálogo de complementos compatible, ejecuta `marketplace inspect ./marketplace.json` en la CLI y revisa las fuentes. El comando `marketplace import ./marketplace.json --apply` procesa directorios locales y repositorios Git HTTPS, importa paquetes de habilidades y guarda `.mcp.json` entradas en la configuración local. Revisa y conecta estas entradas bajo [Fuentes locales MCP](guide:extensions/) antes de usar.

## Configurar predeterminaciones de instalación

Los administradores del sistema pueden abrir **Administración → Habilidades y conjuntos**. Las preferencias de instalación y fijación surten efecto inmediatamente para usuarios existentes y nuevos. Desactivar la instalación automática deja el elemento en el catálogo.

- A este nivel, una preferencia de habilidad individual tiene prioridad sobre un conjunto. Desactivar un conjunto mantiene las habilidades compartidas disponibles a través de otros conjuntos instalados.
- **Usar conjunto predeterminado** borra una configuración individual del administrador. **Restablecer** en el catálogo personal borra tu propia elección.
- En **Extensiones → Gestionar**, verifica el alcance del proyecto y la configuración. Las preferencias de chat tienen prioridad sobre las personales, que a su vez tienen prioridad sobre las del proyecto. Las restricciones de la organización siempre se aplican. Si todas las habilidades están indisponibles, verifica **Administración → Características disponibles → Habilidades**.

## Agregar directorios del servidor

Establece `RUNOZA_SKILL_DIRECTORIES` en rutas absolutas accesibles para el proceso de la API. Separa las rutas con dos puntos en Linux o un punto y coma en Windows. Para Docker Compose, agrega una sección como esta a un archivo de sobrescritura.

```yaml
services:
  api:
    environment:
      RUNOZA_SKILL_DIRECTORIES: /catalog/team
    volumes:
      - ./team:/catalog/team:ro
```

Guarda el archivo desde “Importar un paquete” en `team/weekly/SKILL.md`. Para agregar un conjunto, crea `team/SKILLSET.json`. Los nombres de las habilidades deben ser únicos dentro del raíz. Referencia miembros del mismo raíz.

```json
{
  "name": "Report checks",
  "description": "Reconcile reports with source files",
  "category": "Business",
  "skills": ["weekly-review"]
}
```

Aplica la configuración de la API. Los archivos se comparten con todas las organizaciones en la instalación. Coloca los archivos de soporte en `scripts/`, `references/` y `assets/` junto a `SKILL.md`. Una actualización hace un instantáneo de esos directorios con cada versión de habilidad. Mantén fuera enlaces y datos sensibles. Después de editar, elige **Administración → Habilidades y conjuntos → Actualizar catálogo** y selecciona el filtro **Servidor**. Los cambios crean nuevas versiones. Las entradas eliminadas desaparecen después de un escaneo exitoso. Si cualquier directorio configurado es ilegible o tiene un manifiesto inválido, Runóza mantiene el último instantáneo exitoso de todos los directorios del servidor. Corrige el problema y actualiza de nuevo para publicar cambios de cualquiera de ellos.
