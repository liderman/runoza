---
title: "Projetos, arquivos e busca"
---

Inicie uma conversa fora de um projeto para mantê-la privada. O ícone de pessoas identifica projetos compartilhados com membros da organização. Não há links públicos para conversas.

## Mover ou compartilhar uma conversa

Abra **… → Mover ou compartilhar conversa** no cabeçalho. Escolha um projeto e confira os membros ou crie um projeto ali mesmo, informando o e-mail de acesso e a função de cada colega. Escolha uma conversa pessoal para retirá-la de um projeto. Você precisa ser proprietário da conversa e dos projetos envolvidos.

Confira todas as ramificações antes de confirmar. O destino define o acesso ao histórico completo, aos [comentários dos widgets](guide:widgets/) e ao espaço de trabalho. Participantes anteriores sem permissão no destino perdem o acesso, mas mantêm as cópias já feitas. Os arquivos da biblioteca ficam onde estavam. Os anexos anteriores ficam indisponíveis no novo espaço, mas as respostas podem conter citações. Conclua as tarefas, esvazie a fila, feche os terminais e desconecte pastas locais e agendamentos ativos antes de mover.

## Configurar um projeto compartilhado

1. Selecione **Projetos** na barra lateral. Na página **Projetos e arquivos**, selecione **Criar projeto**. Dê a ele um nome reconhecível de até 160 caracteres, como “Contratos 2026”.
2. Opcionalmente, adicione até 16.000 caracteres de instruções, como “Cite the contract clause for each deadline. Say when a date is missing.” Deixar em branco para não adicionar instruções de projeto. Donos e editores podem alterar o nome e as instruções na aba **Instruções**. As execuções já iniciadas mantêm suas instruções originais. Alterar as instruções pode pausar a [queue](guide:chat/) para solicitações pendentes. Revise a solicitação e salve novamente.
3. Abra **Membros**, insira o e-mail de um membro existente da organização, escolha um papel e selecione **Conceder acesso**. Isso inclui conversas anteriores. Peça a um [administrador para criar uma conta](guide:team/) primeiro, se necessário.
4. Inicie um chat a partir da aba de conversas do projeto ou do seu grupo na barra lateral. Verifique o nome do projeto antes de enviar.

| Função | Acesso |
| --- | --- |
| Visualizador | Ler conversas, visualizar e baixar materiais |
| Editor | Participar também em chats e editar instruções, arquivos, indexação e coleções |
| Proprietário | Gerenciar também o acesso e excluir todo o projeto |

Um administrador precisa de membros do projeto para ver materiais privados. Para alterar um papel, insira o mesmo e-mail, escolha o novo papel e selecione **Conceder acesso** novamente. Use **Remover acesso** na lista de membros para revogar o acesso. As cópias já baixadas permanecem com o destinatário. Antes que os editores executem comandos, revise [confiança do projeto](guide:permissions/) e [de qual conta roda o shell](guide:workspace/).

## Escolha como compartilhar um arquivo

| Objetivo | Ação |
| --- | --- |
| Armazenar um arquivo ou compartilhar um download | Escolha **Arquivos → Carregar arquivos**. O upload de uma biblioteca sozinho não inclui o conteúdo em um prompt. |
| Envie um texto específico ou uma imagem | Abra **+ → Anexos**. Escolha arquivos de projeto em um chat de projeto ou arquivos pessoais em um chat privado. Verifique os anexos ao lado da sua mensagem. |
| Faça perguntas sobre um documento longo | Para um PDF, use [busca de projeto](#verificar-uma-citação). Um anexo regular não extrai o texto do PDF. O modelo recebe as passagens que correspondem à sua busca. |
| Processar dados com um script | Carregar para o [workspace](guide:workspace/), que possui armazenamento separado. |

Arquivos pessoais e cada projeto listam até 200 uploads recentes. Arquivos mais antigos ainda contam para as cotações. Os arquivos da biblioteca devem ser não vazios e ter no máximo 64 MiB cada. Cada uploader tem uma cota de 1 GiB e 1.000 arquivos, incluindo arquivos de projeto, revisões armazenadas e uploads inacabados. Quando um agente armazena um arquivo de resultado, os mesmos limites são verificados em toda a organização. Portanto, a salvaguarda pode falhar mesmo com espaço restante na sua cota pessoal. Se você atingir a cota, exclua arquivos não utilizados e permita tempo para limpeza de armazenamento.

Para pré-visualização de texto e anexação direta, use UTF-8 sem caracteres nulos, até 1 MiB e 60.000 caracteres. Suportados extensões são TXT, MD, CSV, JSON, JSONL, YAML, YML, XML, LOG, TS, TSX, JS, JSX, PY, GO, RS, JAVA, C, H, CPP, CSS, HTML, SQL e SH. Uma mensagem aceita até dez arquivos. Texto combinado, nomes de arquivos e metadados devem caber dentro de 60.000 caracteres. Divida entradas maiores em várias mensagens. [Image limits](guide:images/)

## Verificar uma citação

1. Um administrador da organização habilita **Funcionalidades disponíveis → Pesquisa de documentos do projeto**. Faça o upload de TXT, MD ou PDF com texto selecionável para o projeto. TXT e MD usam os limites de pré-visualização de 1 MiB e 60.000 caracteres. Execute OCR nos scans primeiro.
2. Escolha **Tornar pesquisável** do menu de arquivos. Para um PDF, aguarde **Pesquisável no projeto**. Se o processamento falhar, escolha **Reindexar**. Divida documentos com mais de 1.000 páginas, um milhão de caracteres extraídos ou 10.000 passagens.
3. Para restringir o escopo, escolha **Criar coleção**, digite um nome de até 120 caracteres e escolha arquivos. O seletor mostra arquivos TXT, MD e PDF prontos das últimas 200 uploads do projeto. Uma coleção pode conter até 1.000 arquivos. Os nomes devem ser únicos no projeto, independentemente do caso. Você pode salvar uma coleção vazia e preenchê-la depois. Abra uma coleção pelo nome para editar a membresia. Apenas arquivos indexados aparecem nos resultados. As coleções restringem a pesquisa. Todos os membros do projeto ainda podem baixar arquivos fora da coleção selecionada.
4. Em uma conversa de projeto, escolha **+ → Pesquisar arquivos de projeto** e selecione todos os arquivos ou uma coleção. Faça a pergunta: “Qual é o prazo de aviso que devemos dar ao fornecedor antes da renovação? Cite a fonte.” A pesquisa se aplica a esta mensagem. Remova o chip de pesquisa para cancelá-lo antes de enviar.
5. A pesquisa usa as primeiras 64 palavras da sua pergunta, corresponde a termos em inglês e russo e envia até cinco passagens correspondentes ao modelo. Abra um número de citação. Verifique o nome do arquivo, a página do PDF e os parágrafos circundantes. Se nada corresponder, verifique o status da coleção e do índice, depois tente a formulação exata do documento.

A repetição usa o índice atual e os membros atuais da coleção selecionada. **Remover da pesquisa do projeto** mantém o documento. Excluir uma coleção mantém seus arquivos. Escolha novamente um escopo válido antes de pesquisar.

## Antes da exclusão

Excluir uma conversa preserva arquivos de biblioteca independentes. Excluir um arquivo remove o acesso ao original e pode quebrar citações. Respostas existentes podem manter citações. Excluir um projeto remove todas as suas conversas e arquivos para cada membro. Pare as respostas ativas e baixe o que você precisa primeiro. O [export de conta](guide:team/) lista arquivos. Baixe seus conteúdos separadamente.

[Memória pessoal e de projeto](guide:memory/)
