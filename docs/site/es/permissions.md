---
title: "Modos del agente y permisos guardados"
sidebar:
  label: "Permisos del agente"
---

Para una primera tarea, seleccione una [carpeta de pruebas](guide:workspace/) y **Pídame**. Pruebe “Encuentre el comando para ejecutar las pruebas en el README. No edite nada ni ejecute las pruebas.” Esto le permite ver qué archivos utiliza el agente antes de conceder acceso más largo.

## Elija un modo de conversación

Abra **Modo agente** junto al cuadro de mensaje antes de enviar una solicitud. Espera a que termine la ejecución actual antes de cambiar los modos de aprobación. En un proyecto se requiere acceso de propietario o editor. El modo de aprobación se aplica a sus propias ejecuciones en esa conversación y se convierte en el predeterminado para nuevos chats. Si falta el menú, pida a un administrador que verifique **Código** o **Conexiones MCP**. El modo de planificación también requiere un espacio de trabajo de servidor configurado o una carpeta local seleccionada.:

| Modo: | Cuándo usarlo: |
| --- | --- |
| **Pregúntame** | Decida usted mismo. Las acciones que requieren consentimiento esperan por usted a menos que una regla existente las cubra.: |
| **Aprobame** | Un [modelo revisor](guide:review/) revisa las acciones elegibles. Usted decide si la revisión no otorga aprobación. Un administrador debe habilitar este modo primero.: |
| **Acceso completo** | El agente puede ejecutar comandos disponibles y utilizar herramientas sin confirmación rutinaria. Elige **Habilitar acceso completo**. El modo permanece activo hasta que lo cambies. |
| **Modo de planificación** | En un espacio de trabajo, explora la tarea y acuerda un [plan](guide:agents/) primero. Elige un modo de aprobación para la ejecución. |

**Acceso completo** respeta aún los bloques explícitos, el acceso al proyecto y las permisos de dispositivo. Los formularios MCP interactivos no están disponibles. Una herramienta puede devolver un error si necesita acceso adicional. [Tareas](guide:schedules/) tienen sus propias configuraciones de aprobación. Cambiar el modo de chat deja las configuraciones de tarea existentes intactas.

## Decide qué permitir

Cuando aparezca una tarjeta de acción, revise la ubicación de ejecución, archivo, comando o URL, argumentos y efecto esperado. Solo la persona que inició la ejecución puede aprobarla. Los detalles de la acción indican si una persona, un revisor o una regla guardada tomó la decisión.

- **Permitir una vez** solo cubre esta acción con los parámetros propuestos.
- **Rechazar** omite la acción. Bajo **Explicar un rechazo**, puedes añadir breves indicaciones, como “Abre el archivo para lectura. No ejecute el script.”
- **Opciones de aprobación → Bloquear esta acción en el chat… → Bloquear** almacena un bloqueo para estos parámetros exactos en esta conversación. Dura hasta que sea revocado, incluso con acceso completo. Los argumentos modificados se evalúan por separado.

### Permitir repeticiones

Seleccione la flecha junto a **Permitir una vez** para elegir un alcance y una duración. Las opciones dependen de la operación. Las acciones sensibles pueden no ser elegibles para permisos guardados.:

1. Elija esta conversación o, para una carpeta local, todos los chats que la utilizan. Mantenga **Permitir una vez** para una sola acción.:
2. Verifique la coincidencia. Una regla de archivo puede permitir la misma operación en versiones posteriores del archivo. Un comando que termina en puntos suspensivos permite diferentes argumentos después del prefijo listado. Tal regla excluye cadenas de shell, sustituciones y redirecciones.:
3. Vuelva a abrir el menú para cambiar la duración si es necesario. El predeterminado es 30 días. Otras opciones son **Esta ejecución**, **Hasta que se revocare** y, donde se soporta, **Hasta que se cierre esta ventana**. La última opción también caduca después de un minuto sin conexión.:
4. Revisa el alcance y la duración en la tarjeta. Elige **Permitir y recordar**.

### Comprueba qué cubre una regla de grupo

