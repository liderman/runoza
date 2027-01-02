---
title: "Capacidades del modelo y comparación de APIs"
sidebar:
  label: "Matriz de capacidades"
description: "Compara LiteLLM, APIs compatibles con OpenAI y OpenRouter en Runóza. Verifica los requisitos del modelo y prueba una conexión."
---

Comience con la tarea y verifique las capacidades del modelo. Luego [compare las APIs](#matriz-de-conexión) que Runóza puede utilizar para llamarlo. Un proveedor puede ofrecer diferentes modelos para chat, imágenes y dictado.

## Elija un modelo según la tarea

| Tarea | Capacidad del modelo requerida |
| --- | --- |
| [Chat](guide:chat/) y [títulos de conversación](guide:assistant/#títulos-de-conversación) | Fluje respuestas de texto. |
| [Operaciones de archivos](guide:workspace/), [MCP](guide:extensions/) y [control de ventana](guide:browser/#uso-de-ordenador) | Llame a las herramientas (`tools`). Las acciones también necesitan [permisos](guide:permissions/). |
| [Controles de razonamiento](guide:models/#configurar-razonamiento) | Acepte un nivel de esfuerzo, un presupuesto de tokens o un interruptor de razonamiento. |
| [Análisis de fotos y capturas de pantalla](guide:images/#2-asignar-herramientas) | Acepte imágenes y devuelva texto (visión). Las comparaciones requieren múltiples imágenes por solicitud. |
| [Generación de imágenes](guide:images/) | Devuelve una imagen a partir de una descripción de texto. |
| [Edición de imágenes](guide:images/#3-prepare-los-inputs) | Acepta una imagen de origen e instrucciones, luego devuelve una nueva imagen. |
| [Dictado](guide:dictation/#configuración-de-la-organización) | Transcribe un archivo de audio a texto. El modelo de chat puede ser solo de texto. |
| [Aprobación automática](guide:review/) | Devolver la decisión en JSON según el esquema del revisor. |
| [Memoria](guide:memory/) | Los registros manuales y la búsqueda de texto completo no requieren otro modelo. La extracción, la selección del resumen y la reordenación necesitan JSON. La búsqueda híbrida requiere una API de vectores y pgvector. |

## Matriz de conexión

Runóza tiene dos [tipos de conexión](guide:models/#agregar-una-conexión). Elige **OpenAI-compatible / LiteLLM** para LiteLLM, OpenAI y otros servidores compatibles. Elige **OpenRouter** para acceso directo a OpenRouter. Si hay un proxy entre Runóza y el proveedor, usa la API expuesta por ese proxy.

Las celdas muestran rutas relativas a la URL base y los parámetros de solicitud. Verifique la operación para su ID de modelo y clave específicos. Por ejemplo, el acceso solo a chat no otorga acceso a la dictación.

<div class="model-capabilities">

| Característica | APIs compatibles con OpenAI y LiteLLM | OpenRouter |
| --- | --- | --- |
| Chat, herramientas y visión | `/chat/completions` | `/chat/completions` |
| Esfuerzo de razonamiento detectado automáticamente | `reasoning_effort` | `reasoning.effort` |
| Dictado | <code>/audio/<wbr>transcripciones</code> | <code>/audio/<wbr>transcripciones</code> |
| Generación mediante imágenes | `/images/generations` | `/images` |
| Edición mediante imágenes | `/images/edits` | `/images` con referencias |
| Máscara PNG mediante imágenes | `mask` si el editor lo acepta | Aplicado por Runóza |
| Catálogo de modelos | Normalmente `/models`, [varía según la API](guide:providers/) | `/models` |
| Metadatos del modelo de imágenes | `/model/info` en servidores personalizados si están disponibles | `/images/models` |

</div>

- **Razonamiento.** Puedes seleccionar manualmente [otro formato de solicitud](guide:models/#configurar-razonamiento) soportado por el servidor. Si no puedes cambiar el nivel en el chat, revisa los niveles en la configuración del modelo.
- **Imágenes.** Las filas de Imágenes cubren **OpenAI Images · LiteLLM** y **OpenRouter Images**. Para un modelo que devuelve imágenes a través del chat, selecciona **Chat Completions · modalidades**. Runóza luego envía solicitudes para cualquiera de los tipos de conexión a `/chat/completions`. Con [máscara](guide:images/#4-restringe-el-área-de-edición-si-es-necesario) habilitada, Runóza restaura píxeles fuera de la selección incluso si la API no puede aceptar una máscara.
- **Dictado.** Revisa [formatos de archivo y respuesta](guide:dictation/#requisitos-de-la-api). El dictado requiere una conexión habilitada y un ID de transcripción. El modelo de voz puede estar ausente del catálogo de chat.

## Verificar soporte

1. Abra **Configuración → Modelos** y haga clic en el nombre del modelo. Donde esté disponible, compare los tipos de entrada, los tipos de salida y el soporte de herramientas con la documentación de su servidor.:
2. Bajo **Configuración → Administración → Asistente**, [asigne los modelos](guide:assistant/) a las operaciones que necesita. Seleccione el modelo de chat en la conversación.:
3. Pruebe la operación con datos de ejemplo. Por ejemplo, pida al agente que lea las etiquetas en un gráfico o dicte una frase corta. **Probar catálogo** solicita la lista y **Probar respuesta** verifica solo el chat de texto.:

Si solo tiene la API de Respuestas, necesita un servidor que soporte Chat Completions para el chat. Si el catálogo está vacío, consulte [solución de problemas de conexión](guide:models/#depurar-un-modelo-faltante).:

Las referencias de API incluyen [LiteLLM](https://docs.litellm.ai/docs/supported_endpoints), [OpenAI](https://developers.openai.com/api/docs/guides/images-vision/) y [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation).
