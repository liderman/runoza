---
title: "Tareas programadas"
---

Una tarea ejecuta un prompt guardado en segundo plano. Por ejemplo, resumir las decisiones de la semana en un chat de proyecto cada viernes a las 17:00. Comienza con una ejecución manual para verificar las fuentes, el acceso y el destino del resultado.

Un administrador habilita **Tareas programadas** y **Chat** bajo **Administración → Características disponibles**. Los comandos también requieren **Código**. Si **Crear tarea** no está disponible, verifica que al menos un [model](guide:models/) esté habilitado. Tanto el servidor como el trabajador de fondo deben estar ejecutándose.

## Crear una tarea

Abre **Tareas → Crear tarea**. El editor tiene cuatro pasos. Selecciona el título o número de un paso para volver a él.

### 1. Tarea

- **Nombre** acepta hasta 100 caracteres. Puedes buscar por este nombre, que también se convierte en el título de las nuevas conversaciones de resultados.
- **¿Qué hacer** acepta un prompt de hasta 32.000 caracteres. Especifica la fuente, el periodo y la salida. Por ejemplo, “De los mensajes en este chat de los últimos siete días, lista decisiones, dueños y preguntas abiertas. Señala la información faltante. Deja los sistemas externos sin cambios.”
- El **Modelo** y el proveedor se guardan con la tarea. Si el modelo deja de estar disponible, elige otro.
- La configuración predeterminada de **Herramientas** es **Sin comandos del espacio de trabajo**. Las conexiones HTTP MCP habilitadas permanecen disponibles. Para comandos, elige **Commands on the Runóza server** o selecciona un chat con una carpeta local en el siguiente paso.
- **Extension**es muestra las habilidades [disponibles](guide:skills/) y las [conexiones MCP](guide:extensions/). Elige el destino en el paso 2 antes de revisar esta lista. El anclaje entra en efecto inmediatamente para tu cuenta en un chat existente o en tus preferencias personales para un nuevo chat. Eliminar las ediciones de la tarea mantiene los anclajes. Las habilidades exclusivas para el usuario manual y los formularios MCP interactivos no están disponibles en las tareas.

### 2. Ubicación

Para un resumen de los mensajes del chat, elige una **conversación existente**. Cada ejecución continúa su historial en el mismo espacio de trabajo. Para informes independientes, selecciona un **nuevo chat** dentro o fuera de un proyecto. Cada ejecución crea un chat separado. Los destinos de proyecto requieren acceso de escritura. Revisa quién puede ver el resultado en el [proyecto](guide:projects/).

Para una carpeta local, primero selecciónala bajo **Trabajar en** en una [app de escritorio](guide:desktop/) conversación. Elige esa conversación en la tarea. Esto habilita automáticamente los comandos en el dispositivo seleccionado. Si luego eliges una conversación sin carpeta local, los comandos permanecen habilitados y se ejecutan en el servidor. Vuelve al paso 1 para deshabilitarlos. Deshabilitar los comandos restablece la aprobación a **Pregúntame**. El dispositivo debe estar en línea con la misma carpeta disponible. Una tarea del servidor puede ejecutarse mientras el navegador está cerrado.:

Para los comandos, elige el [modo de aprobación de acciones](guide:permissions/). Cambiar el modo de chat no afecta al modo de tarea guardado.:

| Modo: | Comportamiento: |
| --- | --- |
| Pregúntame | La tarea te espera en el chat cuando se necesita una decisión. Se aplican las reglas guardadas. |
| Aprobame | Disponible con un [reviewer](guide:review/) configurado. Si el revisor solicita una decisión, responderás en el chat. Si un administrador deshabilita al revisor, cambia la tarea a **Pregúntame** antes de su próxima ejecución. De lo contrario, la tarea fallará la validación. |
| Acceso completo | Una vez seleccionados explícitamente, las acciones elegibles pueden ejecutarse automáticamente en cada ejecución de tarea. Las restricciones de proyecto, herramienta y dispositivo siguen aplicándose. |

**Marcar nuevos resultados en Runóza** está activado por defecto. Solo tú ves el conteo de nuevos éxitos y fracasos. Abrir el historial lo limpia. Desactivarlo mantiene los resultados en el historial.

### 3. Tiempo

