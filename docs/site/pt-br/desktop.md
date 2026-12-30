---
title: "Aplicativo de Desktop"
---

Primeiro [inicie o servidor](guide:install/). O Runóza Desktop se conecta a essa instalação e abre suas conversas e modelos. O aplicativo suporta pastas locais, o [navegador incorporado](guide:browser/) e, no Mac, janelas nativas do aplicativo.

## Escolha uma versão

Escolha a mesma tag do seu servidor em [GitHub Releases](https://github.com/liderman/runoza/releases). Baixe o arquivo de archive para seu sistema operacional e CPU. Escolha **arm64** no Apple Silicon e **x64** nos Macs Intel. Windows e Linux também oferecem x64 e arm64.

Antes de extrair, substitua o nome do arquivo de exemplo no comando abaixo e compare o resultado com a entrada desse arquivo em `SHA256SUMS.txt` da mesma versão.

| Plataforma | Verifique o arquivo | Inicie após extrair |
| --- | --- | --- |
| macOS | `shasum -a 256 archive.zip` | Mova o Runóza.app para Aplicativos e abra-o |
| Windows | `Get-FileHash archive.zip` | Abra `runoza.exe` |
| Linux | `sha256sum archive.tar.gz` | Execute `./runoza` em um ambiente de desktop com GTK e NSS |

Se os checksums forem diferentes, não inicie o arquivo. Os bundles carecem de assinatura de produção, notificação do macOS e atualizações automáticas. Use a versão web se o seu OS bloquear o cliente. Feche o aplicativo antes de substituir arquivos durante uma [atualização](guide:upgrades/).

**Por que o macOS pode pedir uma senha?** Runóza criptografa a conexão e as permissões de pasta em um perfil local. O Electron usa o [macOS Keychain](https://www.electronjs.org/docs/latest/api/safe-storage) para abri-lo. As versões atuais não possuem uma assinatura de desenvolvedor persistente, então o macOS pode pedir novamente após você substituir o aplicativo. Verifique a origem do build e o nome do aplicativo no diálogo do sistema. Nunca envie sua senha do Mac em um chat ou insira-a em um site.

## Emparelhar o dispositivo

Selecione o idioma atual para mudar o idioma da tela de conexão. Este computador memoriza sua escolha. **Alterar tema** salva o tema dessa tela no computador. Após o login, o espaço de trabalho usa configurações próprias de idioma e tema.

1. Digite o `PUBLIC_ORIGIN` exato do seu servidor sem caminho. O Compose local padrão usa `http://127.0.0.1:3000`. Verifique o porta, mesmo se o endereço já estiver preenchido. Servidores remotos exigem HTTPS.
2. Escolha **Entrar pelo navegador**. Faça login na conta pretendida no navegador e compare seu código com a janela do desktop. Aprove apenas uma conexão que você iniciou quando ambos os códigos coincidem. Selecione **Conectar dispositivo** e retorne ao aplicativo. Um código dura cinco minutos. Reinicie se expirar.
3. Abra **Configurações → Conta → Dispositivos de desktop**. Encontre seu computador na lista. **Online** significa que o aplicativo contactou o servidor nos últimos 15 segundos. Se mostrar **Offline**, verifique a conectividade, abra o aplicativo nesse computador e reabra a lista de dispositivos para atualizar.

Se a conexão não puder ser salva, verifique se o key store do SO está disponível. Para alternar entre servidores, conclua o trabalho local e escolha **Runóza → Alterar servidor ou Conectar**. Isso interrompe a execução local e limpa a conexão atual do aplicativo. Revogue o dispositivo antigo separadamente no servidor original. Um novo emparelhamento recebe um novo ID de dispositivo, mesmo no mesmo computador.

## Escolha uma pasta de workspace

Antes da primeira solicitação em uma nova conversa, abra **Trabalhar em → Local · escolher pasta…**. Selecione uma pasta de teste e confirme **Permitir para esta pasta**. Se a escolha estiver ausente, verifique que você está no aplicativo de desktop, pode editar o projeto e que tanto **Conversa** quanto **Código** estejam habilitados pelo administrador. Após a primeira execução, inicie uma nova conversa para alterar as pastas ou alternar para o servidor.

Peça ao agente para listar os arquivos sem fazer alterações. Verifique o nome da pasta e qualquer [solicitação de aprovação](guide:permissions/). A execução permanece nesse computador. Para [tarefas locais](guide:schedules/), deixe o aplicativo aberto e o computador online. As tarefas não se movem para o servidor automaticamente.

Os comandos executados com as permissões do seu sistema operacional podem acessar fora da pasta selecionada. Os arquivos lidos e os resultados dos comandos passam pelo servidor e podem ser enviados para o modelo. Para pastas compartilhadas, concorde sobre o que pode ser lido ou alterado. Veja [files and terminal](guide:workspace/).

## Compartilhar janelas no Mac

O uso do computador requer macOS 14 ou superior. Para uma verificação inicial, abra um documento em branco e peça ao agente para ler o título da janela.

1. Vá para **Configurações → Conta → Uso do computador**. Ao lado de **Acessibilidade**, escolha **Abrir Configurações**. Permita o Runóza no macOS. Se não estiver na lista, arraste-o do painel flutuante. Volte ao aplicativo e verifique se está marcado como **Permitido**.
2. Para capturas de tela e reconhecimento de texto, também permita **Gravação de Tela**. Pule isso se você precisar apenas da estrutura da janela e rótulos de controle. Reinicie o aplicativo se o macOS solicitar.
3. Em uma conversa com Code ativado, selecione o ícone de monitor ou aguarde o agente solicitar acesso. Selecione 1–12 janelas ou aplicativos. Verifique se contêm informações privadas. Seu conteúdo pode ser visível ao modelo e aos participantes da conversa.
4. Desligue **Controle** para ver janelas abertas. Ative para cliques, digitação, rolagem, arrastar e lançamentos de aplicativos. Uma entrada **Lançar** permite abrir o aplicativo selecionado e usar sua primeira janela. **Acesso visual** permite enviar imagens de janelas compartilhadas e texto reconhecido sem prompts para quadros individuais. Salvar uma captura de tela como anexo de chat requer confirmação separada. Escolha **Compartilhar**.
5. Verifique o nome da janela e o modo no botão do monitor. As ações rotineiras seguem o [modo de conversa](guide:permissions/). Se o agente solicitar outro aplicativo, revise seu nome, número de janelas e motivo no diálogo local. Aceitar concede controle das janelas listadas para o restante da sessão.

Se uma janela compartilhada abrir um painel **Abrir** ou **Salvar** anexado, o agente pode ver os nomes de arquivos e pastas lá. Com o Controle ativado, ele pode trabalhar dentro desse painel. Para ajudá-lo a escolher o arquivo correto, forneça seu caminho Mac absoluto. O agente pode usar Ir para Pasta (⌘⇧G) e verificar o arquivo selecionado antes de abri-lo.

O compartilhamento dura até 15 minutos. Clique no monitor novamente ou pressione **Command + Shift + ponto** para parar imediatamente. Sair da conversa, travar a tela ou colocar o Mac em suspensão também encerra o acesso.

Se você tiver que habilitar a gravação de tela durante uma execução e reiniciar o aplicativo, retorne a essa conversa em até 30 minutos. Escolha **Continuar** se mostrado e conceda o acesso à janela novamente. O Runóza não repete o clique anterior automaticamente após um reinício.

## Revogar acesso

- **Runóza → Revogar Acesso à Pasta do Espaço de Trabalho** remove todas as concessões de pasta de espaço de trabalho no aplicativo. Acessos futuros exigem outra aprovação. Isso deixa [permissões salvas e confiança no espaço de trabalho](guide:permissions/) no servidor. Revise-as antes de permitir a pasta novamente.
- Em **Conta → Dispositivos de desktop**, selecione **Revogar** ao lado do computador. O Runóza encerra as sessões do dispositivo e cancela as solicitações em fila e despachadas no servidor. Verifique o computador para ver se há algum comando que já tivesse começado. A revogação não pode reverter seus efeitos. Os arquivos permanecem no computador. Revogar apenas uma sessão ativa deixa o dispositivo emparelhado. Após reemparelhar novamente com um novo código, inicie uma nova conversa e escolha a pasta novamente. As conversas locais anteriores permanecem vinculadas ao dispositivo antigo.
- Altere as permissões do macOS separadamente em **Privacidade e Segurança**.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md)
