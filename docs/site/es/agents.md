---
title: "Planes, actividad y recuperación"
sidebar:
  label: "Planificación y ejecución"
---

Para acordar cambios con anticipación, seleccione **Modo agente → Modo plan** junto al mensaje. Utilice una [conversation](guide:chat/) para preguntas ordinarias o cree una [task](guide:schedules/) para trabajo programado.

## Aprobar un plan

1. Seleccione un [workspace](guide:workspace/) con ejecución de código disponible. Si el modo plan no está disponible, revise la función **Código**, la permisos de carpeta y la conexión al entorno.
2. Habilite el modo plan y exprese el objetivo, por ejemplo: “Encuentre por qué falla la prueba. Propone la corrección más pequeña y cómo verificarla”. El agente puede leer archivos, buscar e inspeccionar herramientas disponibles. Los comandos, escrituras en el espacio de trabajo, llamadas a herramientas MCP y la creación de imágenes no están disponibles durante la planificación.
3. Abre el plan. Si no hay plan y **Crear plan** está disponible, puedes escribirlo tú mismo. En **Editar plan**, introduce un objetivo de hasta 2.000 caracteres y entre uno y veinte pasos de hasta 500 caracteres cada uno. Solo un paso puede estar **En progreso**. Un paso **Bloqueado** requiere una razón de hasta 1.000 caracteres. Guarda los cambios. Si otro editor actualizó el plan, carga la versión guardada y repasa nuevamente.
4. Revisa el [modo de aprobación](guide:permissions/) y elige **Aprobar y comenzar**. Guardar cambios por sí solo no inicia la ejecución. Solicita un nuevo plan si la rama o el espacio de trabajo cambiaron. Amplía los pasos durante la ejecución para seguir el progreso.

## Lee la actividad

Revisa el estado de la conversación en la barra lateral. Amplía los detalles debajo de un mensaje para llamadas a herramientas, argumentos, resultados y cualquier razonamiento devuelto por el proveedor. El tiempo transcurrido puede incluir tiempos de espera. Si haces scroll hacia arriba, elige **Mensajes más recientes** para reanudar la lectura de la respuesta.

| Estado | ¿Qué hacer |
| --- | --- |
| En cola | Revisa la [cola de conversación](guide:chat/) para una pausa y el límite de ejecuciones concurrentes en [Asistente](guide:assistant/). |
| Esperando aprobación | Revisa la acción propuesta y sus parámetros. Acepta o declínalas. Puedes explicar un rechazo. |
| Necesita tu entrada | Respuesta en el formulario de herramienta o declínala. Un mensaje regular puede estar en cola mientras la herramienta espera. |
| Esperando dispositivo | Vuelve a conectar la misma computadora y revisa la concesión de carpetas. Para tareas locales, revisa también la política de desconexión. |
| Acción completada | Lee la salida. Revisa el código de salida de un comando o inspecciona [cambios en el archivo](guide:workspace/). Pide al agente que verifique el resultado si es necesario. |

Abre **Últimas solicitudes de ejecución** en la información de la conversación para ver qué solicitud falló. Puedes ver su estado, la razón de parada, el límite de salida y cualquier conteo de tokens reportado por el proveedor. Los intentos de reintentos y la compresión de historial cuentan como llamadas al modelo. No consumen pasos del agente, pero el proveedor puede cobrar por ellos. Para más de 100 entradas, elige **Más intentos** para cargar la siguiente página.

## Verificar resultados del comando

Expand the command in the reply of the agent. Los comprobados reconocidos utilizan el código de salida para informar del resultado. Cero significa que el comando se ejecutó con éxito. Amplía la salida para verificar qué pruebas se ejecutaron, pasaron o se saltaron. Si ves **Comprobado no ejecutado**, examina la razón y pide que el comprobado se ejecute por separado sin filtrar fallos. Para resultados desconocidos, examina primero el entorno.

## Lectura paralela

Si un administrador activó [`RUNOZA_READ_BATCH`](guide:server/), el agente puede agrupar hasta ocho lecturas independientes. Pruebe: “Compare the saved results from two calls and look up skills for the report.” Hasta tres operaciones se ejecutan simultáneamente. Las lecturas soportadas incluyen resultados guardados, búsquedas de habilidades y herramientas MCP, y esquemas MCP. Abra **Lecturas paralelas** para verificar el tiempo y el estado de cada operación. Si una falla, puede solicitar ese elemento nuevamente.

## Delegue parte del trabajo

Identifica tareas independientes y el resultado que necesitas. Prueba a decir: “Pide a un subagente que inspeccione la gestión de errores y a otro que revise las pruebas. Combina sus hallazgos en una lista de brechas.” Amplía la actividad de un asistente para ver su asignación, llamadas al modelo y respuesta. Para un procedimiento repetible, especifica una [skill](guide:skills/). Con `run_skill`, el asistente recibe instrucciones y rutas de archivo desde la versión seleccionada. Puede leer referencias y, en modo Código, copiar un script en el espacio de trabajo. Ejecutarlo requiere los permisos habituales.:

La delegación depende de [la cantidad de subagentes y la profundidad](guide:assistant/). Cuando el agente trabaja exclusivamente en ventanas nativas o restringe una revisión de fuente a `read_file`, la delegación y las lecturas paralelas no están disponibles. Las llamadas adicionales pueden generar cargos. Si [la investigación solo de lectura](guide:server/) está habilitada, pide a un asistente que investigue una pregunta específica y cite las rutas de archivo. El asistente solo puede leer y reportar al agente principal. Detener el trabajo cancela toda la ejecución. Verifica las escrituras y los resultados de prueba por separado.

## Revisa resultados grandes

Cuando la salida de la herramienta es demasiado grande, el agente puede guardarla en un archivo de conversación y leerla en partes. Prueba: “Encuentra todas las ocurrencias de timeout en el último resultado de la herramienta guardado y muestra las líneas circundantes.” Esto evita llamar al servicio nuevamente.

Las rutas bajo `runoza-files/` se refieren a notas y resultados para este usuario en esta conversación. Cada archivo puede tener un tamaño máximo de 10 MiB. [La configuración del asistente](guide:assistant/) limita el tamaño total. Estos archivos sobreviven a la compactación, funcionan sin terminal y se eliminan con la conversación. Para scripts, pide al agente que exporte un archivo a una carpeta de espacio de trabajo existente. Se aplican permisos de escritura normales. Si se agota el cuota, pide al agente que lea el resultado del historial de acciones.:

## Recuperar trabajo interrumpido

Revisa primero la última entrada de actividad. Rechazar un error preserva el registro. Después de perder la conexión, abre la misma conversación y deja que el estado se actualice. Usa el botón de detener junto al editor para interrumpir el trabajo intencionalmente. Las acciones completadas permanecen en vigor.:

Con el [model journal](guide:server/) habilitado, Runóza puede reanudar algunos ejecuciones interrumpidas desde resultados guardados sin volver a ejecutar las acciones completadas. La recuperación automática puede bloquearse si ya se mostró una respuesta parcial o cambió el esquema de la herramienta. Para resultados incompletos o desconocidos, revise archivos, comandos y servicios externos antes de intentar de nuevo. Si la última respuesta en esta rama alcanzó un límite de tiempo o de pasos, **Continuar tarea** envía una solicitud fresca para reutilizar los resultados existentes y completar el trabajo restante. **Generar otra respuesta** solicita una nueva respuesta y puede provocar más llamadas a herramientas.
