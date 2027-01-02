---
title: Memoria personal y de proyecto
---

Guarda tus preferencias o fija una decisión del equipo. Cambia de modelo sin perder los registros de tu servidor.

## Retomar el trabajo en otra conversación

En **Cuenta → Memoria**, añade un registro, edítalo o fíjalo en el resumen breve. Utiliza la pestaña **Memoria** del proyecto para compartir decisiones. El propietario y los editores revisan las sugerencias. Los lectores ven los registros aprobados. El propietario gestiona la importación y la configuración.

En **+**, elige **Usar y recordar**, **Solo usar** o **Sin memoria** para la próxima solicitud. Escribe «Recuerda que prefiero ejemplos en SQL» y pregunta por tus preferencias en otro chat. El agente principal decide cuándo buscar. Abre **Memoria** bajo la respuesta para consultar las referencias. Sin memoria, los mensajes permanecen en el chat y se excluyen de futuras búsquedas del agente. Inicia otro chat para dejar atrás el contexto anterior.

**Olvidar** elimina el registro y sus versiones. Las respuestas anteriores pueden conservar citas. Exporta en JSON o Markdown. Previsualiza el JSON de Runóza o texto y Markdown con un registro por párrafo. Comprueba el destino antes de confirmar. La importación no concede acceso a los chats originales.

El ZIP de Runóza contiene un manifiesto JSON y archivos Markdown por tema. El manifiesto restaura las versiones con identificadores nuevos. Las conversaciones originales quedan en la instalación anterior. Puedes pegar texto de Claude o ChatGPT. Revisa duplicados y conflictos antes de confirmar hasta 500 registros de 4000 caracteres cada uno.

Puedes subir un ZIP que contenga solo Markdown o un JSON con una matriz `memories` de cadenas u objetos con un campo `text`. Revisa el contenido primero. Los miembros del proyecto ven los registros aprobados.

## Configurar el procesamiento

Un administrador activa **Memoria** en las funciones disponibles. En **Administración → Memoria**, el administrador del sistema asigna modelos, los prueba con datos sintéticos y puede limitar su uso a conexiones internas marcadas. Incluye la conexión del chat principal. Los modelos en la nube reciben el contenido necesario para su tarea. Activa las sugerencias por separado en tu cuenta o en el proyecto.

Los registros manuales y la búsqueda de texto completo no requieren otro modelo. La extracción, la selección del resumen y la reordenación necesitan JSON. La búsqueda híbrida requiere una API de vectores y pgvector.

Compose utiliza PostgreSQL 18 con pgvector instalado. Haz una copia de seguridad antes de actualizar. En **Estado**, activa pgvector y asigna un modelo de vectores. Una base externa requiere la extensión compatible y permisos para activarla. Durante la reconstrucción o sin extensión, la búsqueda de texto completo sigue disponible. Cambiar de modelo inicia un índice nuevo aunque la dimensión sea la misma.

En **Procesamiento**, ajusta extracciones simultáneas, límites diarios y horarios de tareas pesadas. Horas iguales permiten todo el día seleccionado. Cero elimina el límite diario. La búsqueda no espera a la cola. OpenRouter Batch se desactiva con cero. Al activarlo, los trabajos de historial se procesan en EE. UU. y los datos se conservan hasta 30 días. Comprueba la compatibilidad y los precios.

En un proyecto, tanto el autor de los mensajes como el propietario del proyecto deben permitir sugerencias. El propietario puede incluir preferencias personales fijadas mientras el proyecto sea privado. Al añadir un miembro, la opción se desactiva. Mover el chat elimina los registros vinculados. Revisa las respuestas anteriores antes de compartirlas.

**Estado** muestra los totales diarios por operación en UTC. El símbolo ≈ indica una estimación de cuatro caracteres por token. Batch mide las transferencias. Consulta la factura del proveedor para comprobar el coste.

El vector de consulta tiene un límite de 1800 ms y todos los grupos de reordenamiento comparten 2400 ms. Cada límite admite de 100 a 30 000 ms. Al agotarse el tiempo se conservan los resultados anteriores. Las llamadas en segundo plano esperan 30 segundos por defecto y admiten de 5 a 90 segundos. Mide una consulta de prueba antes de elegir un modelo local lento.

Para extracción, resúmenes y reordenamiento, fija límites independientes de 128 a 8192 tokens de salida, con 1500 por defecto. Si el modelo no admite JSON forzado, elige **Pedir JSON solo en la instrucción**. Las plantillas compatibles permiten desactivar el razonamiento con `chat_template_kwargs.enable_thinking=false`. Prueba el modelo después. El servidor sigue validando la respuesta.

Si se rechaza un lote, comprueba la clave y la configuración antes de iniciar el procesamiento manualmente. Si el resultado es incierto, consulta primero el estado del proveedor. Runóza bloquea el reenvío automático en ese caso.

[OpenRouter Batch API](https://openrouter.ai/docs/guides/features/batch-api)
