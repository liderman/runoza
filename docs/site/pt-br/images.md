---
title: "Geração e edição de imagens"
sidebar:
  label: "Trabalhando com imagens"
---

Runóza pode descrever uma foto, gerar uma imagem a partir de texto ou editar uma imagem existente. Um administrador do sistema atribui um modelo a cada operação separadamente. A edição funciona sem análise de imagem. Verificações automáticas de rascunho também exigem um modelo de análise.

[Fornecer imagens de origem](#3-prepare-as-entradas) · [Limitar a área de edição](#4-restringir-a-área-de-edição-se-necessário) · [Comparar APIs](guide:capabilities/#matriz-de-conexão)

## 1. Verificar capacidades do modelo

Em **Configurações → Modelos**, atualize o [catalogo](guide:models/), ative o modelo, clique no seu nome e expanda **Imagens**. Comece com **Automático**. Se o catálogo estiver incompleto, consulte seu provedor e sobrescreva apenas as capacidades verificadas.:

- **Protocolo de imagem.** Selecione **OpenAI Images · LiteLLM** para `/images/generations` e `/images/edits`. Para uma API usando `/images`, selecione **OpenRouter Images**. Se seu servidor usar `/chat/completions` com `modalities`, selecione **Chat Completions · modalidades**.:
- **Texto para imagem** torna o modelo elegível como gerador. Ative-o quando o modelo criar imagens a partir de texto apenas.:
- A **Edição de instruções** é necessária para imagens de entrada. Se o LiteLLM relatar apenas geração, mas você também testou edição, selecione **Sim**. Opções adicionais de editor aparecerão. Selecionar **Não** limpa as configurações de máscara.
- **Imagens de entrada máximas** inclui a primeira imagem e todas as referências. Substituir um objeto em uma cena por outro de outra foto requer pelo menos dois slots. O Runóza permite até 16. Provedores podem aceitar menos. Uma máscara separada não ocupa um slot. Verifique o intervalo de entrada mostrado abaixo das configurações. Alguns editores exigem múltiplas entradas.
- **Dimensões em pixels** devem ser ativadas se a API aceitar dimensões explícitas. Este campo é oculto para Chat Completions. Proporções, resoluções, níveis de qualidade e fundos disponíveis dependem do modelo.
- Desligue **Mostrar como modelo de chat** para saída apenas de imagens. Chat e análise exigem respostas em texto. Com **Automático**, um modelo configurado para geração ou edição fica oculto do chat, a menos que o catálogo o liste como modelo de chat.:

**Reiniciar configurações de imagem** limpa as sobreescritas manuais nesta seção, incluindo o uso de máscaras. Salve o diálogo do modelo para aplicar as alterações.:

## 2. Atribuir ferramentas:

Abra **Configurações → Administração → Assistente**. Selecione os modelos e escolha **Salvar**. Você pode usar um modelo para vários papéis se ele suportar as operações correspondentes. **Desligado** desativa apenas aquela ferramenta.:

| Configuração | O que o provedor recebe: | Como testar em um novo chat: |
| --- | --- | --- |
| Análise de imagem | Imagens de anexos, arquivos do workspace, MCP ou prints para análise. O chat recebe texto. | Anexe um gráfico de exemplo e peça as legendas. |
| Modelo de geração de imagem | A descrição e as opções de saída. | Peça uma chaleira vermelha sobre uma mesa branca. |
| Modelo de edição de imagem | Instruções, imagens de entrada selecionadas e uma máscara, se a API aceitar. | Peça para tornar a chaleira azul preservando o fundo. A resposta inclui um novo arquivo e o original permanece no chat. |

Se a lista estiver vazia, verifique que [conexão e modelo estão habilitados](guide:models/). Para análise, liste o modelo no chat e verifique se aceita entrada de imagem. Para edição, verifique **Edição de instruções**. Desative o modo **Planejamento** de apenas leitura antes de gerar ou editar imagens.

## 3. Prepare as entradas

Adicione arquivos usando **+**, solte-os no compositor ou cole-os. Verifique a ordem e explique como usar cada arquivo. Por exemplo, “Mantenha o ambiente da primeira foto e substitua a cadeira pela cadeira da segunda foto.” Para comparação, pergunte “Compare o resultado com a primeira foto e liste as alterações no fundo.”

Use PNG, JPEG ou WebP estático. Cada arquivo pode ter até 10 MiB e 20 megapixels, com um máximo de 16.384 pixels por lado. Anexar até 10 arquivos em uma mensagem. Você também pode se referir a imagens em mensagens anteriores. Para edição, mantenha todos os inputs, incluindo a máscara, dentro de 32 MiB.

Para análise, você pode solicitar um close-up de uma região na primeira imagem, com até 4× de zoom. As imagens de referência permanecem inteiras. Uma comparação suporta uma imagem principal e até 16 referências distintas, com um limite total de 32 MiB antes e depois da preparação. Se o texto for difícil de ler, solicite uma área menor ou compare menos arquivos.

Para detalhes, o agente pode primeiro pedir ao modelo para localizar um alvo. Se o modelo identificar seu centro e orientação, o agente envia tanto a visão completa quanto um recorte ampliada do original em um segundo pedido. Para ler rótulos girados ou displays de instrumentos, o agente pode mostrar a mesma imagem ou recorte em quatro orientações em um único pedido. O provedor deve suportar múltiplas imagens. Isso pode usar mais tokens. Verifique leituras incertas contra uma escala ou outra foto.

## 4. Restringir a área de edição se necessário

As máscaras começam vazias. Tente as instruções e as imagens de origem primeiro. Se o editor mudar muito, ative **Imagens → Usar máscaras** no diálogo do modelo e salve. Isso permite que o agente e seus filhos selecionem uma região. Para limites precisos, anexe uma máscara PNG com as mesmas dimensões da primeira imagem e identifique-a pelo nome. Os pixels transparentes indicam a área de edição. A máscara deve conter pelo menos um pixel totalmente transparente. Mantenha a proporção de aspecto da saída igual à da primeira imagem.

A **API aceita um PNG de máscara** está disponível para OpenAI Images. Com as máscaras ativadas, escolha **Sim** se a API aceitar um PNG separado. Runóza envia a seleção para o editor. Com **Não**, OpenRouter Images ou Chat Completions, Runóza aplica a máscara localmente após a edição. Alternar para fora de OpenAI Images limpa a configuração de máscara de API manual. Alternar para Chat Completions também limpa a configuração de dimensões de pixel.

Em ambos os casos, o Runóza restaura os pixels originais fora da seleção. Um objeto que se move para fora do limite pode ser cortado. Amplie a seleção ou desative as máscaras para alterações na composição inteira.

## Rascunhos e custos

Em [Configurações do Assistente](guide:assistant/), defina um limite compartilhado de tentativas de geração e edição para o agente e seus filhos. O padrão é seis por execução. Uma tentativa enviada conta mesmo em caso de timeout. A preparação e análise de máscaras não utilizam este orçamento.

Com a análise habilitada, o modelo de análise pode receber o pedido do usuário, o rascunho, as imagens de origem e a melhor versão anterior para comparação quando cabem no pedido. Cada chamada de geração, edição e análise pode ser cobrada separadamente. As imagens selecionadas para a resposta final são salvas no chat. Os outros rascunhos são temporários.
