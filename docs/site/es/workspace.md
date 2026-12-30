---
title: "Espacio de trabajo, terminal e historial de cambios"
sidebar:
  label: "Archivos y terminal"
---

Pida a un administrador que habilite **Administración → Características disponibles → Código**. Comience con una copia desechable de un proyecto sin secretos en vivo. En una nueva conversación elija **Trabajar en** antes de la primera ejecución. Inicie una conversación separada para cambiar las ubicaciones más tarde.

## Elija una ubicación

- **Runóza server** funciona desde el navegador y el escritorio. Compose estándar incluye un terminal Linux compartido. Cada usuario tiene un directorio de inicio persistente y cada conversación tiene una carpeta. Los editores en una conversación de proyecto compartido utilizan la cuenta de terminal del propietario de la conversación. Este contenedor comparte un kernel, red y recursos. Úselo con compañeros de equipo de confianza.
- **Local · elegir carpeta…** requiere la [app de escritorio](guide:desktop/). Mantenga el dispositivo conectado. Incluso en un proyecto compartido, solo el propietario del dispositivo puede iniciar una nueva solicitud en una conversación vinculada a una carpeta local. Los comandos se ejecutan con los permisos de su SO. En cualquier ubicación, la shell puede acceder a otros caminos disponibles para su cuenta.

Comenzar con [Pregúntame](guide:permissions/). Pruebe “Lee la prueba fallida, explica la causa y propone una solución antes de editar.” Para revisar varios pasos primero, elija [Modo de planificación](guide:agents/).

## Usar archivos y terminales

1. Abra **Archivos y terminal** en el encabezado de la conversación. Seleccione **Iniciar entorno** si se solicita. Verifique la ruta local o la etiqueta **Servidor Runóza · archivos de esta conversación** en la parte superior.
2. Abre **Archivos**, navega al directorio y selecciona **Nueva carpeta** o **Nuevo archivo**. Introduce un nombre sin ruta. Edita un archivo de texto dentro del límite de 60,000 bytes UTF-8 y elige **Guardar cambios**. Si la versión en disco cambió, compárala antes de escribir de nuevo.
3. Selecciona **Cargar archivos** o arrástralos a la zona de carga. Cada archivo puede tener hasta 10 MiB. En caso de conflicto de nombres, el archivo existente permanece intacto. Renombra el archivo entrante y vuelve a intentar. Elige **Descargar archivo** para obtener un resultado sin publicarlo en el chat.
4. Abre **Terminal → Nueva terminal**. Para una terminal local, aprueba abrirlo en tu ordenador. Los comandos que escribes se ejecutan inmediatamente en cualquiera de los dos objetivos. Alterna entre hasta dos terminales. En Linux, crea un archivo de prueba bajo **Archivos** y usa `ls` para verificar que lo ves. La etiqueta `/workspace/` puede diferir de la ruta real mostrada por `pwd`. Si está desconectado, intenta **Reconectar**. Revisa el resultado del comando anterior antes de repetirlo.
5. Cierra una terminal individualmente o elige **Detener entorno** para terminar comandos y terminales. Reiniciar en esta conversación preserva los archivos. Cerrar el panel solo deja la tarea en ejecución. Los entornos de servidor se detienen después de la inactividad. Revisa **Entorno activo hasta** cuando se muestre, especialmente antes de trabajos largos.

Si el entorno del servidor no está disponible, revise [terminal services](guide:server/). Para trabajo local, revise el estado del dispositivo y la asignación de carpetos.:

## Obtener archivos en una respuesta:

Las subidas al espacio de trabajo están disponibles para los scripts. Utilice [attachments](guide:projects/) para enviar material a un modelo o pedirle que lea una ruta específica. El agente puede copiar adjuntos de imagen de esta rama en el espacio de trabajo. Suba otros originales directamente bajo **Archivos**. Para una foto, intente “Use Python to make a thumbnail of the attached photo and return a PNG.” Se aplican las transferencias y aprobaciones de comandos normales.:

