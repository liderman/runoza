---
title: "Tarefas agendadas"
---

Uma tarefa executa um prompt salvo em segundo plano. Por exemplo, resuma as decisões da semana em um chat de projeto toda sexta-feira às 17:00. Comece com uma execução manual para verificar fontes, acesso e o destino do resultado.

Um administrador habilita **Tarefas programadas** e **Conversa** em **Administração → Funcionalidades disponíveis**. Os comandos também exigem **Código**. Se **Criar tarefa** estiver indisponível, verifique que pelo menos um [model](guide:models/) está habilitado. Tanto o servidor quanto o worker de fundo devem estar rodando.

## Criar uma tarefa

Abra **Tarefas → Criar tarefa**. O editor tem quatro etapas. Selecione o título ou número de uma etapa para revisitá-la.

### 1. Tarefa

- O **Nome** aceita até 100 caracteres. Você pode pesquisar por este nome, que também se torna o título das novas conversas de resultados.
- O **O que fazer** aceita um prompt de até 32.000 caracteres. Especifique a fonte, período e saída. Por exemplo, “A partir das mensagens nesta conversa nos últimos sete dias, liste decisões, donos e perguntas em aberto. Marque informações faltantes. Deixe os sistemas externos inalterados.”
- O **Modelo** e o provedor são salvos com a tarefa. Se o modelo ficar indisponível, escolha outro.
- A configuração padrão de **Ferramentas** é **Sem comandos de workspace**. As conexões HTTP MCP habilitadas permanecem disponíveis. Para comandos, escolha **Comandos no servidor Runóza** ou selecione uma conversa com uma pasta local no próximo passo.
- **Extensões** mostra [skills](guide:skills/) e [MCP connections](guide:extensions/) disponíveis. Escolha o destino no passo 2 antes de revisar esta lista. O fixar entra em vigor imediatamente para sua conta em uma conversa existente ou nas suas preferências pessoais para uma nova conversa. Descartar edições de tarefas mantém os fixados. Habilidades apenas manuais e formulários MCP interativos não estão disponíveis em tarefas.

### 2. Localizar

Para um resumo das mensagens da conversa, escolha uma **conversa existente**. Cada execução continua seu histórico no mesmo espaço de trabalho. Para relatórios independentes, selecione uma **nova conversa** dentro ou fora de um projeto. Cada execução cria uma conversa separada. Os destinos de projeto exigem permissão de escrita. Verifique quem pode ver o resultado no [project](guide:projects/).

Para uma pasta local, selecione-a primeiro em **Trabalhar em** em uma [conversa do aplicativo desktop](guide:desktop/). Escolha essa conversa na tarefa. Isso habilita automaticamente os comandos no dispositivo selecionado. Se você depois escolher uma conversa sem pasta local, os comandos permanecem habilitados e executam no servidor. Volte ao passo 1 para desligá-los. Desligar os comandos redefine a aprovação para **Pergunte-me**. O dispositivo deve estar online com a mesma pasta disponível. Uma tarefa de servidor pode rodar enquanto o navegador estiver fechado.

Para comandos, escolha o [modo de aprovação de ação](guide:permissions/). Alterar o modo de chat não afeta o modo de tarefa salvo.

| Modo | Comportamento |
| --- | --- |
| Pergunte-me | A tarefa aguarda você no chat quando uma decisão é necessária. As regras salvas se aplicam. |
| Aprove para mim | Disponível com um [reviewer](guide:review/) configurado. Se o revisor pedir uma decisão, você responde no chat. Se um administrador desativar o revisor, altere a tarefa para **Pergunte-me** antes da próxima execução. Caso contrário, a tarefa falhará na validação. |
| Acesso total | Uma vez selecionado explicitamente, as ações elegíveis podem executar automaticamente em cada execução de tarefa. Restrições de projeto, ferramenta e dispositivo ainda se aplicam. |

**Marcar novos resultados no Runóza** está ligado por padrão. Apenas você vê o número de novos sucessos e falhas. Abrir o histórico o limpa. Desligá-lo mantém os resultados no histórico.

