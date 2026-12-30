---
title: "Ambiente de trabalho, terminal e histórico de alterações"
sidebar:
  label: "Arquivos e terminal"
---

Peça a um administrador para habilitar **Administração → Funcionalidades disponíveis → Código**. Comece com uma cópia descartável de um projeto sem segredos ativos. Em uma nova conversa, escolha **Trabalhar em** antes da primeira execução. Inicie uma conversa separada para alterar as localizações posteriormente.

## Escolha uma localização

- **Runóza server** funciona diretamente do navegador e do desktop. O Compose padrão inclui um terminal Linux compartilhado. Cada usuário tem um diretório de casa persistente e cada conversa tem uma pasta. Editores em uma conversa de projeto compartilhado usam a conta de terminal do proprietário da conversa. Este container compartilha kernel, rede e recursos. Use-o com colegas de equipe confiáveis.
- **Local · escolha pasta…** requer o [app desktop](guide:desktop/). Mantenha o dispositivo conectado. Mesmo em um projeto compartilhado, apenas o proprietário do dispositivo pode iniciar um novo pedido em uma conversa vinculada a uma pasta local. Os comandos executam com as permissões do seu SO. Em qualquer localização, o shell pode acessar outros caminhos disponíveis para sua conta.

Inicie com [Pergunte-me](guide:permissions/). Tente “Leia o teste falhando, explique a causa e proponha uma correção antes de editar.” Para revisar vários passos primeiro, escolha [Modo de planejamento](guide:agents/).:

## Use arquivos e terminais:

1. Abra **Arquivos e terminal** no cabeçalho da conversa. Escolha **Iniciar ambiente** se solicitado. Verifique o caminho local ou a etiqueta **Servidor Runóza · arquivos desta conversa** no topo.:
2. Abra **Arquivos**, navegue até o diretório e selecione **Nova pasta** ou **Novo arquivo**. Digite um nome sem caminho. Edite um arquivo de texto dentro do limite de 60.000 bytes UTF-8 e escolha **Salvar alterações**. Se a versão no disco mudou, compare antes de escrever novamente.
3. Selecione **Carregar arquivos** ou solte-os na área de upload. Cada arquivo pode ter até 10 MiB. Em caso de conflito de nome, o arquivo existente permanece intacto. Renomeie o arquivo de entrada e tente novamente. Escolha **Baixar arquivo** para obter um resultado sem publicá-lo no chat.
4. Abra **Terminal → Novo terminal**. Para um terminal local, confirme a abertura no seu computador. Os comandos que você digita executam imediatamente em qualquer alvo. Alterne entre até dois terminais. No Linux, crie um arquivo de teste em **Arquivos** e use `ls` para verificar se você o vê. A etiqueta `/workspace/` pode diferir do caminho real mostrado por `pwd`. Se desconectado, tente **Reconectar**. Verifique o resultado do comando anterior antes de repeti-lo.
5. Feche um terminal individualmente ou escolha **Parar ambiente** para encerrar comandos e terminais. Reiniciar nesta conversa preserva arquivos. Fechar o painel sozinho deixa o trabalho rodando. Ambientes de servidor param após inatividade. Verifique **Ambiente ativo até** quando mostrado, especialmente antes de trabalhos longos.

Se o ambiente do servidor não estiver disponível, verifique os [terminal services](guide:server/). Para trabalho local, verifique o status do dispositivo e a permissão de pasta.:

## Obter arquivos em uma resposta:

Uploads no Workspace estão disponíveis para scripts. Use [attachments](guide:projects/) para enviar material para um modelo ou pedir que leia um caminho específico. O agente pode copiar anexos de imagem desta branch para o Workspace. Faça upload de outros originais diretamente sob **Arquivos**. Para uma foto, tente: “Use Python para criar um thumbnail da foto anexada e retorne um PNG.” Transferência normal e aprovações de comando se aplicam.

Em uma resposta, siga o link do arquivo ou selecione **Baixar**. Cada caminho mostra primeiro a versão mais recente. Expanda **Versões anteriores** para resultados anteriores. Cópias idênticas são agrupadas. Um espaço de trabalho pessoal persistente pode manter um link protegido por checksum para o original. Se mudou, baixe a versão atual sob **Arquivos**. Um link local requer o computador conectado.

## Discutir linhas específicas

Novas edições mantêm caminhos e checksums. Apenas entradas mais antigas com versões de texto salvas suportam comparações completas e referências de linha. Para edições recentes, inspecione **Arquivos** ou use o histórico de controle de versão.

1. Abra **Alterações de arquivo → Todas as alterações de execução** em um cartão de ação e selecione um caminho. Se a execução mais recente usou código, você também pode abrir seu diário em **Arquivos e terminal → Alterações de arquivo**. Verifique se a escrita foi confirmada. As observações do shell podem ser incompletas e podem não estabelecer a autoria.
2. Clique em um número de linha no diff salvo e pressione Shift+clic no final do intervalo. Alternativamente, escolha **Antes** ou **Depois** e digite os números das primeiras e últimas linhas de 1 a 4.000, inclusive. Para uma linha, digite seu número duas vezes. Mudar de lado limpa o intervalo. Selecione **Discutir seleção**.
3. Adicione uma pergunta ao lado da referência. Cada mensagem aceita até quatro referências de até 100 linhas e 16 KiB cada. Cada trecho vem de uma revisão salva. Peça ao agente para reler o arquivo para verificar seu estado atual.

Se o conteúdo estiver disponível, escolha **Baixar revisões salvas (JSON)**. Você também pode usar isso quando a comparação for muito grande para exibir. Após 30 dias, a limpeza do servidor pode remover as revisões salvas, tornando a comparação e o retorno ao estado anterior indisponíveis. Mantenha cópias que você precisar com antecedência.

## Restaurar um arquivo

Para edições recentes, use um backup ou o histórico de controle de versão do seu projeto. Salve o arquivo atual separadamente e compare as revisões para preservar o trabalho dos colegas. Restaurar um arquivo deixa efeitos externos, como mensagens já enviadas, em seu lugar.

### Para integrações da API

A interface do Runóza não possui botão de desfazer. Entradas mais antigas com revisões armazenadas podem se qualificar para a [API do servidor](guide:server/). Ambas as etapas têm o padrão desligado. Apenas substituições confirmadas de texto UTF-8 existente com um histórico de revisão contínuo são suportadas. Novos arquivos, efeitos de shell, edições subsequentes ou versões ausentes podem impedir o desfeito de toda a execução.

1. Mantenha o ambiente ativo, aguarde o término do trabalho e feche os terminais. É necessário acesso de escrita no workspace. Pastas locais exigem o dispositivo conectado do proprietário.
2. Solicite uma verificação com `POST /api/v1/runs/{id}/rollback-preview` e um UUID único em `requestId`. Leia o resultado com `GET` no mesmo caminho com `/{requestId}` anexado. O preview deixa os arquivos inalterados. Os limites são 25 arquivos, 50 alterações e 8 MiB. Verifique o workspace, os caminhos e os checksums. A confirmação expira após 60 segundos.
3. Apenas após todas as verificações passarem e a restauração ser aprovada, uma integração pode enviar `POST /api/v1/runs/{id}/rollbacks` com um novo `requestId`, o ID de pré-visualização em `previewId` e o `confirmation` retornado. Envie `GET` para o mesmo caminho. Ele retorna suas últimas 50 operações para esta execução. Encontre o `id` retornado por `POST` em `operations` e verifique cada arquivo em `items`. Para resultados parciais, compare os arquivos atuais antes de tomar mais ações.:

[Backups e atualizações](guide:upgrades/)
