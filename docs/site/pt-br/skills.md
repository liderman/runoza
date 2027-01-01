---
title: "Habilidades e conjuntos"
---

Uma habilidade é um conjunto de instruções que você pode reutilizar em conversas. Por exemplo, uma habilidade de revisão de relatório poderia verificar o período, unidades e totais sempre. Um conjunto instala várias habilidades juntas. Para conectar sistemas externos, configure [ferramentas MCP](guide:extensions/) separadamente.

## Encontre e teste uma habilidade

1. Abra **Extensões → Habilidades** ou **Extensões → Conjuntos de habilidades**. Pesquise por tarefa, autor ou título. A pesquisa também corresponde a nomes de membros. Filtre por categoria, fonte ou status de instalação.
2. Selecione um cartão para ler a descrição e as instruções Markdown, inspecionar o autor, versão, metadados e ferramentas, ou baixar arquivos. Abra um membro de um conjunto ou veja quais conjuntos incluem uma habilidade. Use o coração em um cartão ou no diálogo de detalhes para adicioná-lo a **Curtido**. Habilidades e conjuntos têm classificações independentes. Selecione o coração novamente para remover sua preferência. Você também pode ordenar por nome.
3. Escolha **Instalar** para que o agente possa encontrar a habilidade. Para tarefas frequentes, selecione **Fixar**. Na lista fixada e nos resultados da pesquisa, o agente vê apenas nomes e descrições. Quando escolhe uma habilidade, o agente a executa pelo nome em um subagente. O subagente recebe as instruções e retorna um relatório. Ao desafixar a habilidade, ela continua instalada.
4. Em uma conversa, abra o menu de adicionar → **Habilidades** e selecione **Testar**. Edite o prompt sugerido antes de enviar. Para fornecer instruções explicitamente para uma única rodada, digite `/` no início de uma mensagem, escolha uma habilidade com as setas e Enter, depois adicione argumentos. Escape cancela a lista. Se os nomes coincidirem, escolha o comando com o prefixo correto. Para nomes inadequados como comandos, Runóza gera um comando a partir do ID de versão.

Você pode descrever o resultado desejado sem usar um comando `/`. O agente pode escolher uma habilidade quando as instruções ou os recursos dela ajudarem na tarefa. Por exemplo, “Crie uma apresentação com três slides” pode usar `presentations`. Para “Sugira um título para a apresentação”, uma resposta em texto costuma bastar. Fixar a habilidade deixa a escolha a critério do agente. Selecione `/presentations` para incluir as instruções explicitamente.

Você pode incluir explicitamente até 10 versões de habilidade em uma única solicitação. As instruções delas podem totalizar até 64.000 caracteres após a substituição de argumentos. O pinning é tratado separadamente.

Você pode pedir ao agente para encontrar e instalar uma habilidade ou conjunto e usá-lo na mesma execução. A instalação não concede permissões de comando ou dispositivo. O agente não pode instalar ou publicar habilidades no modo de planejamento.

## Explore o catálogo incorporado

As novas instalações vêm com seis conjuntos instalados e pinados contendo 24 habilidades. Um administrador pode ajustar esses padrões.

O conjunto de engenharia de software inclui [artifacts](guide:artifacts/) com seis ferramentas fixadas.

O conjunto Data analysis inclui [widgets](guide:widgets/) para criar respostas interativas.

| Conjunto | Exemplos |
| --- | --- |
| Documentos do Office | Crie ou inspecione arquivos XLSX, PPTX, DOCX e PDF. As bibliotecas relevantes devem estar disponíveis no workspace. |
| Engenharia de software | Explore code, fix bugs, review changes, write tests, reproduce behavior, prepare test environments or plan an architecture. |
| Pesquisa | Encontre fontes na web, compare evidências e teste hipóteses. |
| Imagens | Gere, analise ou processe imagens. |
| Navegador e computador | Trabalhe com uma aba do navegador ou uma janela Mac compartilhada. |
| Análise de dados | Processe arquivos grandes, concilie registros e crie gráficos. |