En una respuesta, sigue el enlace al archivo o selecciona **Descargar**. Cada ruta muestra primero su versión más reciente. Amplía **Versiones anteriores** para ver resultados anteriores. Las copias idénticas se agrupan. Un espacio de trabajo personal persistente puede mantener un enlace protegido por checksum al original. Si ha cambiado, descarga la versión actual bajo **Archivos**. Un enlace local requiere la computadora conectada.

## Discutir líneas específicas

Las nuevas ediciones conservan las rutas y los checksums. Solo las entradas antiguas con versiones de texto guardadas soportan comparaciones completas y referencias a líneas. Para ediciones recientes, inspecciona **Archivos** o usa tu historial de control de versiones.

1. Abre **Cambios de archivo → Todos los cambios de ejecución** en una tarjeta de acción y selecciona una ruta. Si la última ejecución utilizó código, también puedes abrir su diario bajo **Archivos y terminal → Cambios de archivo**. Verifica si la escritura fue confirmada. Las observaciones de la shell pueden ser incompletas y pueden no establecer la autoría.
2. Haz clic en un número de línea en el diff guardado y haz clic con Shift en el final del rango. Alternativamente, elige **Antes** o **Después** e introduce los números de línea primero y último desde 1 hasta 4.000 inclusive. Para una línea, introduce su número dos veces. Cambiar de lado borra el rango. Selecciona **Discutir selección**.
3. Añade una pregunta junto a la referencia. Cada mensaje acepta hasta cuatro referencias de hasta 100 líneas y 16 KiB cada una. Cada fragmento proviene de una revisión guardada. Pide al agente que vuelva a leer el archivo para verificar su estado actual.

Si el contenido está disponible, elige **Descargar revisiones guardadas (JSON)**. También puedes usarlo cuando la comparación es demasiado grande para mostrar. Después de 30 días, la limpieza del servidor puede eliminar las revisiones guardadas, haciendo que la comparación y la restauración no estén disponibles. Guarda copias que necesites con anticipación.

## Restaurar un archivo

Para las ediciones recientes, utiliza una copia de seguridad o el historial de control de versiones de tu proyecto. Guarda el archivo actual por separado y compara las revisiones para preservar el trabajo de los colegas. Restaurar un archivo deja efectos externos, como los mensajes ya enviados, en su lugar.

### Para integraciones de API

La interfaz de Runóza no tiene un botón de deshacer. Las entradas antiguas con revisiones almacenadas pueden calificar para la [API del servidor](guide:server/). Ambas etapas predeterminan apagado. Solo se admiten reemplazos confirmados de texto UTF-8 existente con un historial de revisiones continuo. Los nuevos archivos, efectos de shell, ediciones subsiguientes o versiones faltantes pueden prevenir el deshacer de toda la ejecución.

1. Mantenga el entorno activo, espere a que termine el trabajo y cierre los terminales. Se requiere acceso de escritura en el espacio de trabajo. Las carpetas locales requieren el dispositivo conectado del propietario.
2. Solicite una verificación con `POST /api/v1/runs/{id}/rollback-preview` y un UUID único en `requestId`. Lea el resultado con `GET` en el mismo camino con `/{requestId}` añadido. La vista previa deja los archivos sin cambios. Los límites son 25 archivos, 50 cambios y 8 MiB. Verifique el espacio de trabajo, los caminos y las sumas de verificación. La confirmación caduca después de 60 segundos.
3. Solo después de que todas las comprobaciones hayan pasado y la restauración haya sido aprobada, una integración puede enviar `POST /api/v1/runs/{id}/rollbacks` con un nuevo `requestId`, el ID de vista previa en `previewId` y el `confirmation` devuelto. Envía `GET` a la misma ruta. Devuelve tus últimos 50 operaciones para esta ejecución. Busca el `id` devuelto por `POST` en `operations` y revisa cada archivo en `items`. Para resultados parciales, compara los archivos actuales antes de tomar acciones adicionales.:

[Copias de seguridad y actualizaciones](guide:upgrades/)
