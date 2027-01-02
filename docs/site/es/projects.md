---
title: "Proyectos, archivos y búsqueda"
---

Inicia un chat fuera de un proyecto para mantenerlo privado. El icono de personas indica proyectos compartidos con miembros de la organización. No hay enlaces públicos a los chats.

## Mover o compartir un chat

Abre **… → Mover o compartir chat** en la cabecera. Elige un proyecto y revisa sus miembros o crea uno allí mismo con el correo de acceso y el rol de cada colega. Para sacar el chat del proyecto, elige una conversación personal. Debes ser propietario del chat y de los proyectos implicados.

Revisa todas las ramas antes de confirmar. El destino determina el acceso a todo el historial, los [comentarios de los widgets](guide:widgets/) y el espacio de trabajo. Los participantes anteriores sin acceso al destino lo pierden, pero conservan sus copias. Los archivos de la biblioteca se quedan en su espacio original. Los adjuntos anteriores dejan de estar disponibles en el nuevo espacio, aunque las respuestas pueden conservar citas. Termina las tareas, vacía la cola, cierra las terminales y desvincula las carpetas locales y tareas programadas activas antes de mover el chat.

## Configurar un proyecto compartido

1. Selecciona **Proyectos** en la barra lateral. En la página **Proyectos y archivos**, selecciona **Crear proyecto**. Asigna un nombre reconocible de hasta 160 caracteres, como “Contratos 2026”.
2. Opcionalmente, agregue hasta 16.000 caracteres de instrucciones, como “Cite the contract clause for each deadline. Say when a date is missing.” Deje esto en blanco para no agregar instrucciones de proyecto. Los dueños y editores pueden cambiar el nombre y las instrucciones en la pestaña **Instrucciones**. Las ejecuciones ya iniciadas mantienen sus instrucciones originales. Cambiar las instrucciones puede pausar la [queue](guide:chat/) para solicitudes pendientes. Revise la solicitud y guárdela nuevamente.
3. Abra **Miembros**, ingrese el correo electrónico de un miembro existente de la organización, elija un rol y seleccione **Conceder acceso**. Esto incluye conversaciones anteriores. Pida a un [administrador crear una cuenta](guide:team/) primero si es necesario.
4. Inicie un chat desde la pestaña de conversaciones del proyecto o su grupo en la barra lateral. Verifique el nombre del proyecto antes de enviar.

| Rol | Acceso |
| --- | --- |
| Vista previa | Leer conversaciones, visualizar y descargar material |
| Editor | También participar en chats y editar instrucciones, archivos, índices y colecciones |
| Propietario | También gestionar el acceso y eliminar todo el proyecto |

Un administrador necesita membresía en el proyecto para ver material privado. Para cambiar un rol, ingrese el mismo correo electrónico, elija el nuevo rol y seleccione **Conceder acceso** nuevamente. Utilice **Quitar acceso** en la lista de miembros para revocar el acceso. Las copias ya descargadas permanecen con el destinatario. Antes de que los editores ejecuten comandos, revise [confianza del proyecto](guide:permissions/) y [cuya cuenta ejecuta la shell](guide:workspace/).

## Elija cómo compartir un archivo

