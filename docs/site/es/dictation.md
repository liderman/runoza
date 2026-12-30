---
title: "Dictado de mensajes"
description: "Entrada de voz en web y escritorio, configuración de reconocimiento de voz y solución de problemas del micrófono."
---

La Dictación añade texto a tu borrador. Puedes dictar incluso cuando el modelo de chat solo acepta texto. Un [administrador del sistema](#configuración-de-la-organización) selecciona el servicio de reconocimiento de voz.

## Dictar un mensaje

1. Selecciona **Dictar** junto a Enviar. Permite que tu navegador o aplicación de escritorio utilice el micrófono.
2. Comienza a hablar cuando aparezcan la barra de temporizador y la de nivel de audio. Para cancelar la grabación, selecciona la X.
3. Selecciona **Listo**. El transcripto aparece al final de tu borrador. Edítalo y envía el mensaje cuando estés listo.

Cambiar de chat cancela la grabación. El micrófono se detiene automáticamente después de 10 minutos. Selecciona **Listo** dentro de dos minutos de detenerse.

## Transcribir una grabación con el agente

Coloca la grabación en el espacio de trabajo seleccionado. Pide al agente que “Transcriba `meetings/interview.mp3`”. La herramienta `transcribe_audio` toma una ruta relativa a la raíz del espacio de trabajo. Utiliza la configuración de dictado de la organización y no requiere acceso al micrófono.:

El archivo se envía al proveedor de reconocimiento de voz configurado. La transcripción se devuelve al agente y puede ingresar al contexto de la conversación. Revisa el proveedor antes de compartir audio sensible. El archivo debe tener un tamaño máximo de 16 MiB. Los formatos compatibles son MP3, WAV, FLAC, M4A, Ogg y WebM. Tu proveedor debe aceptar el formato original.:

## Configuración de la organización:

La dictado está desactivado por defecto. Necesitas acceso de administrador del sistema para configurarlo.:

1. En **Configuración → Proveedores de modelos**, [agrega una conexión](guide:models/#agregar-una-conexión) o utiliza una existente. Asegúrate de que esté habilitada. Elige **Compatible con OpenAI / LiteLLM** para LiteLLM y otros servidores compatibles. Elige **OpenRouter** para una conexión directa con OpenRouter.
2. Abre **Configuración → Administración → Asistente → Dictado** y selecciona el proveedor.
3. En **ID de modelo**, introduce el ID o el alias que acepta el servidor para la transcripción. Cambiar de conexión reinicia este campo. Puedes reemplazar el valor sugerido. El modelo de transcripción no necesita estar habilitado en el catálogo de chat.
4. Selecciona **Guardar**. Dicta una frase corta en el chat y verifica que aparezca en el borrador.

**Ejemplos de IDs.** Un administrador de LiteLLM podría configurar un alias como `TinyASR`. Un ejemplo en OpenRouter es `openai/whisper-large-v3-turbo`. Confirme que su proveedor ofrece el ID que elija.

## A dónde va el grabación

Durante la grabación, Runóza envía fragmentos de audio a su propia memoria del servidor. Al seleccionar **Listo**, el servidor envía la grabación completa al proveedor de transcripción seleccionado. Enviar el mensaje comparte el texto con el modelo de chat. Si el audio debe permanecer en su red, verifique dónde redirige cualquier proxy las solicitudes.

## Solución de problemas

| Síntoma | Qué verificar |
| --- | --- |
| La dictación está apagada | Verifique que la conexión esté habilitada y que la configuración del asistente contenga un ID de modelo guardado. |
| El micrófono no inicia | En un navegador, utilice HTTPS o localhost. Verifique las permisos del sitio y el acceso al micrófono del sistema para la aplicación web o de escritorio. |
| Grabación demasiado grande | Intente varias frases cortas. El servidor Runóza limita cada grabación a 16 MiB. |
| Grabación expirada | Dicte nuevamente. La grabación expira dos minutos después de que llegue el último fragmento. |
| Configuración cambiada | Si la conexión, URL o ID del modelo cambia durante la grabación, Runóza cancela la entrega al proveedor. Verifique las nuevas configuraciones y grabde nuevamente. |
| Error después de Terminar | Verifica el ID, las permisos de la clave y el soporte de formato de audio. Cargar el catálogo no prueba la transcripción. |

## Requisitos de la API

Runóza añade `/audio/transcriptions` a la URL base. El servidor debe aceptar un `multipart/form-data` POST con `file`, `model` y `response_format=json` y devolver JSON con una cadena `text`. El cliente selecciona un formato de grabación soportado de WebM, MP4 y Ogg. Runóza envía el archivo sin transcodificar.

Consulta la [comparación de APIs](guide:capabilities/) y las guías de transcripción para [LiteLLM](https://docs.litellm.ai/docs/audio_transcription), [OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text/) y [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/stt).
