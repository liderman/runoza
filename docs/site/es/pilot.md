---
title: "Planee una implementación piloto"
sidebar:
  label: "Despliegue piloto"
---

Comienza con una tarea, como encontrar la fecha de renovación en un contrato. Prepara una muestra de contrato con detalles ficticios en formato TXT, Markdown o PDF basado en texto. Utiliza la misma versión, `{{release}}`, para la aplicación de servidor y de escritorio.

## Rastrea cada ruta de datos

| Acción | Qué verificar |
| --- | --- |
| Chat | El proveedor seleccionado puede recibir el historial de ramas, instrucciones del proyecto y el contenido de los adjuntos. Al cambiar de proveedor para trabajos públicos, inicia una nueva conversación fuera del proyecto privado. |
| Títulos e imágenes | En [Asistente](guide:assistant/), verifica quién recibe el inicio del primer mensaje (posiblemente incluyendo texto de adjuntos o extractos de ediciones) y qué modelos manejan el análisis, la generación y la edición. |
| [Dictado](guide:dictation/) | El proveedor de transcripción recibe la grabación completa después de **Hecho**. Verifica también cualquier enrutamiento de proxy. |
| Búsqueda de documentos: | Los pasajes recuperados ingresan al contexto del modelo. Verifica el proveedor antes de tu primera consulta. |
| Revisión de acciones | Los revisores reciben los detalles de la tarea y la acción. Si se configura un segundo revisor, verifica ambos modelos. |
| Trabajo en escritorio | El contenido de los archivos leído por las herramientas y la salida de los comandos pasan por el servidor. Las capturas de pantalla pueden llegar al modelo de análisis de imágenes. |
| Herramientas externas | Búsqueda y MCP se conectan a sus propios servicios. Para un despliegue interno, restringe las conexiones salientes a nivel de infraestructura y verifica las rutas con datos de prueba. |

Runóza se conecta a una API de inferencia existente. Para uso local, sirva un modelo en su hardware y proporcione un punto de acceso que el servidor Runóza pueda alcanzar. [Configure a model](guide:models/)

## Pruebe el acceso con cuentas separadas

1. [Inicie el servidor](guide:install/) y configure HTTPS con la URL exacta en `PUBLIC_ORIGIN`. Un navegador es suficiente para el primer inicio de sesión.
2. [Conecte un modelo de chat](guide:models/) y habilita la búsqueda de documentos de proyecto en **Administración → Características disponibles**. Cree cuentas separadas para un editor y un espectador. [Iniciar sesión con OIDC](guide:team/) es opcional y no otorga acceso al proyecto.
3. Crea un [proyecto de prueba](guide:projects/), sube el contrato y envía el primer mensaje en el chat del proyecto. Asigna a ambas cuentas sus respectivos roles de proyecto. Verifica que un espectador pueda descargar el contrato y leer la conversación compartida, mientras que un editor pueda modificar el contenido del proyecto. Verifica que un no miembro no pueda ver los materiales del proyecto.:
4. Como editor, selecciona **Hacer buscabale** en el contrato y espera la indexación. En el chat del proyecto, selecciona **+ → Buscar archivos del proyecto** y solicita la fecha límite de renovación con una cita. Compara el pasaje y el texto circundante con el original.:

## Antes de introducir datos reales:

- Habilita solo las herramientas que necesita tu piloto. Revisa las acciones manualmente antes de probar [aprobación automática](guide:review/) en tareas de muestra.:
- El terminal de servidor estándar comparte recursos entre usuarios y asume un equipo de confianza. Los comandos locales se ejecutan con las permisos del sistema operativo del usuario. [Selecciona un espacio de trabajo](guide:workspace/)
- Los archivos de escritorio de esta versión carecen de una firma de producción. Si su política requiere aplicaciones firmadas, utilice el cliente web. El navegador incrustado y el acceso a ventanas del agente requieren la aplicación de escritorio.
- Practique [restaurando una copia de seguridad](guide:upgrades/) en un entorno aislado. Verifique chats, archivos y conexiones de modelos después de la restauración.
