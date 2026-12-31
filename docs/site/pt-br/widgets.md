---
title: Respostas interativas
---

## Pergunte sobre gráficos, tabelas ou formulários

Peça “Mostre os pedidos em um gráfico interativo. Janeiro 100, fevereiro 120 e março 84”. Por padrão, o agente decide quando usar um widget. Em **+ → Respostas interativas**, escolha **Widgets sob demanda** ou **Só texto**. A escolha fica salva neste dispositivo apenas para esta conversa. Toda nova conversa começa no modo automático. O modelo precisa aceitar ferramentas. A resposta pode ter vários widgets entre parágrafos.

Se restar pouco espaço no contexto do modelo, a Runóza encurta as descrições das ferramentas de widgets. Se ainda assim elas não couberem, o agente poderá responder em texto. Para visualizações complexas, experimente um modelo com uma janela de contexto maior.

Se os dados já estiverem em um arquivo da conversa, peça ao agente para usá-lo. Ele pode salvar uma cópia de uma página HTML autônoma ou de um array JSON de painéis. Alterações posteriores no arquivo não afetam as respostas anteriores. Em uma tabela, você pode pedir a correção de uma única célula.

![Selecione uma barra e pergunte sobre aquela semana. Atualize o gráfico na próxima resposta ou publique uma cópia privada.](/widgets-pt-br.webp)

Para um valor, clique em um ponto ou em uma célula em **Ver dados**. Nunca digite senhas nos widgets.

Use **Selecionar vários** ou mantenha Ctrl (⌘ no Mac) pressionado ao clicar para adicionar ou remover barras ou linhas. Shift seleciona um intervalo de até 100 linhas na ordem visível. Pergunte sobre a seleção para anexá-la. O ponto de interrogação abre a ajuda do widget.

O formulário prepara um rascunho com a ação e os valores. Confira, edite se quiser e pressione **Enviar**. Publique o resultado. Um artefato independente não pode consultar o agente. A versão original usa os valores iniciais da revisão exibida. Publicar a visualização atual aplica filtros, ordenação e controles compatíveis à cópia.

Alterar um controle deslizante, caixa ou lista de um widget HTML independente adiciona uma prévia dos controles e números exibidos ao rascunho. Confira ou remova antes de enviar. Para mais detalhes, selecione uma área e anexe uma captura. Todos os [membros do projeto](guide:projects/) podem ler comentários. O proprietário e os editores podem responder.

## Atualize ou comente

Peça “Altere março para 96 e mantenha os outros meses”. A próxima resposta traz uma nova versão. A original continua mostrando 84. Compare versões no cabeçalho. Filtros e campos são pessoais. Editores de um projeto compartilhado podem comentar a seleção, responder e resolver a conversa. Adicione o comentário à pergunta para enviá-lo ao agente.

## Copie ou publique

Copiar a resposta gera Markdown com o resumo original e tabelas pequenas. Tabelas longas são abreviadas. O menu exporta a visualização atual, inclusive CSV para dados e SVG para gráficos. A imagem do HTML depende do conteúdo. Clique em **Publicar como artefato**, confira a versão e os valores e envie o pedido no modo Código com MCP ativo. Veja as [permissões do artefato](guide:artifacts/). O HTML é executado em um quadro isolado. Apps MCP externos precisam de uma interface autônoma compatível e exportam apenas o resumo.