### 3. Tempo

Deixe **Apenas manual** selecionado para o teste. Quando estiver pronto, escolha **Editar** e defina uma frequência.

| Frequência | O que definir |
| --- | --- |
| Por hora | Minuto de 00 a 59. Um valor de 15 significa 09:15, 10:15 e assim por diante. |
| Diário | Hora de 00 a 23 e minuto. |
| Semanalmente | Dia da semana, hora e minuto. Para o exemplo, selecione sexta-feira, 17 e 00. |

Verifique **Fuso horário** e **Próxima execução**. A configuração inicial vem do seu dispositivo. Ela permanece a mesma quando você viaja ou muda de idioma. Quando os relógios mudam, horários locais inexistentes são pulados e horários repetidos são executados uma vez.

### 4. Regras

Deixe **Máximo de execuções** vazio para sem limite ou insira 1–10.000. O total vitalício inclui execuções em andamento, concluídas, falhadas e canceladas, incluindo inícios manuais e tentativas de reexecução. Execuções pendentes e puladas não contam. A edição mantém o total. Se o limite for atingido, aumente ou remova-o e retome o agendamento.

O **Parar o agendamento após uma falha** está desligado por padrão. Ao ativá-lo, o agendamento é pausado e as execuções pendentes são canceladas após um erro. As execuções puladas não são contadas como falhas.

Sob **Se uma execução estiver atrasada**, escolha uma política para cada situação.

| Situação | Padrão | Alternativa |
| --- | --- | --- |
| Uma execução está atrasada mais de dois minutos, por exemplo, após uma queda de servidor | Executar uma vez na recuperação | Pular até a próxima ocorrência |
| Uma execução anterior desta tarefa ou uma execução no chat alvo está ativa | Manter uma execução pendente e pular sobreposições futuras | Pular a nova execução |
| Dispositivo offline | Aguardar reconexão | Pular esta execução. Os comandos nunca alternam para o servidor |

**Maximum wait** aceita de 1 a 1.440 minutos e padrão é 60. Isso limita o tempo de espera antes do início do trabalho quando uma conversa está ocupada, a capacidade de solicitação está esgotada ou um dispositivo está offline. A execução falha quando o tempo de espera expira. [Assistant limits](guide:assistant/) governa o tempo de execução.

A [fila de mensagens](guide:chat/) é separada. Se a conversa não tiver uma execução ativa, mas ainda tiver mensagens aguardando em uma fila não pausada, a tarefa pode falhar com `QUEUE_PENDING`. Resolva qualquer mensagem que precise de atenção e deixe a fila terminar antes de tentar novamente.

Revise o **Plano de trabalho** e selecione **Salvar**.

## Verifique o resultado e gerencie as execuções

1. Encontre a tarefa pelo nome e selecione **Executar**. Outra execução manual não está disponível enquanto uma estiver pendente ou ativa.
2. Abra **História → Abra conversa**. Revise a resposta e as fontes. Se a execução estiver aguardando aprovação, responda no chat.
3. Para execução automática, selecione **Editar**, escolha uma frequência, salve e verifique a próxima data. Se o cronograma estiver pausado, também selecione **Reanudar**.

Apenas suas próprias tarefas aparecem, até 100 por usuário. O Histórico mostra as últimas 100 execuções de cada tarefa. **Pausar** impede futuros inícios programados, mas ainda permite execuções manuais. Pausar ou salvar edições cancela execuções pendentes. Uma execução já em andamento mantém suas configurações anteriores. Use **História → Parar** para parar o trabalho ativo ou cancelar uma execução pendente. Execuções canceladas contam para o limite, mesmo que o trabalho não tenha começado.

Escolha **Retentar** para execuções falhadas, canceladas ou puladas. As tentativas de repetição usam as configurações atuais. Verifique alterações em sistemas externos antes de repetir ações. Se o espaço de trabalho da conversa mudou, verifique a pasta no chat. No editor de tarefas, selecione temporariamente um novo chat, depois re selecione sua conversa. Verifique o local de execução e salve.