- Un grupo de archivos cubre archivos ordinarios en toda la carpeta de trabajo y sus subcarpetas. **Leer y editar archivos** incluye la creación de archivos. Las rutas ocultas, claves, instrucciones de agente y adjuntos se verifican por separado.
- Un grupo de inspección cubre las formas soportadas de `pwd`, `ls`, `wc`, `cat`, `head` y `tail`. Una regla de comando única con puntos suspensivos cubre solo el prefijo indicado.
- Las permisos del sitio están limitados a un origen HTTPS en este chat. **Abrir y leer** incluye esperar y hacer scroll. **Leer e interactuar** también puede cubrir clics. Escribir y enviar formularios requieren verificaciones separadas.
- Un grupo MCP compatible se aplica al mismo método, conexión y configuración. Solo los valores de paginación `page`, `offset` y `limit` pueden variar dentro del rango 0–500. Revisa los parámetros en la tarjeta de acción.

En **Pregúntame**, para una [ventana Mac](guide:desktop/) puedes permitir la navegación hasta desconectar. Escribir, guardar y enviar requieren comprobaciones separadas.

## Confía en un proyecto o carpeta

Ve a **Configuración → Cuenta → Permisibles del agente → Espacios de trabajo confiables**. La lista incluye proyectos de servidor que posees o editas y carpetas de espacio de trabajo en tus dispositivos vinculados. También puedes usar **Confianza de proyecto de servidor** dentro de un proyecto. La sección aparece cuando hay al menos un espacio de trabajo elegible. Para la ejecución local, establece la confianza en la carpeta incluso si el chat pertenece a un proyecto.

En un chat de proyecto, la regla de confianza predeterminada cubre la creación y edición de archivos ordinarios del espacio de trabajo con `write_file` y `edit_file`. Un comando de shell que modifica el mismo archivo recibe una verificación separada, al igual que las rutas protegidas. Guardar su propia selección para el proyecto del servidor o carpeta local reemplaza el predeterminado, incluso si elimina todas las opciones.

Crear un archivo de trabajo nuevo como `app/.test.js` sigue las mismas reglas que crear `app/test.js`. El punto inicial por sí solo no exige confirmación. Las carpetas ocultas, los archivos sensibles como `.env` y `.npmrc` y los cambios en archivos ocultos existentes se revisan por separado.

Expanda un espacio de trabajo, seleccione operaciones y elija **Permisos de guardado**. Los permisos se aplican a sus ejecuciones en todos los chats de este espacio de trabajo hasta que se revocan. Los bloques explícitos siguen aplicándose. Una acción sensible o una fuera de su solicitud aún puede requerir revisión.

| Permiso | Qué cubre |
| --- | --- |
| Leer, listar y buscar archivos | Busque y lea archivos ordinarios. El modelo puede recibir su contenido. |
| Crear nuevos archivos | Escribe un nuevo archivo. Los cambios posteriores podrían requerir acceso de edición. |
| Editar archivos existentes | Modifica el contenido de un archivo existente. Haz una copia de seguridad de tu trabajo importante primero. |
| Inspección y comprobación de sintaxis | Formatos soportados de `ls`, `git status`, `node --check` y otras verificaciones. Git y Node pueden ejecutar código desde la configuración local. |
| Construir y probar | Ejemplos incluyen `npm test`, `cargo build`, `go test` y `pytest`. Estos pueden ejecutar el código del proyecto. |
| Instalar dependencias bloqueadas sin scripts | Ejemplos incluyen `npm ci --ignore-scripts` y `cargo fetch --locked`. Son posibles solicitudes de red y cambios en el disco. |

Solo califican los formatos de comando soportados. Las operaciones combinadas requieren cada permiso aplicable. Los comandos se ejecutan con los privilegios del usuario del entorno, pueden seguir enlaces simbólicos y pueden llegar fuera de la carpeta del espacio de trabajo. Otorga confianza solo a proyectos conocidos.

## Revocar una regla y verificar

- Para la confianza del espacio de trabajo, elimine las opciones individuales o seleccione **Borrar todo**, luego **Guardar permisos**.
- Bajo los permisos guardados, revise la herramienta, alcance y duración en las 200 reglas activas más recientes. Seleccione **Revocar**. Eliminar un bloqueo hace que la acción sea elegible para una revisión periódica nuevamente.
- Repita la solicitud de prueba en el modo **Pregúntame**. Si una acción sigue ejecutándose automáticamente, revise las otras reglas activas y la confianza del espacio de trabajo. Cambiar la confianza o revocar una regla envía las acciones que aprobó de vuelta para revisión si la ejecución aún no ha comenzado. La revocación no deshace las acciones completadas. Revocar el acceso al dispositivo y carpeta [separadamente](guide:desktop/).
