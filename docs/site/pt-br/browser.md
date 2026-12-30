---
title: "Ferramentas web e de desktop"
sidebar:
  label: "Pesquisa, navegador e janelas"
---

A pesquisa web e o leitor de página do chat exigem um provedor de pesquisa. Você pode usá-los nos aplicativos web e de desktop. Para compartilhar uma página com o agente e trabalhar na mesma aba, abra o navegador embutido no [app de desktop](guide:desktop/). No Mac, você também pode compartilhar janelas individuais de aplicativos.:

## Pesquisa na web

Como administrador do sistema, abra **Configurações → Administração → Pesquisa web**. As novas execuções usarão a lista atualizada de conexões da organização. Cada chamada verifica se a conexão ainda está habilitada e usa a chave atual.

1. Escolha **Adicionar provedor**. A versão atual suporta Exa para busca na web. Selecione-o e digite um nome único de até 60 caracteres. O agente distingue conexões pelo nome. Os nomes são insensíveis a maiúsculas e minúsculas.
2. Cole a chave de API do serviço de busca. Selecione **Testar conexão**. Isso busca por “Software de código aberto” e pode consumir créditos. Testar deixa as alterações não salvas.
3. Mantenha **Disponível para o agente** marcado. Selecione **Usar como padrão** para rotear consultas aqui quando nenhum provedor for especificado. Escolha **Salvar**.
4. Em um novo chat, pergunte “Encontre a documentação oficial do PostgreSQL sobre backups, leia a página e faça o link para ela.” Verifique a fonte e abra o link. As consultas de pesquisa são limitadas a 400 caracteres. O leitor pode abrir apenas os resultados encontrados durante a execução atual, através da conexão que os encontrou. Para abrir outro URL, use o navegador incorporado. O provedor recebe termos de pesquisa e URLs de página. Mantenha detalhes privados fora de ambos.:

**Para alterar uma conexão**, escolha **Editar**. Deixe a chave em branco para testar ou salvar com a chave anterior. Uma nova chave a substitui após salvar. Se o provedor rejeitar consultas, verifique a chave, créditos restantes e [limites de pesquisa e leitura](guide:assistant/).:

**Para alterar o padrão**, selecione **Usar por padrão** em outra conexão habilitada e salve. Se você desabilitar ou remover o padrão atual, o Runóza seleciona a conexão habilitada mais antiga. Desabilitar todas as conexões desliga a pesquisa. Desabilitar preserva a chave. Confirmar **Excluir** remove a conexão e sua chave.

## Navegar juntos

Para que o agente use o navegador, habilite **Código** para a organização e envie um novo pedido fora do **Modo de Planejamento**. O agente pode abrir uma página por si só. Para escolher a página inicial, siga estes passos.

1. Em um chat de desktop, você pode editar e selecionar o ícone de globo **Navegador incorporado** no cabeçalho. Digite um endereço HTTP ou HTTPS sem credenciais embutidas. O Runóza adiciona `https://` quando você omitir o esquema. Escolha **Ir** ou pressione Enter.
2. Peça ao agente para encontrar uma seção na página, comparar duas abas ou preencher um formulário de exemplo. Ele compartilha as mesmas abas e segue o [modo de aprovação](guide:permissions/). O texto da página e os controles podem chegar ao modelo. Para análise de prints, configure [análise de imagem](guide:images/).
3. Use Back, Forward, Reload e a barra de abas. Você pode ter até 12 abas. Downloads, pop-ups e solicitações de permissão do site são bloqueados. Para usar o navegador do sistema em vez disso, verifique o campo de endereço e escolha **Abrir no navegador do sistema**. Você pode precisar fazer login separadamente.
4. **Fechar aba ativa** fecha uma página. Escolha **Fechar navegador** ou alterar conversas para encerrar a sessão. Isso limpa as abas e os dados temporários do site. Salve quaisquer endereços que precisar primeiro.

HTTP 403 significa que o site negou o acesso. Verifique se você tem acesso ao material. HTTP 429 significa que o site está limitando as solicitações. Tente novamente mais tarde.

## CAPTCHA

Sob **Configurações → Administração → Navegador**, o administrador do sistema define a posição inicial do interruptor **Bypass de CAPTCHA** para todos os usuários no servidor. Ele começa desligado em uma nova instalação. Para **Modelo de CAPTCHA**, escolha uma organização habilitada [chat model](guide:models/) ou **Sem modelo · pergunte diretamente ao usuário**. Selecione **Salvar**. Se o modelo anterior não estiver disponível, substitua-o ou escolha a opção sem modelo.

No navegador incorporado, os usuários podem sobrescrever o interruptor para uma aba individual. Desligar o padrão ainda permite que os usuários o liguem. Para sempre solicitar assistência humana na sua organização, selecione a opção sem modelo. Quando o interruptor está ligado e um modelo está configurado, o agente principal pausa durante a verificação. Um assistente separado recebe uma descrição da tarefa e da verificação. Ele também pode acessar detalhes da aba e resultados de análise de imagem. O agente principal continua a tarefa após a verificação.

Se o interruptor estiver desligado, nenhum modelo estiver configurado ou o site exigir uma pessoa, conclua a verificação na própria aba e responda “Concluído” na mesma conversa.

![Configurações do navegador exibindo um modelo CAPTCHA dedicado](/browser-pt-br.webp)

## Uso do Computador

Para compartilhar uma janela de aplicativo, ative **Código** e envie um novo pedido fora do **Modo de planejamento**. No macOS 14 ou posterior, selecione o ícone de monitor **Uso do computador** no chat ou espere um pedido de acesso. Para instruções detalhadas, siga [Share windows on Mac](guide:desktop/#compartilhar-janelas-no-mac). Ele cobre permissões do sistema, seleção de aplicativo, acesso visual e retomada após reinício. Para parar o compartilhamento imediatamente, pressione **Command + Shift + period**.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md#embedded-browser)
