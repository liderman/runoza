---
title: "Modos do agente e permissões salvas"
sidebar:
  label: "Permissões do agente"
---

Para uma primeira tarefa, selecione uma [pasta de testes](guide:workspace/) e **Pergunte-me**. Tente “Encontre o comando para executar os testes no README. Não edite nada ou execute os testes.” Isso permite que você veja quais arquivos o agente usa antes de conceder acesso mais longo.

## Escolha um modo de conversa

Abra o **Modo Agent** ao lado da caixa de mensagem antes de enviar um pedido. Aguarde o término da execução atual antes de alterar os modos de aprovação. Em um projeto, é necessário acesso de proprietário ou editor. O modo de aprovação se aplica às suas próprias execuções nessa conversa e torna-se o padrão para novas conversas. Se o menu estiver ausente, peça a um administrador para verificar **Código** ou **Conexões MCP**. O modo de planejamento também requer um espaço de trabalho de servidor configurado ou uma pasta local selecionada.

| Modo | Quando usá-lo |
| --- | --- |
| **Pergunte-me** | Decida por si mesmo. Ações que exigem consentimento aguardarão por você, a menos que uma regra existente as cubra. |
| **Aprove para mim** | Um [modelo revisor](guide:review/) verifica ações elegíveis. Você decide se a verificação não concede aprovação. Um administrador deve habilitar este modo primeiro. |
| **Acesso total** | O agente pode executar comandos disponíveis e usar ferramentas sem confirmação rotineira. Escolha **Habilitar acesso total**. O modo permanece ativo até que você o altere. |
| **Modo de planejamento** | Em um workspace, explore a tarefa e concorde com um [plan](guide:agents/) primeiro. Escolha um modo de aprovação para execução. |

O **Acesso total** ainda respeita bloqueios explícitos, acesso ao projeto e permissões de dispositivo. Formulários MCP interativos não estão disponíveis. Uma ferramenta pode retornar um erro se precisar de acesso adicional. [Tasks](guide:schedules/) possuem suas próprias configurações de aprovação. Alterar o modo de chat deixa as configurações existentes da tarefa intactas.

## Decida o que permitir

Quando um cartão de ação aparecer, revise o local de execução, arquivo, comando ou URL, argumentos e efeito esperado. Apenas a pessoa que iniciou a execução pode aprová-lo. Os detalhes da ação mostram se uma pessoa, um revisor ou uma regra salva tomou a decisão.

- **Permitir uma vez** abrange apenas esta ação com os parâmetros propostos.
- **Rejeitar** pula a ação. Sob **Explicar um recuso**, você pode adicionar orientações breves, como “Abra o arquivo para leitura. Não execute o script.”
- **Opções de aprovação → Bloquear esta ação no chat… → Bloquear** armazena um bloqueio para esses parâmetros exatos nesta conversa. Ele dura até ser revogado, mesmo com acesso total. Argumentos alterados são avaliados separadamente.

### Permitir repetições

Selecione a seta ao lado de **Permitir uma vez** para escolher um escopo e uma duração. As opções dependem da operação. Ações sensíveis podem não ser elegíveis para permissões salvas.

1. Escolha esta conversa ou, para uma pasta local, todas as conversas que a utilizam. Mantenha **Permitir uma vez** para uma única ação.
2. Verifique a correspondência. Uma regra de arquivo pode permitir a mesma operação em versões posteriores do arquivo. Um comando que termina com três pontos permite diferentes argumentos após o prefixo listado. Tal regra exclui cadeias de shell, substituições e redirecionamentos.
3. Reabra o menu para alterar a duração, se necessário. O padrão é 30 dias. Outras opções são **Esta execução**, **Até revogado** e, onde suportado, **Até que esta janela feche**. A última opção também expira após um minuto offline.
4. Revise o escopo e a duração no cartão. Escolha **Permitir e lembrar**.

### Verifique o que uma regra de grupo abrange

