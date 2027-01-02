export default {
  name: "Português (Brasil)",
  prefix: "/pt-br/",
  openSource: "Código aberto",
  features: "Recursos",
  docs: "Documentação",
  releases: "Versões",
  start: "Instalar",
  title: "Ambiente de trabalho de IA de código aberto para web e desktop",
  heading: ["Uma nuvem de IA", "para sua equipe"],
  sub: "Hospede o Runóza em seu próprio servidor. Use modelos em suas GPUs para documentos internos e conecte APIs da nuvem para trabalho público. Acesse as mesmas conversas e projetos na web e no desktop.",
  filters: {
    all: "Todos os recursos",
    chat: "Conversas e tarefas",
    research: "Documentos e pesquisa",
    development: "Ferramentas do agente",
    team: "Administração e acesso",
  },
  featureSearch: "Recursos de busca",
  noFeatures: "Nenhum resultado. Altere a busca ou escolha outra categoria.",
  menu: "Menu",
  language: "Idioma",
  skip: "Pular para o conteúdo",
  intro: "Como as equipes usam o Runóza",
  more: "Explorar todos os recursos",
  guide: "Ler o guia",
  headline: "Recursos do Runóza",
  lead: "Explore como sua equipe pode trabalhar com documentos, executar código e revisar ações de agentes. Cada fluxo de trabalho vincula ao seu guia de configuração.",
  source: "Código-fonte",
  sidebar: {
    start: "Começar",
    use: "Chat e arquivos",
    agent: "Trabalhando com agentes",
    models: "Modelos e APIs",
    admin: "Administração",
  },
  privacy: {
    title: "O que sai do seu servidor?",
    local:
      "O Runóza armazena conversas e arquivos na sua infraestrutura. Se os documentos devem permanecer na rede da empresa, use modelos locais para chat, ditado, revisão de ações e ferramentas de imagem. Para títulos de chat, escolha um modelo local ou desative o pedido extra.",
    cloud:
      "Um provedor de nuvem recebe o contexto de cada solicitação. Isso pode incluir histórico de chat, trechos de arquivos e saída de comandos. Revise também conexões de busca e MCP e restrinja o tráfego de saída.",
    link: "Planeje um lançamento piloto",
  },
  install: {
    downloadFor: "Baixar para",
    desktop: "Baixar desktop",
    platforms: "Outras plataformas",
    close: "Fechar",
    connection:
      "Conecta-se ao seu servidor Runóza. Compatibilize a versão do desktop com a versão do servidor.",
    releases: "Todas as versões",
    recommended: "Recomendado",
    size: "MiB",
    macHelp:
      "Abra o menu Apple → Sobre este Mac. Selecione Apple Silicon para chips da série M.:",
    preview:
      "Compilação assinada sem atualizações automáticas. Verifique o SHA-256 antes de extrair.:",
    pair: "Como conectar seu computador:",
    docker: "Hospede com Docker Compose:",
    instructions:
      "Para uma instalação local nova, use Docker Compose v2, curl e OpenSSL. Cole em um shell Linux ou macOS para criar uma pasta runoza, verificar os arquivos de lançamento e gerar seis segredos em sua máquina.:",
    https: "Para acesso da equipe, configure HTTPS e PUBLIC_ORIGIN.:",
    configure: "Configuração do servidor:",
    upgrade: "Atualize uma instalação existente:",
    open: "Em seguida, abra:",
    create:
      ", use BOOTSTRAP_TOKEN de runoza/.env para criar o administrador e: ",
    models: "conecte um modelo:",
    copy: "Copiar",
    done: "Copiado",
    select: "Selecionar para copiar",
  },
  agentInstall: {
    copy: "Copiar prompt de instalação",
    copied: "Prompt copiado",
    caption: "Deixe seu agente de IA instalar o Runóza",
    preview: "Visualizar prompt",
    title: "Instalar com um agente de IA",
    instructions:
      "Cole este prompt em uma conversa com um agente que tenha acesso ao terminal. Ele perguntará onde instalar o Runóza e verificará a configuração.",
    manual: "Texto selecionado. Copie manualmente.",
    label: "Versão estável mais recente",
    pause: "Pausar a animação de raios",
    play: "Retomar a animação de raios",
    prompt: [
      "Instale e configure o Runóza. Encontre a última versão estável no repositório oficial {repo} e me diga qual versão você escolheu.",
      "Leia a documentação atual em {guide} e os requisitos e instruções para a versão escolhida. Se o site e a versão divergirem, siga as instruções dessa versão.",
      "Pergunte onde eu quero implantar o app. Verifique o ambiente, recursos disponíveis e qualquer instalação existente. Se o Runóza já estiver instalado, proponha um plano de atualização seguro com backup e espere minha confirmação.",
      "Siga as instruções oficiais de instalação e verifique a integridade dos arquivos baixados. Armazene segredos com segurança e mantenha-os fora do chat e dos logs.",
      "Ajude-me a configurar o acesso, criar um administrador, conectar os modelos que eu escolher e configurar os recursos necessários. Quando houver opções, pergunte o que prefiro. Eu mesmo vou inserir as credenciais. Peça minha autorização antes de expor o aplicativo ao público ou fazer solicitações pagas.",
      "Verifique se o sistema funciona. Informe a versão instalada, a URL do aplicativo, os resultados das verificações e as instruções de manutenção.",
    ],
  },
  gallery: "Interface Runóza",
  zoom: "Aumentar",
  screens: {
    widgets: {
      title: "Respostas interativas",
      caption:
        "Selecione uma barra e pergunte sobre aquela semana. Atualize o gráfico na próxima resposta ou publique uma cópia privada.",
    },
    chat: {
      title: "Conversas",
      caption:
        "Planejando um beta fechado com um modelo local. A mesma conversa está disponível no aplicativo de desktop.",
    },
    models: {
      title: "Modelos",
      caption:
        "Pesquise o catálogo por nome, ID ou conexão. Este exemplo inclui um servidor de modelo local e OpenRouter.",
    },
    review: {
      title: "Aprovação automática",
      caption:
        "Dois modelos locais estão configurados para revisar ações. Eles compartilham um orçamento de chamadas por execução. Limites de tempo de espera e de tokens de saída aplicam-se a cada tentativa.",
    },
    browser: {
      title: "Navegador",
      caption:
        "As configurações do navegador exibem um modelo dedicado para CAPTCHA. Se a verificação exigir uma pessoa, ela pode assumir no mesmo aba.",
    },
  },
  items: {
    memory: {
      title: "Memória pessoal e de projeto",
      text: "Salve suas preferências ou fixe uma decisão da equipe. Troque de modelo e mantenha os registros no seu servidor.",
      detail:
        "Revise sugestões, consulte fontes e esqueça informações antigas. A busca textual funciona sem modelo de vetores.",
    },
    widgets: {
      title: "Respostas interativas",
      text: "Selecione uma barra e pergunte sobre aquela semana. Atualize o gráfico na próxima resposta ou publique uma cópia privada.",
    },
    models: {
      title: "Catálogo de modelos",
      text: "Conecte o OpenRouter ao seu próprio endpoint compatível com a OpenAI. Administradores podem pesquisar por nome, grupo ou ID e habilitar os modelos correspondentes em lote. No chat, filtre pelo provedor e ajuste o esforço de raciocínio em modelos suportados.",
      detail:
        "Atualizações preservam configurações manuais. Novos modelos permanecem desabilitados até que um administrador os habilita. Provedores sem suporte de descoberta podem ser configurados pelo ID do modelo.",
    },
    review: {
      title: "Revisão de ação",
      text: 'No modo "Aprovar por mim", as regras salvas são aplicadas primeiro. Um modelo separado verifica ações elegíveis contra sua solicitação. Um backup pode intervir se a verificação primária falhar. Você decide se a revisão concede permissão.',
      detail:
        "Quando um agente executa um teste, o revisor vê o comando inteiro, incluindo pipelines e scripts inline. Ambos os revisores contam para o mesmo orçamento. Uma vez gasto, a Runóza pergunta ao usuário.",
    },
    captcha: {
      title: "Verificação do navegador",
      text: "Atribua um modelo dedicado para verificações de CAPTCHA. O agente principal fica em pausa durante a verificação. Quando um site exigir uma pessoa, o usuário pode intervir através da mesma aba incorporada.:",
      detail:
        "A análise de capturas de tela tem sua própria configuração de modelo. Um modelo de texto pode gerenciar a conversa enquanto um modelo de visão lê um diagrama em um manual. A captura de tela é enviada ao provedor de visão.:",
    },
    projects: {
      title: "Busca de documentos:",
      text: "Indexe contratos em um projeto e selecione uma coleção para sua pergunta. Pergunte quando uma notificação de renovação é devido. Abra uma citação para verificar a resposta contra o trecho fonte e os parágrafos circundantes.:",
    },
    team: {
      title: "Funções e login único:",
      text: "Conecte um provedor OIDC ou use contas locais. Os donos de projetos atribuem editores e visualizadores. Os administradores de organização gerenciam recursos e revisam alterações de acesso no log de auditoria.",
    },
    desktop: {
      title: "Web e desktop",
      text: "Abra um chat no servidor da sua empresa em um navegador e continue no aplicativo macOS, Windows ou Linux. Para trabalhar em um repositório local, selecione uma pasta antes do primeiro pedido em um novo chat.",
    },
    schedules: {
      title: "Tarefas agendadas",
      text: "Escolha execuções manuais ou um agendamento, fuso horário e regras de execução perdida. Revise o histórico ou tente novamente uma tarefa. As tarefas do servidor executam com o navegador fechado. As tarefas locais exigem um computador emparelhado online.",
    },
    browser: {
      title: "Uso do navegador",
      text: "O agente desktop lê páginas, segue links e preenche formulários no navegador embutido sob as configurações de aprovação do chat. Isso requer Code fora do modo Plan. Fechar o painel ou alternar entre chats revoga o acesso.",
    },
    "computer-use": {
      title: "Uso do Computador",
      text: "No macOS 14 e versões posteriores, ative Code e selecione janelas para leitura fora do modo Plan. Ative o acesso de controle e visual separadamente. O compartilhamento termina após 15 minutos, quando você trancar a tela ou alternar entre chats.",
    },
    chat: {
      title: "Ramos de conversa",
      text: "Edite uma pergunta anterior preservando o ramo original. Inicie um chat separado a partir de uma mensagem selecionada no mesmo projeto, ou condense um longo fio de conversa.",
    },
    workspace: {
      title: "Execução de código",
      text: "Cada usuário recebe um diretório de casa em um terminal Linux compartilhado destinado a equipes confiáveis. Em um ambiente de trabalho local, os comandos são executados com as permissões do sistema operacional do usuário.",
    },
    extensions: {
      title: "Ferramentas MCP",
      text: "Conecte um serviço HTTP remoto ou um processo stdio local. Configure credenciais, selecione ferramentas e responda a perguntas no chat. Os administradores controlam o acesso a endereços internos.",
    },
    transcription: {
      title: "Transcrever arquivos de áudio",
      text: "Peça ao agente para transcrever uma gravação no seu espaço de trabalho. Ele usa o provedor de reconhecimento de voz configurado para ditado.",
    },
    dictation: {
      title: "Ditado de mensagens",
      text: "Use o microfone para converter a fala em um rascunho que você pode editar. Os administradores escolhem um serviço de reconhecimento de voz independentemente do modelo de chat.",
    },
    messages: {
      title: "Conversas e rascunhos",
      text: "Encontre uma conversa pelo título ou projeto. Escolha um modelo e o nível de raciocínio, anexe arquivos e envie seu pedido. Alterne entre conversas sem perder o texto do seu rascunho.",
    },
    queue: {
      title: "Seguimentos e fila",
      text: "Envie uma esclarecimento enquanto o agente trabalha. Pedidos com configurações diferentes aguardam uma execução separada. Pause a fila, edite pedidos pendentes ou remova-os.",
    },
    context: {
      title: "Contexto e uso de tokens",
      text: "Veja quanto espaço histórico, instruções e ferramentas ocupam. Inspecione o uso do provedor e informações de cache. Use /compaction para resumir uma longa conversa mantendo seu histórico completo.",
    },
    activity: {
      title: "Histórico de execuções",
      text: "Expandir uma execução para ver etapas, resultados das ferramentas e raciocínio quando o provedor fornecer. Responder a uma pergunta, parar o trabalho ou continuar uma tarefa interrompida.",
    },
    plans: {
      title: "Planejar antes de agir",
      text: "Deixar o agente investigar sem escrever arquivos ou executar comandos. Editar etapas, identificar bloqueadores e aprovar o plano para começar o trabalho. Acompanhar o progresso na conversa.",
    },
    delegation: {
      title: "Subagentes e pesquisa",
      text: "Dividir uma revisão de projeto entre ajudantes e inspecionar suas tarefas e resultados no chat. Administradores podem habilitar uma ferramenta de pesquisa dedicada de leitura apenas.",
    },
    collaboration: {
      title: "Projetos compartilhados",
      text: "Manter conversações da equipe e arquivos juntos. Definir instruções para novas respostas, adicionar membros por e-mail e decidir quem pode editar materiais.",
    },
    library: {
      title: "Biblioteca de arquivos e anexos",
      text: "Mantenha arquivos em uma biblioteca pessoal ou projeto. Arraste uploads, pré-visualize texto e escolha até dez anexos para uma mensagem.",
    },
    results: {
      title: "Resultados e versões",
      text: "Baixe arquivos das respostas. Runóza mostra o resultado mais recente para cada caminho e agrupa versões anteriores distintas. Baixe arquivos do workspace diretamente sem publicá-los no chat.",
    },
    vision: {
      title: "Análise de imagem",
      text: "Peça ao assistente para ler pequenos textos em uma captura de tela, ampliar um diagrama ou comparar um resultado com referências. Um modelo de visão configurado separadamente lida com as imagens.",
    },
    generation: {
      title: "Geração de imagem",
      text: "Descreva uma cena, formato e fundo. Administradores selecionam o gerador e limitam as tentativas. Baixe os resultados da resposta ou refine-os na mesma conversa.",
    },
    editing: {
      title: "Referências e máscaras",
      text: "Combine fotos ou substitua um objeto. Uma máscara limita as edições a uma área selecionada. Com a visão ativada, o agente pode comparar rascunhos com o original e refinar o resultado.",
    },
    web: {
      title: "Pesquisa na web",
      text: "Pesquise com Exa e peça links de fonte. O agente pode ler páginas encontradas durante esta execução. Use o navegador embutido para uma URL arbitrária.",
    },
    scratch: {
      title: "Arquivos do agente sem terminal",
      text: "O agente pode fazer anotações, manter resultados grandes de ferramentas e lê-los em partes, mesmo quando o código está desativado. Peça-lhe para exportar um arquivo para um workspace para processamento adicional.",
    },
    terminal: {
      title: "Editor de arquivos e terminais",
      text: "Crie pastas, faça upload de arquivos, edite texto e execute vários terminais ao lado do chat. Parar o ambiente encerra comandos e preserva arquivos.",
    },
    changes: {
      title: "Discuta alterações",
      text: "Verifique o caminho, o status e os checksums para novas edições. Para entradas mais antigas com texto salvo, compare versões e anexe linhas selecionadas a um acompanhamento.",
    },
    rollback: {
      title: "API de recuperação de arquivos",
      text: "Uma API de servidor opcional pode verificar edições antigas com revisões salvas e aceitar confirmação separada para restaurá-las. Use backups ou controle de versão para edições atuais.",
    },
    skills: {
      title: "Habilidades e conjuntos de habilidades",
      text: "Navegue por habilidades e conjuntos em abas separadas. Abra um cartão para inspecionar autores, ferramentas e arquivos, siga um membro de um conjunto ou deixe um like. Procure habilidades para incluir em um conjunto e descreva-o em Markdown. Os administradores escolhem quais itens instalar e fixar por padrão.",
    },
    builtins: {
      title: "Habilidades integradas",
      text: "Escolha entre 24 habilidades em seis conjuntos que cobrem documentos, desenvolvimento, pesquisa, imagens, uso de navegador e computador, e análise de dados. Use um comando com barra ou deixe o agente escolher.",
    },
    versions: {
      title: "Importação de habilidades e versões",
      text: "Escolha um ZIP, pasta ou vários arquivos. Pré-visualize instruções e metadados do SKILL.md antes de publicar. O agente pode ler arquivos de suporte e executar scripts dentro das permissões do workspace. Versões anteriores permanecem disponíveis.",
    },
    rules: {
      title: "Permissões e bloqueios",
      text: "Permita uma única ação ou salve uma regra para uma conversa, pasta ou site. Defina uma expiração, explique um recusa, bloqueie uma repetição ou revogue permissões.",
    },
    trust: {
      title: "Confiança do workspace",
      text: "Decida o que o agente pode fazer em uma pasta local ou projeto de servidor. Permita leituras de arquivos e decida separadamente se ele pode executar builds e testes.",
    },
    diagnostics: {
      title: "Diagnósticos do revisor",
      text: "Tente casos de amostra ou ações recentes de suas próprias conversas sem executar comandos. Examine as decisões dos últimos sete dias antes de alterar as configurações do revisor.",
    },
    assistant: {
      title: "Comportamento do assistente",
      text: "Escolha um modelo de título de chat, configure ferramentas de imagem e limite tempo, passos, profundidade de subagentes e armazenamento de arquivos. Verifique as dicas ao lado de cada limite nas configurações.",
    },
    accounts: {
      title: "Conta pessoal",
      text: "Escolha seu idioma e um tema claro ou escuro. Gerencie senhas, SSO, sessões e dispositivos emparelhados. Exporte conversas e metadados de arquivos como NDJSON.",
    },
    administration: {
      title: "Controles da organização",
      text: "Crie, desative ou exclua contas e redefina senhas locais. Ative ou desative chat, código, pesquisa de projetos, tarefas, habilidades, MCP e formulários interativos separadamente. Revise as alterações no registro de atividades.",
    },
    providers: {
      title: "Conexões da API",
      text: "Escolha uma API em nuvem ou insira um endpoint manualmente. Teste o catálogo e uma resposta do modelo, roteie uma chave ou desative temporariamente o provedor mantendo suas configurações de modelo.",
    },
    "model-options": {
      title: "Configurações por modelo",
      text: "Defina a janela de contexto e o limite de saída para um ID de modelo. Configure parâmetros de esforço de raciocínio e formatos de imagem. Escolha se listar o modelo no chat.",
    },
    modes: {
      title: "Modos do agente",
      text: "Escolha entre pedir para eu tomar decisões por você ou delegar revisões. Acesso completo pula prompts de aprovação rotineiros para suas execuções nesta conversa. Bloqueios explícitos e restrições de dispositivo continuam aplicáveis.",
    },
    pairing: {
      title: "Emparelhar um computador",
      text: "Compare o código no app e no navegador, confirme a conexão e verifique o status do dispositivo. Revogue o acesso de um computador independentemente das sessões do navegador.",
    },
    tasks: {
      title: "Histórico de tarefas e políticas de execução",
      text: "Defina um limite de execução, um tempo máximo de espera e uma pausa em caso de falha. Abra a conversa do histórico, pare o trabalho ou tente novamente uma execução não bem-sucedida com as configurações atuais.",
    },
    parallel: {
      title: "Leituras paralelas",
      text: "Quando o agrupamento está habilitado, o agente pode consultar habilidades, inspecionar esquemas MCP e ler resultados salvos simultaneamente. Verifique o tempo e o status de cada operação no registro de atividades.",
    },
    verification: {
      title: "Resultados de verificação",
      text: "As verificações reconhecidas mostram status e código de saída quando disponíveis. Expanda a saída para verificar quais testes realmente foram executados. Para resultados incertos, verifique os arquivos antes de tentar novamente.",
    },
    recovery: {
      title: "Execuções interrompidas",
      text: "Com o diário de modelo habilitado, a Runóza pode retomar a partir de um passo salvo. Verifique resultados não confirmados antes de continuar para evitar repetir uma escrita ou submissão.",
    },
    "mcp-access": {
      title: "Autenticação e acesso MCP",
      text: "Conecte-se com OAuth ou um token pessoal. Permita ferramentas específicas, atualize o catálogo e fixe esquemas de ferramentas. Administradores gerenciam exceções para endereços internos.",
    },
    "mcp-forms": {
      title: "Perguntas sobre ferramentas MCP",
      text: "Verifique o destinatário e responda a um formulário no chat, recuse ou cancele. Apenas a pessoa que iniciou a execução pode responder. Formulários interativos estão desabilitados para tarefas e Acesso total.",
    },
    "local-sources": {
      title: "Fontes MCP locais",
      text: "Conecte um programa do config.toml no aplicativo de desktop. Inspecione seu comando e argumentos, referencie variáveis de ambiente e atualize o registro após edições. Use a linha de comando para testá-lo.",
    },
    upgrades: {
      title: "Atualizações e recuperação",
      text: "Faça backup do banco de dados, objetos, volumes terminais e chaves. Atualize o Compose e verifique a saúde do serviço. Se um rollback exigir dados mais antigos, restaure um backup consistente.",
    },
    marketplace: {
      title: "Importação do catálogo de plugins",
      text: "Inspecione o marketplace.json usando a CLI. Importe habilidades de diretórios locais ou repositórios Git HTTPS. Revise e conecte entradas do .mcp.json separadamente.",
    },
    audit: {
      title: "Registro de atividades",
      text: "Verifique o tipo e a hora dos últimos 100 eventos da organização, incluindo alterações de permissão, atualizações de modelos e conexões, decisões de revisores e envio de tarefas.",
    },
    titles: {
      title: "Títulos de chat",
      text: "Deixe um modelo rápido sugerir títulos ou selecione um provedor e modelo específicos. O provedor pode receber texto de anexos. Para evitar uma solicitação separada, use o início da mensagem ou renomeie o chat por si mesmo.",
    },
    deployment: {
      title: "Auto-hospedagem",
      text: "Implante com Docker Compose, defina o endereço público e configure os recursos do terminal. Use o PostgreSQL e RustFS incluídos ou conecte um banco de dados externo e S3.",
    },
  },
};
