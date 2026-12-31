---
title: Respuestas interactivas
---

## Preguntar sobre un gráfico, una tabla o un formulario

Pide «Muestra los pedidos en un gráfico interactivo. Enero 100, febrero 120 y marzo 84». De forma predeterminada, el agente decide cuándo usar un widget. En **+ → Respuestas interactivas** puedes elegir **Widgets a petición** o **Solo texto**. La elección se guarda en este dispositivo solo para esta conversación. Cada conversación nueva empieza en modo automático. El modelo debe admitir herramientas. Puede insertar varios widgets entre párrafos.

Si queda poco espacio en el contexto del modelo, Runóza acorta las descripciones de las herramientas de widgets. Si aun así no caben, el agente puede responder con texto. Para vistas complejas, prueba un modelo con una ventana de contexto mayor.

Si ya tienes los datos en un archivo de la conversación, pide al agente que lo use. Puede guardar una copia de una página HTML autónoma o de una matriz JSON de paneles. Los cambios posteriores en el archivo no afectan a las respuestas previas. En las tablas puedes pedir que corrija una sola celda.

![Elige una barra para preguntar por esa semana. Actualiza el gráfico en la siguiente respuesta o publica una copia privada.](/widgets-es.webp)

Para elegir un valor, pulsa un punto o una celda en **Ver datos**. No escribas contraseñas en los widgets.

Pulsa **Seleccionar varios** o mantén Ctrl (⌘ en Mac) al hacer clic para añadir o quitar barras o filas. Mayús selecciona un intervalo de hasta 100 filas en el orden visible. Pregunta sobre la selección para adjuntarla. El signo de interrogación abre la ayuda del widget.

El formulario prepara un borrador con la acción y los valores. Revísalo, edítalo si quieres y pulsa **Enviar**. Publica el resultado. Un artefacto independiente no puede consultar al agente. La versión original parte de los valores iniciales de la revisión visible. Publicar la vista actual aplica filtros, orden y controles compatibles a la copia.

Al cambiar un control deslizante, casilla o lista de un widget HTML autónomo se añade al borrador una breve vista previa de los controles y números mostrados. Revísala o quítala antes de enviar. Para más detalles, selecciona un área y adjunta una captura. Todos los [miembros del proyecto](guide:projects/) pueden leer los comentarios. El propietario y los editores pueden responder.

## Actualizar y comentar

Pide «Cambia marzo a 96 y conserva los demás meses». La respuesta siguiente tendrá una versión nueva. La original conserva 84. Compara versiones desde la cabecera. Los filtros y campos son personales. Los editores de un proyecto compartido pueden comentar una selección, responder y resolver el hilo. Añade el comentario a la pregunta para compartirlo con el agente.

## Copiar y publicar

Al copiar la respuesta obtienes Markdown con el resumen original y tablas pequeñas. Las grandes se abrevian. El menú exporta la vista actual, con CSV para datos y SVG para gráficos. La imagen de HTML depende del contenido. Pulsa **Publicar como artefacto**, revisa la versión y los valores y envía la solicitud en modo Código con MCP activo. Consulta los [permisos del artefacto](guide:artifacts/). El HTML se ejecuta en un marco aislado. Las aplicaciones MCP externas requieren una vista autónoma compatible y solo exportan el resumen.