- Um grupo de arquivos cobre arquivos comuns em toda a área de trabalho e suas subpastas. **Ler e editar arquivos** inclui criar arquivos. Caminhos ocultos, chaves, instruções do agente e anexos são verificados separadamente.
- Um grupo de inspeção cobre as formas suportadas de `pwd`, `ls`, `wc`, `cat`, `head` e `tail`. Uma única regra de comando com três pontos de suspensão cobre apenas o prefixo indicado.
- As permissões do site são limitadas a uma origem HTTPS neste chat. **Abrir e ler** inclui esperar e rolar. **Ler e interagir** também pode cobrir cliques. Digitar e enviar formulários exigem verificações separadas.
- Um grupo MCP suportado se aplica ao mesmo método, conexão e configuração. Apenas os valores de paginação `page`, `offset` e `limit` podem variar no intervalo de 0–500. Verifique os parâmetros no cartão de ação.

No **Pergunte-me**, para uma [janela Mac](guide:desktop/), você pode permitir navegação até desconectar. Digitar, salvar e enviar exigem verificações separadas.

## Confie em um projeto ou pasta

Vá para **Configurações → Conta → Permissões do Agente → Espaços de trabalho confiáveis**. A lista inclui projetos de servidor que você possui ou edita e pastas de espaço de trabalho em seus dispositivos vinculados. Você também pode usar **Confiança de projeto de servidor** dentro de um projeto. A seção aparece quando há pelo menos um espaço de trabalho elegível. Para execução local, defina a confiança na pasta, mesmo que o chat pertença a um projeto.

Em um chat de projeto, a regra de confiança padrão cobre a criação e edição de arquivos comuns do workspace com `write_file` e `edit_file`. Um comando de shell que altera o mesmo arquivo passa por uma verificação separada, assim como caminhos protegidos. Salvar sua própria seleção para o projeto do servidor ou pasta local substitui o padrão, mesmo que você limpe todas as opções.

Criar um arquivo de trabalho novo como `app/.test.js` segue as mesmas regras que criar `app/test.js`. O ponto inicial por si só não exige confirmação. Pastas ocultas, arquivos sensíveis como `.env` e `.npmrc` e alterações em arquivos ocultos existentes continuam sujeitos a análise separada.

Expanda um workspace, selecione operações e escolha **Permissões de salvamento**. As permissões se aplicam às suas execuções em todos os chats deste workspace até serem revogadas. Blocos explícitos ainda se aplicam. Uma ação sensível ou uma fora do seu pedido ainda pode precisar de revisão.

| Permissão | O que cobre |
| --- | --- |
| Ler, listar e pesquisar arquivos | Encontre e leia arquivos comuns. O modelo pode receber seus conteúdos. |
| Criar novos arquivos | Crie um novo arquivo. Alterações futuras podem exigir acesso de edição. |
| Editar arquivos existentes | Altere o conteúdo de um arquivo existente. Faça um backup do trabalho importante primeiro. |
| Inspeção e verificações de sintaxe | Formatos suportados de `ls`, `git status`, `node --check` e outras verificações. Git e Node podem executar código a partir de configurações locais. |
| Compilar e testar | Exemplos incluem `npm test`, `cargo build`, `go test` e `pytest`. Estes podem executar o código do projeto. |
| Instalar dependências travadas sem scripts | Exemplos incluem `npm ci --ignore-scripts` e `cargo fetch --locked`. Solicitações de rede e alterações no disco são possíveis. |

Apenas formas de comando suportadas são válidas. Operações combinadas exigem todas as permissões aplicáveis. Os comandos são executados com as permissões do usuário do ambiente, podem seguir links simbólicos e podem acessar fora da pasta do workspace. Conceda confiança apenas a projetos familiares.

## Revogar uma regra e verificar

- Para a confiança do espaço de trabalho, limpe as opções individuais ou selecione **Limpar tudo**, em seguida, **Salvar permissões**.
- Sob as permissões salvas, verifique a ferramenta, o escopo e a duração nas 200 regras ativas mais recentes. Selecione **Revogar**. Remover um bloqueio torna a ação elegível para revisão regular novamente.
- Repita o pedido de teste no modo **Pergunte-me**. Se uma ação ainda executar automaticamente, verifique as outras regras ativas e a confiança do espaço de trabalho. Alterar a confiança ou revogar uma regra envia as ações que ela aprovou de volta para revisão se a execução ainda não tiver começado. A revogação não desfaz ações concluídas. Revogar acesso a dispositivo e pasta [separadamente](guide:desktop/).
