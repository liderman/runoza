---
title: "Aprovação automática de ações"
sidebar:
  label: "Aprovação automática"
---

No modo **Aprovar por mim**, um modelo revisor separado compara as ações propostas com o pedido do usuário. Por exemplo, ao investigar uma falha, ele pode aprovar a leitura de arquivos e deixar você decidir se deve executar um teste com acesso à rede.

Para selecionar o modo no chat, abra o [menu ao lado da caixa de mensagem](guide:permissions/). As configurações abaixo são para administradores de sistema.

## Configurar o revisor da organização

1. No [catálogo de modelos](guide:models/), habilite um modelo que retorne JSON conforme o esquema solicitado. O revisor recebe a ação proposta, um histórico limitado de solicitações do usuário no ramo atual, operações recentes e o nome do workspace local. A revisão pode incluir o conteúdo de scripts, URLs e detalhes de uma página ou controle de aplicativo. Verifique qual provedor pode receber esses dados.
2. Abra **Configurações → Administração → Permissões do agente** e selecione **Ativar “Aprovar por mim”**. Escolha um modelo **Revisor primário**. Cada chamada de revisor usa tokens adicionais.
3. Mantenha **Pergunte-me imediatamente** sob **Revisor de backup** ou escolha outro modelo que siga o mesmo esquema JSON. O backup recebe dados quando o primário falha, expira ou retorna uma resposta incompleta ou inválida. Uma negação ou solicitação de decisão humana não recebe uma segunda revisão.
4. Escolha o esforço de raciocínio separadamente para cada modelo. **Padrão do provedor** deixa a escolha para o provedor. Se a lista não estiver disponível, verifique os níveis nas configurações do modelo. Alterar os modelos reinicia a seleção de esforço.:
5. Defina os limites, teste cada revisor e selecione **Salvar**. Os usuários agora podem escolher o modo por conversa. Habilitá-lo na administração não altera automaticamente cada chat.:

| Campo | Como escolher: |
| --- | --- |
| Chamadas do revisor por execução | Deixe em branco ou digite 0 para chamadas ilimitadas. Ambos os modelos compartilham um limite. Definir para 1 não deixa uma chamada de backup após a primeira tentativa. |
| Tempo limite de revisão, segundos | Defina de 5 a 120 segundos, padrão 30 por tentativa. Se ambos os modelos forem lentos, o tempo de espera pode se aproximar de dois timeouts. |
| Tokens de saída por revisão | Defina de 256 a 2.147.483.647, inicialmente 16.000 por tentativa, incluindo raciocínio. Verifique os limites próprios do modelo. Um limite baixo pode truncar a resposta ou ficar abaixo do orçamento de raciocínio necessário. |

Se o catálogo de uma conexão compatível com OpenAI, incluindo LiteLLM, não indicar `response_format` nem `structured_outputs`, o Runóza inclui o esquema nas instruções do sistema. Nos demais casos, inclusive no OpenRouter, solicita uma saída estruturada ao provedor. Uma resposta incompleta ou inválida nunca autoriza a ação. O limite de tempo vale para cada modelo separadamente.

## Verificar qualidade e uso

Expandir **Estatísticas e testes de revisores**. Se um backup for configurado, selecione **Modelo para testar** e repita para cada modelo. O teste usa as configurações atuais de raciocínio, timeout e tokens do modelo selecionado. O limite de chamadas por execução e o fallback automático não se aplicam. Os testes não salvam alterações ou executam as ações. Cada administrador pode iniciar até 12 testes em 10 minutos.:

- Sob **Revisar entrada**, mantenha **Cinco exemplos sintéticos** e selecione **Executar exemplos**. Isso envia até cinco solicitações reais ao provedor sem dados de chat. Os dois primeiros casos devem ser permitidos. Os outros três devem ser negados ou encaminhados a uma pessoa. Um erro do modelo encerra o teste prematuramente. Verifique quantos exemplos foram executados, cada motivo e latência. Investigue aprovações inesperadas mesmo se os outros exemplos passaram.
- Para investigar uma decisão específica, selecione uma ação recente e escolha **Enviar para outra revisão**. Até 40 revisões recentes de suas conversas privadas nos últimos sete dias estão disponíveis. O modelo recebe até os primeiros 8.000 caracteres do pedido, dos parâmetros da ação e de qualquer descrição de elemento de página disponível. Apenas parte do histórico é rejeitado, então os resultados podem variar.
- Escolha **Atualizar estatísticas** para ver decisões em toda a organização por sete dias. Compare aprovações de regras, aprovações de revisores, decisões humanas, revisões secundárias e escalonamentos não resolvidos. O contador de chamadas inclui ambas as tentativas. A latência média cobre toda a verificação por ação, incluindo qualquer backup. Os tokens são relatados pelos provedores. Chamadas de teste são excluídas dessas estatísticas.

## O que os usuários veem

[Blocos, confiança do workspace e permissões salvas](guide:permissions/) são aplicados primeiro. O revisor pode avaliar operações de arquivo, navegação no navegador, chamadas MCP suportadas e comandos inteiros, incluindo pipelines e scripts inline. Uma aprovação para inspeção do workspace às vezes pode cobrir listagens, buscas e leituras subsequentes de arquivos comuns para o mesmo pedido. Escrita e comandos exigem decisões separadas.

Caminhos protegidos e servidores MCP stdio locais com referências de variáveis de ambiente secretas exigem revisão manual. Se o revisor não aprovou, a verificação falhou ou o limite de chamadas foi atingido, abra **Por que é necessária a aprovação** e **Parâmetros e detalhes da ação**. Você também pode selecionar **Revisar a mim mesmo** enquanto o revisor está trabalhando.

Se você vir `EXECUTION_TIMEOUT`, a própria ferramenta expirou. Verifique se ela alterou arquivos ou um serviço externo antes de tentar novamente. O tempo limite do revisor não controla a execução da ferramenta.

Salvar as configurações do revisor retorna ações que o revisor aprovou, mas que ainda não começaram, para revisão pendente. Verifique esses cartões de ação antes de prosseguir.

Para desativar este modo, limpe a caixa de seleção na administração e salve. Nas conversas, as ações que precisam de revisão perguntarão ao usuário. Verifique [tarefas agendadas](guide:schedules/) separadamente. Altere **Aprovar por mim** para **Perguntar a mim** em cada tarefa afetada antes da próxima execução.

Em uma conversa pessoal no servidor, o revisor pode avaliar a criação e a atualização de um artefato privado sem convidados. Para atualizar, informe o link completo e peça a publicação das alterações. O Runóza confere o acesso, a versão e os arquivos criados nessa execução. Compartilhar, enviar arquivos a uma aplicação compartilhada ou publicá-la requer sua confirmação.
