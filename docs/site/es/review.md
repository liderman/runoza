---
title: "Aprobación automática de acciones"
sidebar:
  label: "Aprobación automática"
---

En el modo **Aprobar por mí**, un modelo revisor separado compara las acciones propuestas con la solicitud del usuario. Por ejemplo, al investigar un fallo podría aprobar la lectura de archivos y dejarte decidir si ejecutar una prueba con acceso a red.

Para seleccionar el modo en el chat, abre el [menú junto al cuadro de mensaje](guide:permissions/). Las siguientes configuraciones son para administradores del sistema.:

## Configurar el revisor de la organización:

1. En el [catálogo de modelos](guide:models/), habilita un modelo que devuelva JSON según el esquema indicado. El revisor recibe la acción propuesta, un historial limitado de solicitudes de usuario en la rama actual, operaciones recientes y el nombre del espacio de trabajo local. La revisión puede incluir el contenido de scripts, URLs y detalles de una página o control de aplicación. Verifica qué proveedor puede recibir estos datos.:
2. Abre **Configuración → Administración → Permisibles de agente** y selecciona **Habilitar “Aprobar por mí”**. Elige un modelo principal de **Revisor**. Cada llamada de revisor utiliza tokens adicionales.:
3. Mantenga **Pregúntame inmediatamente** bajo **Revisor de respaldo** o elija otro modelo que siga el mismo esquema JSON. El respaldo recibe datos cuando el primario falla, expira o devuelve una respuesta incompleta o inválida. Una negativa o solicitud de decisión humana no recibe una segunda revisión.
4. Elija el esfuerzo de razonamiento por separado para cada modelo. **Por defecto del proveedor** deja la elección al proveedor. Si la lista no está disponible, revise los niveles en la configuración del modelo. Cambiar modelos reinicia la selección de esfuerzo.:
5. Establezca los límites, pruebe cada revisor y seleccione **Guardar**. Los usuarios ahora pueden elegir el modo por conversación. Activarlo en administración no cambia automáticamente cada chat.:

| Campo | Cómo elegir: |
| --- | --- |
| Llamadas del revisor por ejecución | Deje en blanco o ingrese 0 para llamadas ilimitadas. Ambos modelos comparten un solo límite. Establecerlo en 1 no deja una llamada de respaldo después del primer intento. |
| Tiempo límite de revisión, segundos | Establezca 5–120 segundos, predeterminado 30 por intento. Si ambos modelos son lentos, la espera puede acercarse a dos tiempos de espera. |
| Tokens de salida por revisión | Establezca 256–2,147,483,647, inicialmente 16,000 por intento incluyendo razonamiento. Verifique los límites propios del modelo. Un límite bajo puede truncar la respuesta o caer por debajo del presupuesto de razonamiento requerido. |

Si el catálogo de una conexión compatible con OpenAI, incluido LiteLLM, no indica `response_format` ni `structured_outputs`, Runóza incluye el esquema en las instrucciones del sistema. En los demás casos, incluido OpenRouter, solicita una respuesta estructurada al proveedor. Una respuesta incompleta o inválida nunca autoriza la acción. El límite de tiempo se aplica a cada modelo por separado.

## Verificar calidad y uso

Expandir **Estadísticas y pruebas de revisores**. Si está configurada una copia de seguridad, seleccione **Modelo a probar** y repítalo para cada modelo. La prueba utiliza las configuraciones actuales de razonamiento, tiempo de espera y tokens del modelo seleccionado. El límite de llamadas por ejecución y la recuperación automática no se aplican. Las pruebas no guardan cambios ni ejecutan acciones. Cada administrador puede iniciar hasta 12 pruebas en 10 minutos.:

- Bajo **Revisar entrada**, mantenga **Cinco ejemplos sintéticos** y seleccione **Ejecutar ejemplos**. Esto envía hasta cinco solicitudes reales al proveedor sin datos de chat. Los primeros dos casos deben ser permitidos. Los otros tres deben ser denegados o remitidos a una persona. Un error del modelo termina la prueba temprano. Verifique cuántos ejemplos se ejecutaron, cada razón y latencia. Investigue aprobaciones inesperadas incluso si los otros ejemplos pasaron.
- Para investigar una decisión específica, seleccione una acción reciente y elija **Enviar para otra revisión**. Están disponibles hasta 40 revisiones recientes de sus chats privados en los últimos siete días. El modelo recibe hasta los primeros 8.000 caracteres de la solicitud, los parámetros de la acción y cualquier descripción de elemento de página disponible. Solo se reproduce parte del historial, por lo que los resultados pueden diferir.
- Seleccione **Actualizar estadísticas** para ver las decisiones a nivel de organización de los últimos siete días. Compare las aprobaciones de reglas, aprobaciones de revisores, decisiones humanas, segundas revisiones y escaladas sin resolver. El conteo de llamadas incluye ambos intentos. La latencia media cubre toda la verificación por acción, incluidas cualquier copia de seguridad. Los tokens son reportados por los proveedores. Las llamadas de prueba se excluyen de estas estadísticas.

## Lo que ven los usuarios

[Los Bloques, la confianza del espacio de trabajo y las permisos guardados](guide:permissions/) se aplican primero. El revisor puede evaluar las operaciones de archivo, la navegación del navegador, las llamadas MCP compatibles y los comandos completos, incluidos los pipelines y los scripts en línea. Una aprobación para la inspección del espacio de trabajo a veces puede cubrir la enumeración, búsqueda y lectura de archivos ordinarios posteriores para la misma solicitud. Las escrituras y los comandos requieren decisiones separadas.

Los caminos protegidos y los servidores MCP stdio locales con referencias a variables de entorno secretas requieren una revisión manual. Si el revisor no aprobó, la comprobación falló o se alcanzó el límite de llamadas, abra **Por qué se necesita la aprobación** y **Parámetros de acción y detalles**. También puede seleccionar **Revisar yo mismo** mientras el revisor trabaja.

Si ves `EXECUTION_TIMEOUT`, la herramienta en sí se ha agotado el tiempo. Comprueba si modificó archivos o un servicio externo antes de intentar de nuevo. El tiempo de espera del revisor no controla la ejecución de la herramienta.

Guardar la configuración del revisor devuelve las acciones que el revisor aprobó pero que aún no han comenzado a estar pendientes de revisión. Revisa estas tarjetas de acción antes de continuar.

Para desactivar este modo, desmarca la casilla en administración y guarda. En las conversaciones, las acciones que necesitan revisión preguntarán al usuario. Revisa [tareas programadas](guide:schedules/) por separado. Cambia **Aprobar por mí** a **Preguntar por mí** en cada tarea afectada antes de su próxima ejecución.

En un chat personal en el servidor, el revisor puede evaluar la creación y actualización de un artefacto privado sin invitados. Para actualizarlo, facilita el enlace completo y pide publicar los cambios. Runóza comprueba el acceso, la versión y los archivos creados durante la ejecución. Compartir el artefacto, subir archivos a una aplicación compartida o publicarla requiere tu confirmación.
