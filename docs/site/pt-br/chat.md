---
title: "Conversas, fila e contexto"
sidebar:
  label: "Conversa e contexto"
---

## Envie uma primeira solicitação

1. Selecione **Nova conversa** na barra lateral. Apenas você pode acessar uma conversa pessoal. Para colaborar, comece em um [projeto](guide:projects/). A pesquisa na barra lateral corresponde aos nomes de conversa e de projeto.
2. Abra o seletor de modelos ao lado da mensagem. Filtre por provedor, nome ou ID. Se a lista estiver vazia, peça a um administrador para [habilitar um modelo de chat](guide:models/). Ao alternar entre provedores, lembre-se de que o modelo selecionado recebe o contexto deste ramo.
3. Se **Esforço de raciocínio** estiver disponível, comece com o padrão. Aumente-o para tarefas exigentes, permitindo mais tempo e tokens. Alterar modelos reinicia o esforço. Para comandos, escolha o [workspace](guide:workspace/) e o [approval mode](guide:permissions/) primeiro.
4. Digite uma pergunta e pressione **Enter** ou o botão de envio. **Shift + Enter** adiciona uma linha. As mensagens podem conter até 32.000 caracteres. Se a conversa ainda não existir, a primeira mensagem a cria. Você pode alternar entre conversas e retornar a cada rascunho na mesma janela até recarregar ou fechá-la.

Novas conversas lembram seu último modelo, esforço de raciocínio e modo de aprovação. Conversas existentes mantêm suas próprias configurações.

Selecione uma imagem em uma resposta para ampliá-la ou salvá-la. O HTML abre no navegador desktop embutido ou em uma nova aba web. Clique com o botão direito para baixar ou escolher um navegador no desktop. O preview suporta arquivos HTML autônomos até 16 MiB. Ele exclui arquivos adjacentes e recursos externos. Os previews web também desabilitam scripts.:

Em telas largas, expanda a barra lateral para ver a pesquisa. A pesquisa cobre a lista carregada de até 200 chats mais atualizados e 200 projetos mais recentemente criados. Selecione uma pasta de projeto para expandir ou colapsar seus chats. Use o ícone de novo chat ao lado do seu nome para iniciar uma conversa. Cada pasta inicialmente lista até cinco chats. Escolha **Mostrar tudo** para o restante. Durante a pesquisa, as pastas se expandem para mostrar todos os chats correspondentes na lista carregada. Se o nome do projeto corresponder, você verá todos os chats carregados. **Conversas recentes** inclui conversas pessoais e de projeto em ordem de última atualização. O estado compacto da barra lateral é lembrado neste dispositivo. No desktop macOS, use **Voltar** e **Avançar** na barra de título ou `⌘ + [` e `⌘ + ]` para retomar páginas recentes.:

O menu **+** também oferece [anexos e busca de projetos](guide:projects/), [habilidades](guide:skills/) e [MCP](guide:extensions/). Remova chips indesejados antes de enviar. Digite `/` e escolha uma habilidade disponível para começar com instruções salvas.

Toda nova conversa começa no modo automático. O agente decide quando exibir um widget. Altere o modo em **+ → Respostas interativas**. [Pergunte sobre gráficos, tabelas ou formulários](guide:widgets/)

## Ditar uma mensagem

Selecione **Ditar** ao lado de Enviar e permita o acesso ao microfone. Aguarde o timer, diga uma frase e selecione **Concluído**. Revise o rascunho antes de enviá-lo. Selecione o X para cancelar o gravação.