| Objetivo | Acción |
| --- | --- |
| Almacenar un archivo o compartir una descarga | Elige **Archivos → Cargar archivos**. Una carga de biblioteca por sí sola no incluye el contenido en un prompt. |
| Envía un texto específico o una imagen | Abre **+ → Adjuntos**. Elige archivos de proyecto en un chat de proyecto o archivos personales en un chat privado. Revisa los adjuntos junto a tu mensaje. |
| Pregunta sobre un documento largo | Para un PDF, usa [búsqueda de proyecto](#verificar-una-cita). Un adjunto regular no extrae el texto del PDF. El modelo recibe los pasajes que coinciden con tu búsqueda. |
| Procesa datos con un script | Carga en el [espacio de trabajo](guide:workspace/), que tiene almacenamiento separado. |

Los archivos personales y cada proyecto listan hasta 200 subidas recientes. Los archivos más antiguos aún cuentan hacia los cupones. Los archivos de la biblioteca deben estar vacíos y tener un máximo de 64 MiB cada uno. Cada subidor tiene un cupón de 1 GiB y 1.000 archivos, incluidos los archivos de proyecto, revisiones almacenadas y subidas sin finalizar. Cuando un agente almacena un archivo de resultado, se verifican los mismos umbrales en toda la organización. Por lo tanto, el guardado puede fallar incluso si queda espacio en su cupón personal. Si alcanza el cupón, elimine los archivos no utilizados y permita tiempo para la limpieza del almacenamiento.

Para la vista previa de texto y adjuntación directa, use UTF-8 sin caracteres nulos, hasta 1 MiB y 60.000 caracteres. Las extensiones compatibles son TXT, MD, CSV, JSON, JSONL, YAML, YML, XML, LOG, TS, TSX, JS, JSX, PY, GO, RS, JAVA, C, H, CPP, CSS, HTML, SQL y SH. Un mensaje acepta hasta diez archivos. El texto combinado, nombres de archivos y metadatos deben caber dentro de 60.000 caracteres. Divida entradas más grandes en varios mensajes. [Image limits](guide:images/)

## Verificar una cita

1. Un administrador de organización habilita **Características disponibles → Búsqueda de documentos del proyecto**. Suba TXT, MD o un PDF con texto seleccionable al proyecto. TXT y MD usan los límites de vista previa de 1 MiB y 60.000 caracteres. Ejecute OCR en escaneos primero.
2. Elija **Hacer buscab**le desde el menú de archivos. Para un PDF, espere a que aparezca **Buscab**le en el proyecto. Si el procesamiento falla, elija **Reintentar indexación**. Divida documentos con más de 1,000 páginas, un millón de caracteres extraídos o 10,000 pasajes.
3. Para reducir el alcance, elija **Crear colección**, ingrese un nombre de hasta 120 caracteres y seleccione archivos. El selector muestra archivos TXT, MD y PDF listos de las últimas 200 subidas al proyecto. Una colección puede contener hasta 1,000 archivos. Los nombres deben ser únicos dentro del proyecto, independientemente de la mayúscula o minúscula. Puede guardar una colección vacía y rellenarla más tarde. Abra una colección por nombre para editar la membresía. Solo aparecen archivos indexados en los resultados. Las colecciones reducen la búsqueda. Todos los miembros del proyecto aún pueden descargar archivos fuera de la colección seleccionada.
4. En una conversación de proyecto, elige **+ → Buscar archivos del proyecto** y selecciona todos los archivos o una colección. Pregunta: «¿Cuánto antelación debemos dar al proveedor antes de la renovación? Cita la fuente». La búsqueda se aplica a este mensaje. Elimina la ficha de búsqueda para cancelarla antes de enviar.
5. La búsqueda utiliza las primeras 64 palabras de tu pregunta, coincide términos en inglés y ruso y envía hasta cinco pasajes coincidentes al modelo. Abre un número de cita. Verifica el nombre del archivo, la página del PDF y los párrafos circundantes. Si no hay coincidencias, revisa el estado de la colección y el índice, luego intenta la formulación exacta del documento.

La repetición utiliza el índice actual y los miembros actuales de la colección seleccionada. **Eliminar de la búsqueda del proyecto** conserva el documento. Eliminar una colección conserva sus archivos. Elija un alcance válido de nuevo antes de buscar.

## Antes de eliminar

Eliminar una conversación preserva los archivos de biblioteca independientes. Eliminar un archivo elimina el acceso al original y puede romper las citas. Las respuestas existentes pueden conservar las citas. Eliminar un proyecto elimina todas sus conversaciones y archivos para cada miembro. Detenga las respuestas activas y descargue lo que necesita primero. La [exportación de cuenta](guide:team/) lista archivos. Descargue sus contenidos por separado.

[Memoria personal y de proyecto](guide:memory/)
