---
title: "Comportamiento del asistente"
sidebar:
  label: "Configuraciones del asistente"
---

Como administrador del sistema, abra **Configuración → Administración → Asistente**. Seleccione los modelos compatibles y establezca límites para toda la organización. Comience con los valores existentes. Después de realizar cambios, seleccione **Guardar** en la parte inferior de la página.

## Títulos de conversación

- **Auto · fast model** verifica los modelos de chat contra una lista de patrones de ID de prioridad integrada. Si no hay coincidencias, utiliza el primer modelo de chat disponible. Runóza no realiza pruebas de velocidad de respuesta. Verifique el destino debajo del campo, ya que puede cambiar al actualizar el catálogo.
- Seleccionar un modelo específico fija una conexión para los títulos. Por ejemplo, elija un modelo local para conversaciones que deben permanecer en la empresa.
- **Off · fragment de pregunta** utiliza hasta 80 caracteres de la primera pregunta sin una llamada adicional al modelo.

La selección automática y manual del modelo puede enviar hasta 4.000 caracteres del primer mensaje al proveedor seleccionado, incluidos fragmentos de cambios, texto de adjuntos y metadatos de imágenes. Para material privado, elija un modelo de confianza o desactive la generación de títulos. Runóza conserva hasta 120 caracteres de la primera línea del título generado. Si el modelo elegido no está disponible o la solicitud falla, el fragmento de pregunta permanece en su lugar. Para guardar otros ajustes después de desactivar un modelo seleccionado manualmente, elija otro modelo, Auto o Off. Los renombramientos manuales se conservan. Para probar, abra un nuevo chat, envíe una pregunta de muestra corta y verifique su título en la barra lateral.

## Dictado

La dictación está desactivada por defecto. Seleccione una conexión habilitada, ingrese el **ID del modelo** de transcripción y seleccione **Guardar**. Cuando el usuario seleccione **Listo**, este proveedor recibirá la grabación completa. [Configurar y probar dictación](guide:dictation/#configuración-de-la-organización)

## Imágenes

Para **Análisis de imágenes**, seleccione un modelo de chat habilitado que acepte imágenes. La lista incluye también modelos de chat de solo texto. Verifique el soporte de imágenes con el proveedor. **Generación de imágenes** y **Edición de imágenes** requieren las capacidades correspondientes en el [catálogo](guide:models/). Cada configuración es independiente. Seleccione **Apagado** para desactivar una herramienta. Verifique qué proveedor recibirá los archivos antes de activarlo. [Configurar y probar imágenes](guide:images/)

Si el modelo no está disponible, habilite su conexión y su modelo, y vuelva a abrir la página. Alternativamente, seleccione un reemplazo o deshabilite esa herramienta. Resuelva las asignaciones faltantes antes de guardar, incluso al cambiar solo los límites.

## Agente y ejecuciones de hijos

Una solicitud inicia una ejecución. Un paso es una vuelta del modelo, que puede incluir varias llamadas a herramientas. Las vueltas de los hijos no modifican el conteo de pasos del agente principal. El último paso está reservado para una respuesta basada en la evidencia existente. Un valor de 1 deja sin pasos para las herramientas.

| Configuración | Por defecto | Efecto |
| --- | ---: | --- |
| Pasos del agente principal | 2,000 | 0–1.000.000 por ejecución. Cero elimina este límite. |
| Pasos de los hijos | 300 | 0–1.000.000 por lanzamiento de hijo. Cero elimina el límite de pasos. |
| Tiempo de código activo | 360 min | 1–1.440 minutos compartidos entre el agente y sus hijos. Se excluyen las esperas de aprobación. Los hijos dejan de usar herramientas cuando queda el 10% del tiempo compartido. |
| Profundidad máxima de hijos | 4 | 0–16. En 1, solo el agente principal puede delegar. En 2, sus hijos también pueden delegar. |
| Hijos por ejecución | 32 | 0–10.000 en todos los niveles, incluidos los hijos que han finalizado. |
| Respuestas concurrentes | 10 | 1–100 por usuario en todas las conversaciones, incluidas ejecuciones en cola y aprobaciones pendientes. |

Para deshabilitar la delegación, establezca **Profundidad máxima de hijos** o **Hijos por ejecución** en cero. Un **Pasos por lanzamiento de hijo** en cero elimina solo el límite de turnos. Límites más altos pueden provocar llamadas facturables adicionales. Las instalaciones existentes pueden tener valores diferentes, incluidos un valor anterior `RUNOZA_MAX_SUBAGENT_DEPTH`.

Un agente trabaja en cada conversación a la vez. Si el usuario ha alcanzado el límite general, espere a que termine una solicitud o detenga una ejecución no deseada. Revise otros chats para aprobaciones pendientes.

## Almacenamiento, búsqueda e imágenes

| Configuración | Por defecto | Efecto |
| --- | ---: | --- |
| Almacenamiento virtual, MiB | 5,120 | Tamaño total de archivos virtuales del agente en los chats de un usuario. Cada archivo tiene un límite de 10 MiB. Reducir el cupón conserva los archivos existentes y previene escrituras por encima del límite. |
| Contador de archivos virtuales | 10,000 | Al límite, el agente no puede crear nuevos archivos. Puede actualizar los existentes dentro del límite de almacenamiento. |
| Resultados por búsqueda | 10 | 1–100 enlaces por consulta. Sin un límite, el agente solicita hasta cinco dentro de este límite. |
| Caracteres por página | 12,000 | 1–200.000 caracteres al leer una página de resultados de búsqueda. El texto más largo se recorta. |
| Búsquedas y lecturas por minuto | 60 | 0–1.000.000 por usuario. Una búsqueda y dos lecturas de página cuentan como tres solicitudes. Cero elimina el límite de tasa local. Los cupos del proveedor siguen aplicando. |
| Intentos de generación y edición | 6 | 1–100 por ejecución a través del agente y sus hijos. Las llamadas enviadas cuentan incluso en caso de timeout. Las máscaras y el análisis no utilizan este presupuesto. |
| Tokens de salida del análisis | 0 | Texto devuelto por cada llamada de análisis. Cero deja el límite para el proveedor. |

Ambos campos de archivos virtuales aceptan números enteros de 1 a 2,147,483,647. Los tokens de salida del análisis aceptan números enteros de 0 a 2,147,483,647. Los cupos de archivos virtuales no afectan el tamaño de la carpeta local del usuario. [Búsqueda web](guide:browser/) requiere un proveedor de búsqueda separado.

Pruebe cambios en una nueva ejecución. Cada ejecución captura presupuestos de pasos y tiempo, configuraciones de delegación, cupos de archivos y límites de búsqueda al inicio. El modelo de análisis de imágenes y su límite de salida se leen en el momento del análisis.