[Como funciona a ditado](guide:dictation/) · [Ativar para sua organização](guide:dictation/#configuração-da-organização) · [Solução de problemas do microfone](guide:dictation/#resolução-de-problemas)

## Esclarecer uma tarefa ou agendar um pedido

Enquanto o agente trabalha, envie uma esclarecimento como “Marque contratos sem data de fim separadamente.” A pessoa que iniciou a execução pode enviar uma atualização apenas com texto entre etapas, com o mesmo modelo, configurações e ferramentas. Anexos, referências de alteração, pesquisa de projeto e mudanças de modelo exigem uma execução separada. As atualizações não podem pular solicitações anteriores na fila. Se o agente estiver aguardando uma resposta ou aprovação, responda em seu cartão.

- Abra **Mensagens pendentes** e expanda **Configurações de solicitação**. Verifique o modelo, o modo, a localização, os anexos, as habilidades, as conexões MCP e altere as referências. Em um projeto, os membros podem ler a fila. Apenas o autor com acesso de escrita pode editar uma entrada. Donos e editores de projeto podem remover entradas ou pausar a fila. A fila aceita até 100 solicitações pendentes. Pausar retém solicitações futuras, incluindo atualizações. Após uma cancelamento ou falha, verifique se a fila foi pausada. Use o botão de parada separado para interromper a execução atual.:
- Se uma entrada precisar de atenção, escolha **Editar**. **Salvar e revalidar** mantém suas configurações existentes. Para alterar os modelos, selecione um no chat e escolha **Salvar com configurações do compositor**. Isso também aplica o esforço de raciocínio atual, modo, habilidades e conexões MCP. A entrada mantém seus anexos, escopo de busca e referências. Remova entradas indesejadas e retome a fila.
- Se a conexão cair durante o envio, use **Verificar recebimento** primeiro. Se não foi aceito, escolha **Retentar o mesmo envio** para evitar duplicatas.

## Comparar respostas

Pass o mouse sobre uma mensagem ou a aba de suas ações. Para prompts longos, escolha **Requerir expansão** para ler o texto completo. **Copiar Markdown** copia toda a mensagem original, incluindo um prompt colapsado. Um sinal de confirmação confirma a cópia. O botão de cópia dentro de um bloco de código copia apenas aquele bloco.

| Ação | Resultado |
| --- | --- |
| Gerar outra resposta | Obtenha uma alternativa para a mesma pergunta. Selecionar uma versão abaixo da resposta altera a ramificação ativa para todos na conversa. A próxima mensagem continua a partir dessa versão. |
| Editar e ramificar | Inicie uma nova ramificação com um prompt editado. O histórico anterior permanece disponível. |
| Ramificar em novo chat | Copie o caminho da mensagem e os anexos para o mesmo espaço até este ponto. Uma pergunta selecionada abre como um rascunho com suas referências de alteração. Reanexe arquivos e reescolha a busca para essa pergunta. Processos e o espaço de trabalho permanecem atrás. |

Use o menu de título para renomear a conversa ou excluí-la com todas as ramificações. Pare o trabalho ativo antes da exclusão. Fechar a aba do navegador permite que o trabalho do servidor continue. Mantenha o aplicativo de desktop conectado para comandos locais.

## Verifique o uso e libere o contexto

Abra **Informações da conversa** no cabeçalho para ver o último modelo de resposta, contagem de mensagens e execuções, principais etapas do agente, chamadas e uso de tokens relatados pelos provedores. Um traço significa que as informações não estão disponíveis.

Abra o **Contexto** ao lado do compositor para inspecionar instruções, definições de ferramentas, mensagens e resultados. A estimativa cobre um pedido preparado e exclui o rascunho atual. Valores do provedor e reuso de cache estimado podem variar.

Escolha **Contexto compactado** ou envie `/compaction Keep deadlines, section numbers and unresolved questions`. Os primeiros 2.000 caracteres das instruções após o comando são usados. Durante uma execução, a compactação espera por um limite de etapa. Ela também roda automaticamente perto do limite. O modelo recebe um resumo, enquanto o histórico e os resultados completos das ferramentas permanecem disponíveis. Verifique citações contra os originais. A compactação mantém a contagem de mensagens inalterada. Uma vez que o chat tenha 1.000 mensagens em todas as ramificações, comece um novo e traga um resumo curto. Se o pedido ainda for muito grande, remova anexos e ferramentas desnecessários ou comece uma nova conversa.

[Planos, atividades e recuperação](guide:agents/)

## Compartilhar fotos

Use **+ → Anexos**, solte arquivos no compositor ou cole da área de transferência. As imagens carregadas aparecem imediatamente no rascunho. Revise a ordem e remova arquivos extras antes de enviar. Uma mensagem aceita até dez arquivos. Use PNG, JPEG ou WebP estático até 10 MiB e 20 megapixels por imagem.

Tente “Crie um sala de estar com a mesa da primeira foto e o sofá da segunda.” Para substituição, anexe o original e uma amostra. Tente “Substitua o casaco na primeira foto pelo casaco da segunda. Mantenha o rosto e o fundo.” Para editar um resultado anterior nesta ramificação, consulte aquela resposta e anexe a nova amostra.

Para comparar um resultado com sua amostra, pergunte: 'Compare a jaqueta na resposta mais recente com a segunda foto. Verifique a cor, o corte e os bolsos.' Para uma comparação lado a lado, [configure a análise de imagem](guide:images/) com um modelo que aceite ambas as imagens em uma única solicitação. Durante a edição, o agente também pode comparar um rascunho com as entradas originais e uma versão anterior, se elas se encaixarem. Habilitando **Usar máscaras** para um editor compatível, permite que o agente alveje uma região específica. Para especificar uma região exata, anexe uma [máscara](guide:images/) e identifique-a pelo nome. Ao substituir um objeto, especifique a cena a manter e a foto de onde tirar o objeto.'}

Para uma tipografia precisa, pergunte: “Use Python to add Happy New Year! to the last poster and return a PNG.” Com a execução de código habilitada, o assistente pode copiar a imagem para o [workspace](guide:workspace/) para processamento. As aprovações de escrita e comando usuais se aplicam.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/chat.md)

[Memória pessoal e de projeto](guide:memory/)