Se uma habilidade exigir acesso ao navegador, geração de imagens ou comandos, ative a função relevante e verifique o acesso no chat alvo primeiro.

### Apresentações em HTML, PDF e PowerPoint

No modo Código, escolha `/presentations` ou descreva a tarefa para um modelo que use ferramentas. Por exemplo, “Crie três slides sobre o piloto. Compare os 80 pedidos de janeiro com os 100 de fevereiro. Use fundo escuro e salve em HTML”. Em seguida, peça “Mantenha os dados, use fundo branco com detalhes em cobre e salve novas cópias em HTML, PDF e PPTX editável”.

A habilidade inclui um gerador em Python, quatro temas iniciais e um exemplo. Você pode personalizar cores, fontes, imagens e layout. O HTML funciona offline. Use as setas, os botões ou deslize o dedo para mudar de slide. O gerador salva as notas do apresentador apenas no JSON de trabalho e no PPTX.

Envie o original para Arquivos no [espaço de trabalho](guide:workspace/) (até 10 MiB) ou use um arquivo da pasta conectada. Informe o caminho e o formato desejado. Anexar o resultado à conversa pode exigir confirmação. Na visualização web sem scripts, role a página para ver os slides. Por padrão, as páginas do PDF viram imagens. Se for possível selecionar o texto, peça para recriar os slides a partir dele. Digitalizações podem exigir OCR. É possível recuperar o texto de outros arquivos HTML com uma seção `section` por slide. Confira o resultado. Slides mestres, animações e formatação complexa podem mudar. Gráficos e tabelas importados podem virar texto.

Os comandos exigem acesso ao espaço de trabalho e seguem as regras de aprovação habituais. Não é preciso instalar uma suíte de escritório. O terminal compartilhado padrão já inclui as bibliotecas. Em um ambiente local, basta Python 3 para HTML simples. Imagens usam Pillow, PPTX usa python-pptx e a saída em PDF usa WeasyPrint e pypdf. Para importar páginas PDF como imagens, adicione pdftoppm ou pypdfium2 ao pypdf. Confira as fontes para seu idioma. O [modelo revisor](guide:review/) pode avaliar a cópia de um script integrado com o nome original para um novo arquivo na raiz do espaço de trabalho. A execução é avaliada separadamente.

## Escreva instruções pessoais ou de projeto

Vá para **Extensions → Versões → Criar habilidade**. Digite um nome de até 100 caracteres, como `weekly-review`. Para um comando correspondente, use letras minúsculas em inglês e dígitos, separando palavras com hífen. Uma descrição de até 500 caracteres é opcional e ajuda o agente a selecionar a habilidade. O público padrão é apenas você. Para compartilhar, escolha membros do projeto e um projeto onde você pode escrever, ou toda a organização.

Em **Instruções**, descreva os passos, verificações e saída em até 32.000 caracteres. Por exemplo, “Verifique o período de relatório e os totais contra a planilha de origem. Liste as discrepâncias com os números das linhas. Se a planilha estiver faltando, peça-a.” Selecione **Publicar**. O público escolhido poderá ler o conteúdo.

Proprietários podem selecionar **Nova versão**, editar as instruções e publicar para o mesmo público. Sob **Versões**, escolha uma versão e selecione **Comparar com a versão anterior**. A prévia não altera nada. **Fixar esta versão para mim** habilita essa versão para sua conta. Uma execução já em andamento mantém sua própria snapshot de versão.

Para uma habilidade de texto, **Nova versão** abre o editor de instruções com um limite de 32.000 caracteres. Para uma habilidade empacotada, faça o upload do pacote completo revisado, incluindo arquivos de suporte. O público e as versões anteriores são preservados. Para uma fonte local, você também pode usar **Importar/atualizar** com o mesmo escopo. Uma publicação separada cria uma nova entrada.

