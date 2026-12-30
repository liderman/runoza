---
title: "Planeje um lançamento piloto"
sidebar:
  label: "Implantação piloto"
---

Comece com uma tarefa, como encontrar uma data de renovação em um contrato. Prepare um contrato de exemplo com detalhes fictícios em formato TXT, Markdown ou PDF baseado em texto. Utilize a mesma versão, `{{release}}`, tanto para o servidor quanto para o aplicativo desktop.

## Rastreie cada caminho de dados

| Ação | O que verificar |
| --- | --- |
| Conversa | O provedor selecionado pode receber histórico de ramificações, instruções de projeto e conteúdos de anexos. Ao alternar entre provedores para trabalho público, inicie uma nova conversa fora do projeto privado. |
| Títulos e imagens | Em [Assistant](guide:assistant/), verifique quem recebe o início da primeira mensagem (que pode incluir texto de anexos ou trechos de edições) e quais modelos lidam com análise, geração e edição. |
| [Ditado](guide:dictation/) | O provedor de transcrição recebe o gravação completa após **Concluído**. Verifique também qualquer roteamento de proxy. |
| Busca de documentos: | Os trechos recuperados entram no contexto do modelo. Verifique o provedor antes da sua primeira consulta. |
| Revisão de ação | Os revisores recebem detalhes da tarefa e da ação. Se um segundo revisor estiver configurado, verifique ambos os modelos. |
| Trabalho no Desktop | O conteúdo dos arquivos lido pelas ferramentas e a saída do comando passam pelo servidor. Capturas de tela podem chegar ao modelo de análise de imagens. |
| Ferramentas externas | Busca e MCP se conectam aos seus próprios serviços. Para um implantação interna, restrinja conexões outbound no nível de infraestrutura e verifique as rotas com dados de teste. |

Runóza se conecta a uma API de inferência existente. Para uso local, sirva um modelo no seu hardware e forneça um endpoint que o servidor Runóza possa acessar. [Configure um modelo](guide:models/)

## Teste o acesso com contas separadas

1. [Inicie o servidor](guide:install/) e configure o HTTPS com a URL exata em `PUBLIC_ORIGIN`. Um navegador é suficiente para o primeiro login.
2. [Conecte um modelo de chat](guide:models/) e habilita a busca de documentos de projeto em **Administração → Funcionalidades disponíveis**. Crie contas separadas para um editor e um visualizador. [Login OIDC](guide:team/) é opcional e não concede acesso ao projeto.
3. Crie um [projeto de teste](guide:projects/), faça o upload do contrato e envie a primeira mensagem em um chat de projeto. Conceda aos dois contas seus respectivos papéis de projeto. Verifique que um visualizador possa baixar o contrato e ler a conversa compartilhada, enquanto um editor possa alterar o conteúdo do projeto. Verifique que um não-membro não possa ver os materiais do projeto.:
4. Como editor, escolha **Tornar pesquisável** no contrato e espere o índice. No chat do projeto, escolha **+ → Pesquisar arquivos do projeto** e pergunte sobre o prazo de renovação com uma citação. Compare o trecho e o texto ao redor com o original.:

## Antes de introduzir dados reais:

- Habilite apenas as ferramentas que seu piloto precisa. Revise as ações manualmente antes de testar [aprovação automática](guide:review/) em tarefas de amostra.:
- O terminal padrão do servidor compartilha recursos entre usuários e assume uma equipe confiável. Comandos locais executam com as permissões do sistema operacional do usuário. [Escolha um workspace](guide:workspace/)
- Os arquivos de desktop desta versão carecem de uma assinatura de produção. Se sua política exigir aplicativos assinados, use o cliente web. O navegador incorporado e o acesso à janela do agente exigem o aplicativo de desktop.
- Pratique [restaurar um backup](guide:upgrades/) em um ambiente isolado. Verifique chats, arquivos e conexões de modelo após a restauração.