Deja seleccionado **Solo Manual** para la prueba. Cuando estés listo, elige **Editar** y establece una frecuencia.

| Frecuencia | Qué establecer |
| --- | --- |
| Horario | Minuto de 00 a 59. Un valor de 15 significa 09:15, 10:15 y así sucesivamente. |
| Diario | Hora de 00 a 23 y minuto. |
| Semanal | Día de la semana, hora y minuto. Para el ejemplo, seleccione viernes, 17 y 00. |

Verifique **Zona horaria** y **Siguiente ejecución**. La configuración inicial proviene de su dispositivo. Se mantiene igual cuando viaja o cambia de idioma. Cuando cambian los relojes, las horas locales inexistentes se saltan y las horas repetidas se ejecutan una vez.

### 4. Reglas

Deje **Ejecuciones máximas** vacío para sin límite o ingrese 1–10,000. El total de la vida útil incluye ejecuciones en curso, completadas, fallidas y canceladas, incluidas las iniciaciones manuales y los intentos de repetición. Las ejecuciones pendientes y saltadas no cuentan. La edición mantiene el total. Si se alcanza el límite, eleve o elimine el límite y reanude el calendario.

Por defecto, **Detener el calendario tras un fallo** está desactivado. Activarlo pausa el calendario y cancela las ejecuciones pendientes tras un error. Las ejecuciones omitidas no se cuentan como fallos.

Bajo **Si una ejecución se retrasa**, elija una política para cada situación.

| Situación | Por defecto | Alternativa |
| --- | --- | --- |
| Una ejecución tiene más de dos minutos de retraso, por ejemplo tras una interrupción del servidor | Ejecutar una vez al recuperarse | Omitir hasta la próxima ocurrencia |
| Una ejecución previa de esta tarea o una ejecución en el chat objetivo está activa | Mantener una ejecución pendiente y omitir superposiciones adicionales | Saltar la nueva ejecución |
| Dispositivo fuera de línea | Esperar a la reconexión | Omitir esta ejecución. Los comandos nunca cambian al servidor |

El **tiempo máximo de espera** acepta 1–1,440 minutos y predetermina 60. Esto limita el tiempo de espera antes de iniciar el trabajo cuando un chat está ocupado, se agota la capacidad de solicitudes o un dispositivo está fuera de línea. La ejecución falla cuando se agota el tiempo de espera. [Los límites del asistente](guide:assistant/) rigen el tiempo de ejecución.:

La [cola de mensajes](guide:chat/) es independiente. Si el chat no tiene una ejecución activa pero aún tiene mensajes esperando en una cola no pausada, la tarea puede fallar con `QUEUE_PENDING`. Resuelva cualquier mensaje que requiera atención y deje que la cola termine antes de intentar de nuevo.

Revise el **Plan de trabajo** y seleccione **Guardar**.

## Verifique el resultado y gestione las ejecuciones

1. Busque la tarea por nombre y seleccione **Ejecutar**. Otra ejecución manual no está disponible mientras exista una pendiente o activa.
2. Abre **Historia → Abre conversación**. Revisa la respuesta y las fuentes. Si la ejecución está esperando aprobación, responde en el chat.
3. Para ejecución automática, selecciona **Editar**, elige una frecuencia, guarda y verifica la próxima fecha. Si el calendario está pausado, también selecciona **Reanudar**.

Solo aparecen tus propias tareas, hasta 100 por usuario. El historial muestra las últimas 100 ejecuciones de cada tarea. **Pausar** impide los futuros inicios programados y aún permite ejecuciones manuales. Pausar o guardar ediciones cancela las ejecuciones pendientes. Una ejecución ya en progreso mantiene sus configuraciones anteriores. Usa **Historia → Detener** para detener el trabajo activo o cancelar una ejecución pendiente. Las ejecuciones canceladas cuentan hacia el límite incluso si el trabajo no había comenzado.

Elige **Reintentar** para ejecuciones fallidas, canceladas o omitidas. Los reintentos usan las configuraciones actuales. Revisa cambios en sistemas externos antes de repetir acciones. Si el espacio de trabajo de la conversación cambió, revisa la carpeta en el chat. En el editor de tareas, selecciona temporalmente un nuevo chat, luego selecciona tu conversación de nuevo. Revisa la ubicación de ejecución y guarda.
