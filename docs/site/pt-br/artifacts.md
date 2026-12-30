---
title: Artefatos
---

## Publicar pelo chat

No modo **Código**, peça “Use a habilidade artifacts para publicar um painel privado chamado Céu com index.html, estilos, um script e um logotipo. Envie o link”. Habilite Código e MCP. A [habilidade](guide:skills/) fixa seis ferramentas integradas. Não é preciso conectar um servidor MCP externo. Valem as [regras de aprovação](guide:permissions/) habituais.

Em **Artefatos**, pesquise por nome, descrição ou autor e confira as datas de criação e atualização. Cole o link ou `/a/nome-hash/` no chat e descreva as alterações. A versão publicada continua disponível enquanto o agente edita o rascunho. O link permanece o mesmo ao publicar novamente.

Em uma conversa pessoal no servidor, o [revisor](guide:review/) pode aprovar a publicação de um aplicativo que só você pode acessar. Inclua o link ao pedir alterações. Aplicativos compartilhados, mudanças de acesso e rascunhos com alterações de outra sessão exigem sua confirmação.

## Escolher quem pode abrir o link

O proprietário seleciona **Compartilhar**, escolhe o público e salva. O padrão é **Só eu**. **Minha organização** permite a leitura por membros autenticados. **Qualquer pessoa com o link** dispensa login. Para links restritos, entre no mesmo servidor pelo navegador que abre o link.

Informe o e-mail de um membro. O **Leitor** vê arquivos publicados. O **Editor** também altera rascunhos e publica. Só o proprietário gerencia o acesso e exclui o aplicativo. Os convites continuam válidos após mudanças no acesso geral. Revogue cada um ou peça explicitamente ao agente para manter o acesso apenas para você e revogar todos os convites. O agente pode liberar a leitura para a organização. O acesso anônimo é ativado pela interface.

## Preparar os arquivos

Coloque `index.html` na raiz e use caminhos relativos. Inclua scripts, estilos, imagens e fontes locais. O ambiente isolado bloqueia solicitações externas, envio de formulários, workers e armazenamento local. Se os recursos privados expirarem após uma hora, reabra o link original. Não publique segredos.

O agente usa `artifact_list`, `artifact_create`, `artifact_read`, `artifact_upload`, `artifact_publish` e `artifact_visibility`. Envie até 64 alterações por lote. Cada rascunho aceita até 256 arquivos e 64 MiB no total. O servidor guarda os arquivos no S3 e verifica o acesso a cada solicitação. Cada organização pode ter até 1.000 aplicativos e 1 GiB de arquivos de artefatos, incluindo rascunhos.