## Publicar uma habilidade ou conjunto para todos na organização

1. Vá para **Extensions → Skills → Publicar habilidade**. Escolha um ZIP, uma pasta ou vários arquivos. Inclua exatamente um `SKILL.md`, no nível superior ou dentro de uma pasta comum. Escolha uma pasta ou ZIP para preservar caminhos como `scripts/check.py`. Selecionar arquivos individuais preserva apenas seus nomes.
2. Verifique a pré-visualização do nome, descrição, instruções, metadados e `allowed-tools` extraídos de `SKILL.md`. Escolha uma categoria da lista fixa. Uma categoria desconhecida padrão é **Geral**. Verifique os arquivos, incluindo scripts, e remova informações privadas e credenciais. Apenas **Publicar** os carrega e compartilha com a organização.
3. Para agrupar habilidades, abra **Conjuntos de habilidades → Criar conjunto**. Digite um nome de até 100 caracteres, uma descrição Markdown de várias linhas de até 4.000 caracteres e uma categoria. Pré-visualize a descrição. Selecione 1–256 habilidades compartilhadas na lista. A pesquisa preserva as seleções anteriores. Os conjuntos não podem incluir outros conjuntos.

Você pode pedir ao agente para publicar uma habilidade de texto ou um conjunto. Use o formulário de publicação para incluir arquivos. [As regras de aprovação de ação](guide:permissions/) se aplicam. Acesso completo permite publicação sem um prompt adicional.

O Runóza orienta o agente a escrever o nome, a descrição e as instruções de novas habilidades em inglês. Você pode pedir a execução da habilidade e receber o resultado no seu idioma.

Em `description`, explique em poucas palavras quando usar a habilidade e que resultado ela ajuda a obter. Considere pedidos que omitam o formato do arquivo. Teste com uma tarefa real e um pedido parecido que exija apenas uma resposta curta.

## Importar um pacote

Crie uma pasta `weekly-review` com um arquivo UTF-8 chamado `SKILL.md` em sua raiz.

```markdown
---
name: weekly-review
description: Use this skill to check a weekly report for dates and totals that differ from the source records.
category: Business
metadata:
  author: Operations team
  version: "1.0"
allowed-tools: read_file
---
Review the report for $ARGUMENTS. Compare dates and totals with the source.
List discrepancies and the row numbers where you found them.
```

1. Abra **Extensões → Gerenciar → Catálogo**. Escolha **Importar pasta** ou **Importar ZIP**. Um folder envolvente dentro do ZIP é suportado. Você pode organizar arquivos de suporte em `references/`, `assets/` e `scripts/`.
2. Revise os nomes dos arquivos e o tamanho. Mantenha-o pessoal ou selecione um projeto. **Importar e habilitar** carrega o pacote para seu servidor e o habilita sem fixar. Importar nunca executa scripts.
3. Em um chat com acesso aos arquivos relevantes, tente `/weekly-review April 1–7`. O texto do argumento substitui `$ARGUMENTS`.

O agente que executa a habilidade recebe os caminhos dos arquivos do pacote e pode ler o texto com `skills_resource`. No modo Código, o agente pode usar `skills_copy` para copiar um script e seus inputs para o workspace, depois invocar seu interpretador em um comando separado. Isso requer o interpretador e as permissões apropriadas. Importar nunca executa código.

**Se a importação falhar**, verifique o cabeçalho entre as linhas `---`. Inclua `name` (até 64 letras minúsculas e dígitos, com hífen opcional entre palavras) e um `description` não vazio (até 1.024 caracteres). Adicione instruções não vazias após o fechamento `---`. Em `metadata`, use um mapeamento plano com valores de texto, número ou booleano. Os limites são 128.000 bytes para `SKILL.md`, 128 arquivos, 10 MiB por arquivo e 20 MiB por pacote. Remova arquivos ocultos, caminhos inseguros e nomes duplicados insensíveis a maiúsculas/minúsculas.

