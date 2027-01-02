---
title: "Backups e atualizações"
---

Leia as [notas de versão](https://github.com/liderman/runoza/releases) e planeje uma janela de manutenção. Deixe que os trabalhos em execução e aprovações terminem. Registre o digest atual da imagem, o nome do projeto Compose e quaisquer overlays.:

## Faça um backup consistente

Impede novas solicitações e pause tarefas agendadas. Salve o anterior `compose.yaml`, overlays e `.env` com ambas as chaves de criptografia. Faça um snapshot consistente do banco de dados, objetos e volumes terminais (`terminal-home` e `terminal-key`) com os escritores parados.:

- **PostgreSQL e RustFS integrados.** O [script de backup no repositório de fontes](https://github.com/liderman/runoza/blob/main/docs/operations.md#backup-copy) requer um container PostgreSQL em execução e um volume RustFS nomeado. Execute-o a partir do diretório de instalação com o `BACKUP_PROJECT` correto. Ele para os escritores e normalmente os reinicia. Defina `BACKUP_KEEP_STOPPED=true` para mantê-los parados após um backup bem-sucedido. Salve os arquivos Compose separadamente.:
- **Serviços externos.** Coordene os backups de bancos de dados externos, buckets e arquivos de terminal com seus operadores. O script local não pode capturar uma instalação externa.:

Faça backup de pastas de desktop locais separadamente. Verifique a restauração em isolamento antes de atualizar.:

## Atualizar a pilha

Verifique o novo `compose.yaml` contra os checksums de lançamento e substitua o arquivo Compose antigo. Mantenha o ambiente existente. Revise as novas variáveis e remova ou atualize qualquer `RUNOZA_IMAGE` override. Use o mesmo nome de projeto e overlays do anterior.

<!-- upgrade -->

Confirme que ambas as tarefas de inicialização terminaram com o código 0. Verifique `/health/ready`, faça login, abra um arquivo e execute um teste de chat. Verifique o acesso ao terminal, atualize o cliente desktop para a mesma tag e retome os agendamentos que você pausou. Se a migração falhar, inspecione os logs e o esquema antes do rollback. Imagens mais antigas podem exigir uma restauração completa.

## Se a atualização falhar

1. Restrinja o acesso durante a investigação. No diretório de instalação, inspecione `docker compose ps -a` e `docker compose logs --tail 100 migrate api worker`. Mantenha os detalhes de erro livres de credenciais e informações pessoais.
2. Para um esquema incompatível, restaure a imagem anterior e o arquivo Compose, o banco de dados, os objetos, os volumes do terminal e as chaves originais juntos em um projeto separado. Inicie a API e o worker apenas após restaurar cada componente. Faça backup das pastas do Desktop separadamente.
3. Verifique o login, uma conversa anterior, o download de um arquivo, a conexão do modelo, o terminal e o processamento da fila. Impede chamadas externas ao vivo e tarefas agendadas duplicadas durante um teste de restauração. Altere o tráfego após a verificação.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/releases.md#deploy-or-upgrade)

## Memória pessoal e de projeto

Faça backup antes da migração 068. Mensagens antigas começam excluídas da memória. Mantenha a versão principal do PostgreSQL. Se ativou pgvector, restaure em um banco com essa extensão. Pare os processos de trabalho e confira lotes pendentes antes de retomá-los. Para reverter, restaure o aplicativo, o banco, o armazenamento e as chaves do mesmo backup.

[Memória pessoal e de projeto](guide:memory/)
