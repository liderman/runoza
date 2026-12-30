---
title: "Comportamento do assistente"
sidebar:
  label: "Configurações do Assistente"
---

Como administrador do sistema, abra **Configurações → Administração → Assistente**. Selecione os modelos suportados e defina limites para toda a organização. Comece com os valores existentes. Após fazer alterações, selecione **Salvar** no final da página.

## Títulos de conversas

- A verificação **Auto · fast model** habilita os modelos de chat contra uma lista de padrões de ID de prioridade incorporada. Se nenhum corresponder, ele usa o primeiro modelo de chat disponível. Runóza não faz benchmark da velocidade de resposta. Verifique o destino abaixo do campo, pois ele pode mudar quando você atualizar o catálogo.
- Selecionar um modelo específico fixa uma conexão para títulos. Por exemplo, escolha um modelo local para conversas que devem permanecer na casa.
- **Off · extrato da pergunta** usa até 80 caracteres da primeira pergunta sem uma chamada adicional de modelo.

A seleção automática e manual de modelos pode enviar até 4.000 caracteres da primeira mensagem para o provedor selecionado, incluindo extratos de alterações, texto de anexos e metadados de imagens. Para materiais privados, escolha um modelo confiável ou desative a geração de títulos. Runóza mantém até 120 caracteres da primeira linha do título gerado. Se o modelo escolhido não estiver disponível ou a solicitação falhar, o extrato da pergunta permanece no lugar. Para salvar outras configurações após desativar um modelo selecionado manualmente, escolha outro modelo, Auto ou Off. Renomes manuais são preservados. Para testar, abra uma nova conversa, envie uma pergunta de amostra curta e verifique seu título na barra lateral.

## Ditado

A ditado está desativado por padrão. Escolha uma conexão habilitada, insira o **ID do modelo** de transcrição e selecione **Salvar**. Quando o usuário selecionar **Concluído**, este provedor recebe o gravação completa. [Configurar e testar ditado](guide:dictation/#configuração-da-organização)

## Imagens

Para **Análise de imagem**, escolha um modelo de chat habilitado que aceite imagens. A lista inclui também modelos de chat apenas com texto. Verifique o suporte a imagens com o provedor. **Geração de imagem** e **Edição de imagem** exigem as capacidades correspondentes no [catalog](guide:models/). Cada configuração é independente. Escolha **Desativado** para desativar uma ferramenta. Verifique qual provedor receberá os arquivos antes de habilitá-lo. [Configurar e testar imagens](guide:images/)

Se um modelo não estiver disponível, ative tanto a conexão quanto o modelo e recarregue a página. Alternativamente, selecione um substituto ou desative essa ferramenta. Resolva atribuições faltantes antes de salvar, mesmo ao alterar apenas limites.

## Agente e execuções de filhos

Um pedido inicia uma execução. Uma etapa é uma rodada do modelo, que pode incluir várias chamadas de ferramentas. Rodadas de filhos não alteram a contagem de etapas do agente principal. A última etapa é reservada para uma resposta baseada em evidências existentes. Um valor de 1 não deixa etapas para ferramentas.

| Configuração | Padrão | Efeito |
| --- | ---: | --- |
| Etapas do agente principal | 2,000 | 0–1.000.000 por execução. Zero remove este limite. |
| Etapas de filhos | 300 | 0–1.000.000 por lançamento por criança. Zero remove o limite de etapas. |
| Tempo de código ativo | 360 min | 1–1.440 minutos compartilhados entre o agente e suas crianças. Esperas de aprovação são excluídas. As crianças param de usar ferramentas quando 10% do tempo compartilhado permanecer. |
| Profundidade máxima de filhos | 4 | 0–16. No 1, apenas o agente principal pode delegar. No 2, suas crianças também podem delegar. |
| Filhos por execução | 32 | 0–10.000 em todos os níveis, incluindo crianças que terminaram. |
| Respostas concorrentes | 10 | 1–100 por usuário em todas as conversas, incluindo execuções em fila e aprovações pendentes. |

Para desabilitar a delegação, defina **Profundidade máxima de filhos** ou **Filhos por execução** para zero. Zero no campo **Passos por lançamento de filho** remove apenas o limite de turnos. Limites mais altos podem resultar em chamadas adicionais cobradas. Instalações existentes podem ter valores diferentes, incluindo uma configuração anterior `RUNOZA_MAX_SUBAGENT_DEPTH`.

Um agente funciona por vez em cada conversa. Se o usuário atingiu o limite geral, aguarde o término do pedido ou pare uma execução indesejada. Verifique outras conversas para aprovações pendentes.

## Armazenamento, busca e imagens

| Configuração | Padrão | Efeito |
| --- | ---: | --- |
| Armazenamento virtual, MiB | 5,120 | Tamanho total de arquivos virtuais do agente em todas as conversas de um usuário. Cada arquivo tem um limite de 10 MiB. Reduzir a cota mantém os arquivos existentes e impede escritas acima do limite. |
| Contagem de arquivos virtuais | 10,000 | No limite, o agente não pode criar novos arquivos. Ele pode atualizar os existentes dentro do limite de armazenamento. |
| Resultados por busca | 10 | 1–100 links por consulta. Sem um limite, o agente solicita até cinco dentro deste limite. |
| Caracteres por página | 12,000 | 1–200.000 caracteres ao ler uma página de resultados de busca. Textos mais longos são truncados. |
| Buscas e leituras por minuto | 60 | 0–1.000.000 por usuário. Uma busca e duas leituras de página contam como três solicitações. Zero remove o limite de taxa local. Os limites do provedor ainda se aplicam. |
| Tentativas de geração e edição | 6 | 1 a 100 por execução, abrangendo o agente e seus filhos. Chamadas despachadas contam mesmo em caso de timeout. Máscaras e análises não utilizam este orçamento. |
| Tokens de saída da análise | 0 | Texto retornado por chamada de análise. Zero deixa o limite para o provedor. |

Ambos os campos de arquivos virtuais aceitam números inteiros de 1 a 2.147.483.647. Tokens de saída de análise aceitam números inteiros de 0 a 2.147.483.647. Cotas de arquivos virtuais não afetam o tamanho da pasta local do usuário. [Pesquisa na web](guide:browser/) requer um provedor de pesquisa separado.

Teste alterações em uma nova execução. Cada execução captura orçamentos de passo e tempo, configurações de delegação, cotas de arquivo e limites de pesquisa no início. O modelo de análise de imagem e seu limite de saída são lidos no momento da análise.
