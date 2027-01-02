---
title: "Chat, cola y contexto"
sidebar:
  label: "Chat y contexto"
---

## Enviar una primera solicitud

1. Seleccione **Nueva conversación** en la barra lateral. Solo usted puede acceder a una conversación personal. Para colaborar, inicie en un [proyecto](guide:projects/). La búsqueda de la barra lateral coincide con los nombres de conversación y proyecto.
2. Abra el selector de modelos junto al mensaje. Filtre por proveedor, nombre o ID. Si la lista está vacía, pida a un administrador que [habilita un modelo de chat](guide:models/). Al cambiar de proveedor, recuerde que el modelo seleccionado recibe el contexto de esta rama.
3. Si está disponible el **esfuerzo de razonamiento**, comienza con el predeterminado. Aúllalo para tareas exigentes, permitiendo más tiempo y tokens. Cambiar modelos reinicia el esfuerzo. Para comandos, elige primero [workspace](guide:workspace/) y [approval mode](guide:permissions/).
4. Escribe una pregunta y presiona **Enter** o el botón de enviar. **Shift + Enter** añade una línea. Los mensajes pueden contener hasta 32.000 caracteres. Si el chat no existe aún, el primer mensaje lo crea. Puedes alternar entre chats y volver a cada borrador en la misma ventana hasta que recargues o lo cierres.

Los nuevos chats recuerdan tu último modelo, esfuerzo de razonamiento y modo de aprobación. Las conversaciones existentes mantienen sus propias configuraciones.

Selecciona una imagen en una respuesta para ampliarla o guardarla. HTML se abre en el navegador de escritorio integrado o en una nueva pestaña web. Haz clic derecho para descargar o elegir un navegador en el escritorio. La vista previa soporta archivos HTML independientes de hasta 16 MiB. Excluye archivos vecinos y recursos externos. Las vistas previas web también deshabilitan los scripts.

En pantallas anchas, expande la barra lateral para ver la búsqueda. La búsqueda abarca la lista cargada de hasta 200 chats actualizados más recientemente y 200 proyectos creados más recientemente. Selecciona una carpeta de proyecto para expandir o colapsar sus chats. Usa el icono de nuevo chat junto a su nombre para iniciar una conversación. Cada carpeta lista inicialmente hasta cinco chats. Elige **Mostrar todos** para el resto. Durante la búsqueda, las carpetas se expanden para mostrar todos los chats coincidentes en la lista cargada. Si el nombre del proyecto coincide, verás todos sus chats cargados. **Chats recientes** incluye conversaciones personales y de proyecto ordenadas por última actualización. El estado compacto de la barra lateral se recuerda en este dispositivo. En escritorio macOS, usa **Atrás** y **Adelante** en la barra de título o `⌘ + [` y `⌘ + ]` para volver a páginas recientes.

El menú **+** también ofrece [adjuntos y búsqueda de proyectos](guide:projects/), [habilidades](guide:skills/) y [MCP](guide:extensions/). Elimina las etiquetas no deseadas antes de enviar. Escribe `/` y elige una habilidad disponible para comenzar con instrucciones guardadas.

Cada conversación nueva empieza en modo automático. El agente decide cuándo mostrar un widget. Cambia el modo en **+ → Respuestas interactivas**. [Preguntar sobre un gráfico, una tabla o un formulario](guide:widgets/)

## Dictar un mensaje

Selecciona **Dictar** junto a Enviar y permite el acceso al micrófono. Espera al temporizador, di una frase y selecciona **Listo**. Revisa el borrador antes de enviarlo. Selecciona la X para cancelar la grabación.