Defina `disable-model-invocation: true` apenas para invocação manual. Isso também impede o pinning. Defina `user-invocable: false` para ocultar a habilidade do menu `/` e desabilitar **Tentar**. Desativar tanto a invocação automática quanto a manual impede o uso na interface de chat. Em `allowed-tools`, forneça até 128 nomes de até 256 caracteres cada como uma lista ou uma string separada por espaços ou vírgulas. Isso sugere ferramentas sem conceder acesso. Runóza não executa os campos `hooks`, `context` ou `agent`.

No aplicativo desktop, abra **Extensions → Gerenciar → Fontes locais** e selecione **Atualizar**. Runóza verifica `skills` no diretório de configuração e `.agents/skills` nos espaços de trabalho selecionados. Escolha **Importar/atualizar** para transferir alterações para o servidor. Para instalação de pasta, ZIP ou Git via terminal, veja o [guia CLI](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources).

### Importar catálogo de plugins

Para um catálogo de plugins compatível, execute `marketplace inspect ./marketplace.json` no CLI e revise as fontes. O comando `marketplace import ./marketplace.json --apply` processa diretórios locais e repositórios Git HTTPS, importa pacotes de habilidades e salva `.mcp.json` entradas na configuração local. Revise e conecte essas entradas em [MCP local sources](guide:extensions/) antes de usar.

## Configure padrões de instalação

Administradores do sistema podem abrir **Administração → Habilidades e conjuntos**. Preferências de instalação e travamento têm efeito imediato para usuários existentes e novos. Desativar a instalação automática deixa o item no catálogo.

- No mesmo nível, uma preferência individual de habilidade tem precedência sobre um conjunto. Desativar um conjunto mantém as habilidades compartilhadas disponíveis através de outros conjuntos instalados.
- **Usar conjunto padrão** limpa uma configuração de administrador individual. **Redefinir** no catálogo pessoal limpa sua própria escolha.
- Em **Extensões → Gerenciar**, verifique o escopo do projeto e das configurações. Preferências de chat prevalecem sobre as pessoais, que por sua vez prevalecem sobre as do projeto. Restrições da organização sempre se aplicam. Se todas as habilidades estiverem indisponíveis, verifique **Administração → Funcionalidades disponíveis → Habilidades**.

## Adicionar diretórios do servidor

Defina `RUNOZA_SKILL_DIRECTORIES` para caminhos absolutos acessíveis ao processo da API. Separe os caminhos com uma vírgula no Linux ou um ponto e vírgula no Windows. Para Docker Compose, adicione uma seção como esta em um arquivo de override.

```yaml
services:
  api:
    environment:
      RUNOZA_SKILL_DIRECTORIES: /catalog/team
    volumes:
      - ./team:/catalog/team:ro
```

Salve o arquivo de “Importar um pacote” em `team/weekly/SKILL.md`. Para adicionar um conjunto, crie `team/SKILLSET.json`. Os nomes das habilidades devem ser únicos dentro da raiz. Referencie membros da mesma raiz.

```json
{
  "name": "Report checks",
  "description": "Reconcile reports with source files",
  "category": "Business",
  "skills": ["weekly-review"]
}
```

Aplicar a configuração da API. Os arquivos são compartilhados com todas as organizações na instalação. Coloque arquivos de suporte em `scripts/`, `references/` e `assets/` ao lado de `SKILL.md`. Uma atualização faz um snapshot desses diretórios com cada versão de habilidade. Mantenha links e dados sensíveis fora deles. Após as edições, escolha **Administração → Habilidades e conjuntos → Atualizar catálogo** e verifique o filtro **Servidor**. As alterações criam novas versões. As entradas removidas desaparecem após uma varredura bem-sucedida. Se algum diretório configurado for ilegível ou tiver um manifesto inválido, Runóza mantém o último snapshot bem-sucedido de todos os diretórios do servidor. Corrija o problema e atualize novamente para publicar alterações de qualquer um deles.
