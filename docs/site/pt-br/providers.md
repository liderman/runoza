---
title: "Provedores LLM e endpoints de API"
sidebar:
  label: "Provedores de API"
description: "Conecte modelos de chat da nuvem ao Runóza. Encontre a chave correta, a URL base e o ID do modelo e teste uma resposta."
---

Um administrador de sistema pode conectar diretamente uma API de chat da nuvem. Os nomes dos provedores nas tabelas vinculam a instruções oficiais de configuração. Verifique a disponibilidade do serviço na região do seu servidor, preços e tratamento de dados antes de conectar.

## Conectar e testar

1. Abra **Configurações → Provedores de modelos → Adicionar provedor**. Pesquise **Predefinição de provedor** por nome ou URL. Para seu próprio gateway, escolha **Servidor personalizado / LiteLLM** e [insira seu URL base](guide:models/#adicionar-uma-conexão).
2. Se aparecer um campo extra, insira seu valor no console do provedor. Runóza substitui o texto entre chaves na URL. Verifique o domínio, cole a chave sem o prefixo `Bearer` e escolha **Salvar provedor**. Alterar o preset limpa o campo de chave.
3. Verificações de conexão iniciam após salvar. Para retornar mais tarde, clique em **Teste** ao lado do provedor. **Testar catálogo** verifica a lista onde a descoberta está disponível. Um catálogo público pode responder mesmo quando o acesso à geração estiver ausente. Escolha um modelo ou insira seu ID e clique em **Testar resposta**. Runóza envia `Reply with OK.` uma vez com limite de 256 tokens, sem histórico ou ferramentas. Seu provedor pode cobrar por este pedido. Uma verificação bem-sucedida confirma o recebimento do texto.
4. Escolha **Gerenciar modelos** e ative o modelo. Se estiver ausente, use **Adicionar por ID**, selecione a conexão, insira o mesmo ID, adicione e ative a entrada. Testar não adiciona um modelo. Verifique [outras capacidades](guide:capabilities/) separadamente.

## Modelos por ID

Runóza pula a descoberta para esses presets. Adicione o ID manualmente.

<div class="provider-directory">

| Preset e URL base | Configuração |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | Digite uma região como `us-east-1`, uma chave de API Bedrock e um modelo que suporte Chat Completions no Bedrock Runtime. Chaves de par de IAM não são suportadas aqui. |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | Digite um ID de projeto, um token de acesso OAuth do Google Cloud e um `google/…` ID de modelo. O preset usa `global`. Renove o token antes do expirar ou use um gateway com renovação de token. |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | Digite o nome do recurso e sua chave. Use o nome do deploy do Azure para o ID do modelo. |

</div>

## Provedores de chat

<div class="provider-directory">

| Preset e URL base | Configuração |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | Crie uma chave de API para um aplicativo Qianfan V2 com acesso ao modelo. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | Digite o ID de conta hexadecimal de 32 dígitos e um token do Workers AI. Mantenha o ID de modelo completo, incluindo `@cf/` quando presente. |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | Use uma chave Cohere e um modelo com suporte a chat. A descoberta usa a API Cohere. |
| [CoreWeave · W&B Inferência](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | Use uma chave W&B com acesso Serverless Inference. |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | Mantenha o publisher e o caso em `publisher/model`. |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | Copie o ID da API atual. O preset omite `/v1`. |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | Use o acesso Realtime Inference e verifique os limites de taxa. |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | Mantenha o modelo completo ou o caminho de implantação, incluindo `accounts/…`. |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | Use uma chave de API internacional para geração de texto. |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | A compatibilidade com a OpenAI está em prévia. A descoberta usa `/v1/models`. |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | Use a chave Modular e o ID do modelo do endpoint compartilhado do Playground. |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | Escolha um modelo de chat da inferência geral. |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | Use uma chave de projeto e um modelo que suporta Chat Completions. |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | Digite um ID de modelo ativo do Parasail. |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | Escolha um ID de modelo de Chat Completions do Sail. |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | Use uma chave TokenHub internacional e seu ID de modelo. |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | Use um ID de modelo serverless do Together. |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | Use uma chave de console do Upstage e um ID de chat Solar. |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | Copie o ID case-sensitive do catálogo Serverless. |

</div>

## Mais APIs de nuvem

<div class="provider-directory">

| Preset e URL base | Configuração |
| --- | --- |
| [Alibaba Cloud · Qwen (Internacional)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Use uma chave internacional do Model Studio e um modelo da mesma região. |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | Utiliza a camada de compatibilidade OpenAI do Claude com seus próprios limites. A Anthropic recomenda Messages nativo para produção. |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | Use uma chave do AI Studio. Omita `models/` no ID. A descoberta usa a API Gemini. |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | Use uma chave GroqCloud e um modelo de chat ativo. |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | Para modelos hospedados pela NVIDIA, verifique a disponibilidade na região do servidor. |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | Tipo de conexão separado. Mantenha o prefixo do autor no ID. O OpenRouter encaminha a solicitação. |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | Verifique se o modelo ainda suporta Chat Completions. A xAI marca esta API como obsoleta. |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | Use uma chave de API padrão. O Coding Plan usa um endpoint separado. |

</div>

## Resolução de problemas

- **Chave rejeitada.** Verifique região, permissões e expiração. Confirme o acesso à API e o faturamento com o provedor.
- **Catálogo indisponível.** Se a URL e a chave estiverem corretas, tente o ID exato do modelo. Os presets usam Chat Completions com streaming. Modelos de apenas respostas precisam de um gateway compatível.
- **Não há texto dentro de 256 tokens.** O raciocínio pode consumir o orçamento de saída da verificação. Tente uma conversa regular com um [limite de saída configurado](guide:models/#verificar-os-detalhes-do-modelo).

Esta seleção inclui 20 provedores de modelos de chat por volume diário de tokens [no OpenRouter](https://openrouter.ai/providers) conforme verificado em 30 de dezembro de 2026, além de APIs adicionais. O volume reflete o tráfego nessa plataforma. A disponibilidade e os termos dos modelos podem mudar.