[Cómo funciona la dictación](guide:dictation/) · [Activar para tu organización](guide:dictation/#configuración-de-la-organización) · [Solucionar problemas del micrófono](guide:dictation/#solución-de-problemas)

## Aclarar una tarea o colgar una solicitud

Mientras el agente trabaja, envíe una aclaración como “Marque los contratos sin fecha de finalización por separado”. La persona que inició la ejecución puede enviar una actualización de texto solo entre pasos con el mismo modelo, configuración y herramientas. Los adjuntos, referencias de cambios, búsqueda de proyectos y cambios de modelo requieren una ejecución separada. Las actualizaciones no pueden saltar solicitudes anteriores en la cola. Si el agente está esperando una respuesta o aprobación, responda en su tarjeta.

- Abre **Mensajes pendientes** y expande **Configuración de solicitud**. Revisa el modelo, modo, ubicación, adjuntos, habilidades, conexiones MCP y cambia las referencias. En un proyecto, los miembros pueden leer la cola. Solo el autor con acceso de escritura puede editar una entrada. Los dueños y editores del proyecto pueden eliminar entradas o pausar la cola. La cola acepta hasta 100 solicitudes pendientes. Pausar mantiene las solicitudes futuras, incluidas las actualizaciones. Después de una cancelación o fallo, verifica si la cola está pausada. Usa el botón de parada separado para interrumpir la ejecución actual.:
- Si una entrada requiere atención, elija **Editar**. **Guardar y revalidar** conserva sus configuraciones existentes. Para cambiar los modelos, seleccione uno en el chat y elija **Guardar con configuraciones del compositor**. Esto también aplica el esfuerzo de razonamiento actual, modo, habilidades y conexiones MCP. La entrada conserva sus adjuntos, alcance de búsqueda y referencias. Elimine las entradas no deseadas y reanude la cola.
- Si la conexión se interrumpe durante el envío, utilice **Verificar recibo** primero. Si no fue aceptado, elija **Reintentar el mismo envío** para evitar una duplicación.

## Comparar respuestas

Pase el cursor sobre un mensaje o la pestaña de sus acciones. Para prompts largos, elige **Expandir solicitud** para leer el texto completo. **Copiar Markdown** copia el mensaje original completo, incluyendo un prompt colapsado. Un check mark confirma la copia. El botón de copia dentro de un bloque de código copia solo ese bloque.

| Acción | Resultado |
| --- | --- |
| Generar otra respuesta | Obtén una alternativa a la misma pregunta. Seleccionar una versión debajo de la respuesta cambia la rama activa para todos en el chat. El siguiente mensaje continúa desde esa versión. |
| Editar y ramificar | Inicia una nueva rama con un prompt editado. El historial anterior sigue disponible. |
| Rama en nuevo chat | Copia la ruta del mensaje y los adjuntos en el mismo espacio hasta este punto. Una pregunta seleccionada se abre como borrador con sus referencias de cambios. Vuelve a adjuntar archivos y vuelve a seleccionar la búsqueda para esa pregunta. Los procesos y el espacio de trabajo permanecen atrás. |

Usa el menú de título para renombrar la conversación o eliminarla junto con todas sus ramas. Detén el trabajo activo antes de eliminar. Cerrar la pestaña del navegador permite que el trabajo del servidor continúe. Mantén la aplicación de escritorio conectada para comandos locales.

## Revisa el uso y libera el contexto

Abre **Información de la conversación** en el encabezado para ver el último modelo de respuesta, el número de mensajes y ejecuciones, los pasos principales del agente, las llamadas y el uso de tokens reportados por los proveedores. Un guion significa que la información no está disponible.

Abra **Contexto** junto al compositor para inspeccionar instrucciones, definiciones de herramientas, mensajes y resultados. La estimación cubre una solicitud preparada y excluye el borrador actual. Las cifras del proveedor y el reutilización de caché estimada pueden variar.

Elija **Contexto compactado** o envíe `/compaction Keep deadlines, section numbers and unresolved questions`. Los primeros 2.000 caracteres de las instrucciones después del comando se utilizan. Durante una ejecución, la compresión espera hasta un límite de pasos. También se ejecuta automáticamente cerca del límite. El modelo recibe un resumen mientras la historia y los resultados completos de las herramientas permanecen disponibles. Verifique las citas contra los originales. La compresión mantiene el conteo de mensajes sin cambios. Una vez que el chat tenga 1.000 mensajes en todas las ramas, inicie uno nuevo y transfiera un resumen breve. Si la solicitud sigue siendo demasiado grande, elimine los adjuntos y herramientas innecesarios o inicie una nueva conversación.

[Planes, actividad y recuperación](guide:agents/)

## Compartir fotos

Utilice **+ → Adjuntos**, arrastre archivos al compositor o pegue desde el portapapeles. Las imágenes subidas aparecen inmediatamente en el borrador. Revise su orden y elimine archivos adicionales antes de enviar. Un mensaje acepta hasta diez archivos. Utilice PNG, JPEG o WebP estático de hasta 10 MiB y 20 megapíxeles por imagen.

Intente “Cree un salón con la mesa de la primera foto y el sofá de la segunda.” Para un reemplazo, adjunte el original y una muestra. Intente “Reemplace la chaqueta en la primera foto con la chaqueta de la segunda. Mantenga la cara y el fondo.” Para editar un resultado anterior en esta rama, refiérase a esa respuesta y adjunte la nueva muestra.

Para comparar un resultado con su muestra, pregunte: 'Compare the jacket in the latest answer with the second photo. Check the color, cut and pockets.' Para una comparación lado a lado, [configure image analysis](guide:images/) con un modelo que acepte ambas imágenes en una sola solicitud. Durante la edición, el agente también puede comparar un borrador con las entradas originales y una versión anterior si encajan. Activando **Usar máscaras** en un editor compatible permite que el agente se centre en una región específica. Para especificar una región exacta, adjunte un [mask](guide:images/) y identifíquelo por nombre. Al reemplazar un objeto, especifique la escena a mantener y la foto de la que tomar el objeto.

Para una tipografía precisa, pide: 'Usa Python para agregar ¡Feliz Año Nuevo! al último póster y devuelve un PNG.' Con la ejecución de código habilitada, el asistente puede copiar la imagen en el [workspace](guide:workspace/) para procesamiento. Se aplican las aprobaciones habituales de escritura y comandos.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/chat.md)

[Memoria personal y de proyecto](guide:memory/)
