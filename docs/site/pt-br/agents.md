---
title: "Planos, atividades e recuperação"
sidebar:
  label: "Planejamento e execução"
---

Para concordar com alterações antecipadamente, selecione **Modo Agente → Modo de Planejamento** ao lado da mensagem. Use um [conversation](guide:chat/) para perguntas comuns ou crie um [task](guide:schedules/) para trabalhos agendados.

## Aprovar um plano

1. Selecione um [workspace](guide:workspace/) com execução de código disponível. Se o modo de planejamento estiver ausente, verifique o recurso **Código**, permissão de pasta e conexão com o ambiente.
2. Ative o modo de planejamento e declare o objetivo, por exemplo: “Encontre por que o teste falha. Propõe a menor correção e como verificá-la.” O agente pode ler arquivos, pesquisar e inspecionar ferramentas disponíveis. Comandos, escritas no workspace, chamadas de ferramentas MCP e criação de imagens não estão disponíveis durante o planejamento.
3. Abra o plano. Se não houver um plano e **Criar plano** estiver disponível, você pode escrevê-lo. Em **Editar plano**, insira um objetivo de até 2.000 caracteres e de um a vinte passos de até 500 caracteres cada. Apenas um passo pode estar **Em andamento**. Um passo **Bloqueado** exige uma justificativa de até 1.000 caracteres. Salve as alterações. Se outro editor atualizou o plano, carregue a versão salva e revise novamente.
4. Verifique o [modo de aprovação](guide:permissions/) e escolha **Aprovar e iniciar**. Salvar alterações sozinho não inicia a execução. Solicite um novo plano se a branch ou workspace mudou. Expanda os passos durante a execução para acompanhar o progresso.

## Leia a atividade

Verifique o status da conversa na barra lateral. Expanda os detalhes abaixo de uma mensagem para chamadas de ferramentas, argumentos, resultados e qualquer raciocínio retornado pelo provedor. O tempo decorrido pode incluir espera. Se você rolar para cima, escolha **Mensagens mais recentes** para retomar o acompanhamento da resposta.

| Status | O que fazer |
| --- | --- |
| Em fila | Verifique a [fila de conversas](guide:chat/) para uma pausa e o limite de execução concorrente em [Assistente](guide:assistant/). |
| Aguardando aprovação | Verifique a ação proposta e os parâmetros. Permita ou recuse-a. Você pode explicar uma recusa. |
| Precisa da sua entrada | Responda no formulário de ferramenta ou recuse. Uma mensagem regular pode ser colocada em fila enquanto a ferramenta espera. |
| Aguardando dispositivo | Reconecte o mesmo computador e verifique a permissão de pasta. Para tarefas locais, verifique também a política offline. |
| Ação concluída | Leia o resultado. Verifique o código de saída de um comando ou inspecione [mudanças no arquivo](guide:workspace/). Peça ao agente para verificar o resultado se necessário. |

Abra **Últimas solicitações de execução** nas informações da conversa para ver qual solicitação falhou. Você pode ver seu status, motivo de parada, limite de saída e qualquer contagem de tokens relatada pelo provedor. Reintentos e compactação de histórico contam como chamadas de modelo. Eles não consomem etapas do agente, mas os provedores podem cobrar por eles. Para mais de 100 entradas, escolha **Mais tentativas** para carregar a próxima página.

## Verificar resultados do comando

Expanda o comando na resposta do agente. Verificações reconhecidas usam o código de saída para relatar o resultado. Zero significa que o comando foi bem-sucedido. Expanda a saída para verificar quais testes foram executados, passaram ou foram pulados. Se você vir **Verificação não executada**, inspecione a razão e peça para a verificação ser executada separadamente sem filtrar falhas. Para resultados desconhecidos, inspecione o ambiente primeiro.

## Leituras paralelas

Se um administrador habilitou [`RUNOZA_READ_BATCH`](guide:server/), o agente pode agrupar até oito leituras independentes. Tente “Compare the saved results from two calls and look up skills for the report.” Até três operações rodam simultaneamente. As leituras suportadas incluem resultados salvos, buscas de habilidades e ferramentas MCP, e esquemas MCP. Abra **Leituras paralelas** para verificar o tempo e o status de cada operação. Se uma falhar, você pode pedir para reaver aquele item.

## Delegue parte do trabalho

Identifique tarefas independentes e o resultado necessário. Tente “Peça a um subagente para inspecionar o tratamento de erros e outro para verificar os testes. Combine suas descobertas em uma lista de lacunas.” Expanda a atividade de um assistente para ver sua atribuição, chamadas de modelo e resposta. Para um procedimento repetível, especifique um [skill](guide:skills/). Com `run_skill`, o assistente recebe instruções e caminhos de arquivo da versão selecionada. Ele pode ler referências e, no modo Código, copiar um script para o workspace. Executá-lo requer as permissões usuais.

A delegação depende do [contagem de subagentes e profundidade](guide:assistant/). Quando o agente funciona exclusivamente em janelas nativas ou restringe uma revisão de fonte a `read_file`, delegação e leituras paralelas estão indisponíveis. Chamadas adicionais podem gerar cobranças. Se [pesquisa somente leitura](guide:server/) estiver habilitada, peça a um assistente para investigar uma questão específica e citar caminhos de arquivos. O assistente pode apenas ler e relatar ao agente principal. Parar o trabalho cancela toda a execução. Verifique escritas e resultados de teste separadamente.

## Revisitar resultados grandes

Quando a saída da ferramenta for muito grande, o agente pode salvá-la em um arquivo de conversa e lê-la em partes. Tente “Encontre todas as ocorrências de timeout no último resultado da ferramenta salvo e mostre as linhas adjacentes.” Isso evita chamar o serviço novamente.

Os caminhos sob `runoza-files/` referem a notas e resultados para este usuário nesta conversa. Cada arquivo pode ter até 10 MiB. [As configurações do Assistente](guide:assistant/) limitam o tamanho total. Esses arquivos sobrevivem à compactação, funcionam sem um terminal e são excluídos com a conversa. Para scripts, peça para exportar um arquivo para um diretório de workspace existente. Aplicam-se permissões de escrita normais. Se o limite de cota for esgotado, peça ao agente para ler o resultado do histórico de ações.

## Recuperar trabalho interrompido

Verifique a última entrada de atividade primeiro. Rejeitar um erro preserva o registro. Após perder a conectividade, abra a mesma conversa e deixe o status atualizar. Use o botão de parada ao lado do compositor para interromper o trabalho intencionalmente. As ações concluídas permanecem em vigor.

Com o [model journal](guide:server/) ativado, o Runóza pode retomar algumas execuções interrompidas a partir de resultados salvos sem reexecutar ações concluídas. A recuperação automática pode ser bloqueada se uma resposta parcial já foi exibida ou se o esquema da ferramenta mudou. Para resultados incompletos ou desconhecidos, verifique arquivos, comandos e serviços externos antes de tentar novamente. Se a última resposta neste ramo atingiu um limite de tempo ou de etapas, **Continuar tarefa** envia um novo pedido para reutilizar resultados existentes e concluir o trabalho restante. **Gerar outra resposta** solicita uma nova resposta e pode acionar mais chamadas de ferramentas.
