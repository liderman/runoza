---
title: "Capacidades do modelo e comparação de APIs"
sidebar:
  label: "Matriz de capacidades"
description: "Compare LiteLLM, APIs compatíveis com OpenAI e OpenRouter no Runóza. Verifique os requisitos do modelo e teste uma conexão."
---

Comece com a tarefa e verifique as capacidades do modelo. Em seguida, [compare as APIs](#matriz-de-conexão) que a Runóza pode usar para chamá-lo. Um provedor pode oferecer modelos diferentes para chat, imagens e ditado.:

## Escolha um modelo por tarefa:

| Tarefa | Capacidade do modelo necessária: |
| --- | --- |
| [Chat](guide:chat/) e [títulos de conversação](guide:assistant/#títulos-de-conversas) | Fluxo de respostas de texto. |
| [Operações de arquivo](guide:workspace/), [MCP](guide:extensions/) e [controle de janela](guide:browser/#uso-do-computador) | Chame ferramentas (`tools`). As ações também precisam de [permissões](guide:permissions/).: |
| [Controles de raciocínio:](guide:models/#configure-raciocínio) | Aceite um nível de esforço, orçamento de tokens ou interruptor de raciocínio. |
| [Análise de fotos e capturas de tela:](guide:images/#2-atribuir-ferramentas) | Aceite imagens e retorne texto (visão). Comparações exigem múltiplas imagens por solicitação. |
| [Geração de imagem](guide:images/) | Retorne uma imagem a partir de uma descrição de texto. |
| [Edição de imagem](guide:images/#3-prepare-as-entradas) | Aceite uma imagem de origem e instruções, e retorne uma nova imagem. |
| [Ditado](guide:dictation/#configuração-da-organização) | Transcreva um arquivo de áudio para texto. O modelo de chat pode ser apenas texto. |
| [Aprovação automática](guide:review/) | Retornar a decisão em JSON conforme o esquema do revisor. |
| [Memória](guide:memory/) | Registros manuais e busca textual dispensam outro modelo. Extração, seleção para o resumo e reclassificação exigem JSON. A busca híbrida exige API de vetores e pgvector. |

## Matriz de conexão

Runóza possui dois [tipos de conexão](guide:models/#adicionar-uma-conexão). Escolha **OpenAI-compatible / LiteLLM** para LiteLLM, OpenAI e outros servidores compatíveis. Escolha **OpenRouter** para acesso direto ao OpenRouter. Se um proxy estiver entre Runóza e o provedor, use a API exposta por esse proxy.

As células exibem caminhos relativos à URL base e parâmetros de solicitação. Verifique a operação para o seu ID de modelo e chave específicos. Por exemplo, o acesso apenas ao chat não concede acesso à ditado.

<div class="model-capabilities">

| Funcionalidade | APIs compatíveis com o OpenAI e LiteLLM | OpenRouter |
| --- | --- | --- |
| Chat, ferramentas e visão | `/chat/completions` | `/chat/completions` |
| Esforço de raciocínio detectado automaticamente | `reasoning_effort` | `reasoning.effort` |
| Ditado | <code>/áudio/<wbr>transcrições</code> | <code>/áudio/<wbr>transcrições</code> |
| Geração via imagens | `/images/generations` | `/images` |
| Edição via imagens | `/images/edits` | `/images` com referências |
| Máscara PNG via imagens | `mask` se o editor aceitar | Aplicado pela Runóza |
| Catálogo de modelos | Geralmente `/models`, [varia conforme a API](guide:providers/) | `/models` |
| Metadados do modelo de imagem | `/model/info` em servidores personalizados, se disponível | `/images/models` |

</div>

- **Raciocínio.** Você pode selecionar manualmente [outro formato de solicitação](guide:models/#configure-raciocínio) suportado pelo servidor. Se não puder alterar o nível no chat, verifique os níveis nas configurações do modelo.
- **Imagens.** As linhas de Imagens cobrem **OpenAI Images · LiteLLM** e **OpenRouter Images**. Para um modelo que retorna imagens através do chat, selecione **Chat Completions · modalidades**. Em seguida, o Runóza envia solicitações para qualquer um dos tipos de conexão para `/chat/completions`. Com [mascaramento](guide:images/#4-restringir-a-área-de-edição-se-necessário) ativado, o Runóza restaura pixels fora da seleção, mesmo que a API não aceite uma máscara.
- **Ditado.** Verifique [formatos de arquivo e resposta](guide:dictation/#requisitos-da-api). O ditado requer uma conexão ativada e um ID de transcrição. O modelo de voz pode estar ausente do catálogo de chat.

## Verifique o suporte

1. Abra **Configurações → Modelos** e clique no nome do modelo. Onde disponível, compare os tipos de entrada, tipos de saída e suporte a ferramentas com a documentação do seu servidor.
2. Em **Configurações → Administração → Assistente**, [atribua os modelos](guide:assistant/) às operações que você precisa. Selecione o modelo de chat na conversa.
3. Tente a operação com dados de exemplo. Por exemplo, peça ao agente para ler os rótulos em um gráfico ou ditar uma frase curta. **Teste catálogo** solicita a lista e **Teste resposta** verifica apenas chat de texto.

Se você tiver apenas a API Responses, você precisa de um servidor que suporte Chat Completions para chat. Se o catálogo estiver vazio, veja [solução de problemas de conexão](guide:models/#investiguar-um-modelo-ausente).

As referências da API incluem [LiteLLM](https://docs.litellm.ai/docs/supported_endpoints), [OpenAI](https://developers.openai.com/api/docs/guides/images-vision/) e [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation).
