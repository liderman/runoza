---
title: Провайдеры LLM и адреса API
sidebar:
  label: Провайдеры API
description: Подключение облачных моделей к Runóza. Где найти ключ, какой адрес и ID использовать, как проверить ответ.
---

Системный администратор может подключить облачный чат напрямую. В таблицах ниже названия провайдеров ведут на их официальные инструкции. Проверьте у провайдера доступ из региона сервера, стоимость и условия обработки данных.

## Подключение и проверка

1. Откройте **Настройки → Провайдеры моделей → Добавить провайдера**. В поле **Шаблон провайдера** найдите сервис по названию или адресу. Для своего шлюза выберите **Свой сервер / LiteLLM** и [укажите базовый URL](guide:models/#добавьте-подключение).
2. Если появилось дополнительное поле, укажите значение из кабинета провайдера. Runóza подставит его в адрес вместо текста в фигурных скобках. Проверьте домен, вставьте ключ без префикса `Bearer` и нажмите **Сохранить провайдера**. При смене шаблона поле ключа очищается.
3. После сохранения откроется проверка подключения. Позже нажмите **Проверить** рядом с провайдером. **Проверить каталог** запрашивает список, если предусмотрена загрузка. Успешный ответ публичного каталога ещё не подтверждает доступ к генерации. Для проверки выберите модель или введите её ID и нажмите **Проверить ответ**. Runóza один раз отправит `Reply with OK.` с лимитом 256 токенов, без истории и инструментов. Провайдер может списать плату. При успехе Runóza сообщает о получении текста.
4. Нажмите **Управлять моделями** и включите модель. Если её нет в списке, выберите **Добавить по ID**, укажите подключение и тот же ID, добавьте и включите запись. Проверка сама модель не добавляет. Проверьте [нужные функции](guide:capabilities/) отдельно.

## Модели по ID

Для этих шаблонов Runóza пропускает загрузку каталога. Добавьте ID вручную.

<div class="provider-directory">

| Шаблон и базовый адрес | Настройка |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | Введите регион, например `us-east-1`, ключ API Bedrock и ID модели с поддержкой Chat Completions в Bedrock Runtime. Пара ключей IAM здесь не подходит. |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | Укажите ID проекта, токен OAuth Google Cloud и ID модели `google/…`. Шаблон использует `global`. Заменяйте токен до истечения срока или подключите шлюз с автообновлением. |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | Введите имя ресурса и его ключ. В качестве ID модели укажите имя развёртывания Azure. |

</div>

## Провайдеры чата

<div class="provider-directory">

| Шаблон и базовый адрес | Настройка |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | Создайте API Key для приложения Qianfan V2 с правом вызова модели. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | Введите ID аккаунта из 32 шестнадцатеричных знаков и токен Workers AI. Указывайте полный ID модели, включая `@cf/`, если он есть. |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | Укажите ключ Cohere и модель с поддержкой Chat. Каталог запрашивается через API Cohere. |
| [CoreWeave · W&B Inference](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | Нужен ключ W&B с доступом к Serverless Inference. |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | Сохраните имя автора и регистр в `автор/модель`. |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | Скопируйте актуальный ID из API. В базовом адресе нет `/v1`. |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | Для чата нужен доступ к Realtime Inference. Проверьте лимиты запросов. |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | Скопируйте полное имя модели или развёртывания, включая `accounts/…`. |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | Используйте ключ международного API для текстовых моделей. |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | Режим совместимости OpenAI имеет статус предварительной версии. Каталог загружается с `/v1/models`. |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | Укажите ключ Modular и ID общего эндпоинта из Playground. |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | Выберите модель из General inference для чата. |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | Нужен ключ проекта и модель, поддерживающая Chat Completions. |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | Укажите ID активной модели из каталога Parasail. |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | Выберите ID для Chat Completions из каталога Sail. |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | Ключ международного TokenHub и точный ID из его каталога. |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | Для serverless используйте ID из каталога Together. |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | Используйте ключ консоли Upstage и ID модели чата Solar. |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | Используйте ID из каталога Serverless с точным регистром. |

</div>

## Другие облачные API

<div class="provider-directory">

| Шаблон и базовый адрес | Настройка |
| --- | --- |
| [Alibaba Cloud · Qwen (International)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Нужен ключ международного региона Model Studio. Укажите ID из того же региона. |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | Используется слой совместимости OpenAI для Claude со своими ограничениями. Anthropic рекомендует нативный Messages API для промышленной эксплуатации. |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | Ключ из AI Studio. Укажите ID без `models/`. Каталог берётся из Gemini API. |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | Выберите активную модель чата и ключ GroqCloud. |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | Для размещённых NVIDIA моделей проверьте доступ из региона сервера. |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | Отдельный тип подключения. Сохраните префикс автора в ID, фактического исполнителя выбирает маршрутизатор. |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | Проверьте поддержку Chat Completions для выбранной модели. xAI пометила этот API как устаревающий. |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | Шаблон для стандартного API. У Coding Plan свой адрес. |

</div>

## Если запрос не проходит

- **Ключ отклонён.** Проверьте регион, права и срок действия. Убедитесь, что у вас есть доступ к API и средства на счёте.
- **Каталог недоступен.** Если адрес и ключ верны, попробуйте точный ID модели. Шаблон использует потоковый Chat Completions. Для моделей только с Responses API потребуется совместимый шлюз.
- **Нет текста в пределах 256 токенов.** Рассуждения могли занять весь лимит проверки. Попробуйте обычный чат с [настроенным лимитом ответа](guide:models/#проверьте-карточку-модели).

В подборку вошли 20 провайдеров диалоговых моделей по суточному объёму токенов [на OpenRouter](https://openrouter.ai/providers) на момент проверки 30 декабря 2026 года и дополнительные API. Объём отражает трафик этой площадки. Доступные модели и условия меняются.
