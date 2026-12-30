---
title: "Proveedores de LLM y puntos finales de API"
sidebar:
  label: "Proveedores de API"
description: "Conecte modelos de chat en la nube con Runóza. Encuentre la clave correcta, la URL base y el ID del modelo, y pruebe una respuesta."
---

Un administrador del sistema puede conectar directamente una API de chat en la nube. Los nombres de los proveedores en las tablas enlazan a las instrucciones oficiales de configuración. Verifique la disponibilidad del servicio en su región del servidor, los precios y el manejo de datos antes de conectar.

## Conectar y probar

1. Abre **Configuración → Proveedores de modelos → Agregar proveedor**. Busca **Plantilla de proveedor** por nombre o URL. Para tu propio gateway elige **Servidor personalizado / LiteLLM** e [introduce su URL base](guide:models/#agregar-una-conexión).
2. Si aparece un campo extra, ingrese su valor desde el consuelo del proveedor. Runóza reemplaza el texto entre llaves en la URL. Verifique el dominio, pegue la clave sin el prefijo `Bearer` y elija **Guardar proveedor**. Cambiar la plantilla vacía el campo de clave.
3. Las comprobaciones de conexión se abren después de guardar. Para volver más tarde, haga clic en **Probar** junto al proveedor. **Probar catálogo** comprueba la lista donde está disponible la descubierta. Un catálogo público puede responder incluso cuando falta el acceso a la generación. Elija un modelo o ingrese su ID y haga clic en **Probar respuesta**. Runóza envía `Reply with OK.` una vez con un límite de 256 tokens, sin historial ni herramientas. Su proveedor puede cobrar por esta solicitud. Una comprobación exitosa confirma la recepción del texto.
4. Selecciona **Gestionar modelos** y activa el modelo. Si no existe, usa **Añadir por ID**, selecciona la conexión, introduce el mismo ID, añade y activa la entrada. La prueba no añade un modelo. Revisa [otras capacidades](guide:capabilities/) por separado.

## Modelos por ID

Runóza omite la detección para estas plantillas. Añade el ID manualmente.

<div class="provider-directory">

| Plantilla y URL base | Configuración |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | Introduce una región como `us-east-1`, una clave de API de Bedrock y un modelo que soporte Chat Completions en Bedrock Runtime. Las claves de par de IAM no se soportan aquí. |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | Ingrese un ID de proyecto, un token de acceso OAuth de Google Cloud y la `google/…` ID del modelo. El preset utiliza `global`. Renueve el token antes de que caduque o utilice un gateway con renovación de token. |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | Ingrese el nombre del recurso y su clave. Utilice el nombre de la implementación de Azure para la ID del modelo. |

</div>

## Proveedores de chat

<div class="provider-directory">

| Plantilla y URL base | Configuración |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | Cree una clave API para una aplicación Qianfan V2 con acceso al modelo. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | Ingrese el ID de cuenta hexadecimal de 32 dígitos y un token de Workers AI. Mantenga la ID del modelo completa, incluyendo `@cf/` cuando esté presente. |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | Utilice una clave de Cohere y un modelo con soporte para Chat. Descubrimiento utiliza la API de Cohere. |
| [CoreWeave · W&B Inferencia](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | Utilice una clave de W&B con acceso a Inferencia sin servidor. |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | Mantenga el editor y el caso en `publisher/model`. |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | Copie el ID de API actual. La configuración predeterminada omite `/v1`. |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | Utilice el acceso a Inferencia en tiempo real y verifique los límites de tasa. |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | Mantenga el modelo completo o la ruta de despliegue, incluyendo `accounts/…`. |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | Utilice una clave de API internacional para la generación de texto. |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | La compatibilidad con OpenAI está en fase de prueba. El descubrimiento utiliza `/v1/models`. |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | Utilice una clave Modular y el ID de modelo del punto de extremo compartido desde Playground. |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | Selecciona un modelo de chat de Inferencia general. |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | Usa una clave de proyecto y un modelo que soporte Chat Completions. |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | Introduce un ID de modelo activo de Parasail. |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | Selecciona un ID de modelo de Chat Completions de Sail. |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | Usa una clave internacional de TokenHub y su ID de modelo. |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | Usa un ID de modelo sin servidor de Together. |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | Usa una clave de consola de Upstage y un ID de chat Solar. |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | Copia el ID sensible a mayúsculas y minúsculas del catálogo Serverless. |

</div>

## Más APIs de la nube

<div class="provider-directory">

| Plantilla y URL base | Configuración |
| --- | --- |
| [Alibaba Cloud · Qwen (Internacional)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Usa una clave internacional de Model Studio y un modelo de la misma región. |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | Utiliza la capa de compatibilidad de OpenAI de Claude con sus propios límites. Anthropic recomienda mensajes nativos para producción. |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | Usa una clave de AI Studio. Omite `models/` en el ID. Discovery utiliza la API de Gemini. |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | Usa una clave de GroqCloud y un modelo de chat activo. |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | Para modelos alojados en NVIDIA, verifica la disponibilidad en la región del servidor. |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | Tipo de conexión separado. Mantenga el prefijo del autor en el ID. OpenRouter enruta la solicitud. |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | Verifique que el modelo aún soporte Chat Completions. xAI marca esta API como obsoleta. |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | Use una clave API estándar. Coding Plan utiliza un endpoint separado. |

</div>

## Solución de problemas

- **Clave rechazada.** Verifique la región, permisos y caducidad. Confirme el acceso a la API y la facturación con el proveedor.
- **Catálogo no disponible.** Si la URL y la clave son correctas, intente el ID exacto del modelo. Los presets usan Chat Completions con streaming. Los modelos solo de respuestas necesitan un gateway compatible.
- **No texto dentro de 256 tokens.** El razonamiento puede consumir el presupuesto de salida de la verificación. Pruebe una conversación regular con un [límite de salida configurado](guide:models/#revisar-los-detalles-del-modelo).

Esta selección incluye 20 proveedores de modelos de chat por volumen de tokens diarios [en OpenRouter](https://openrouter.ai/providers) según se verificó el 30 de diciembre de 2026, además de otras APIs. El volumen refleja el tráfico en esa plataforma. La disponibilidad de los modelos y los términos pueden cambiar.
