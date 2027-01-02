---
title: "Configuração do servidor"
---

Inicie com [instalação](guide:install/). Uma implantação padrão requer os seis segredos em `.env`. Essas configurações adicionais se aplicam à versão `compose.yaml`. Edite-os no diretório de instalação. Veja [papéis](guide:team/) para acesso às configurações da web.

## Endereço e conectividade

- `BIND_ADDRESS` e `PORT` definem a vinculação do host. Use `127.0.0.1` e `3000` para trabalho local ou um proxy no mesmo host. Se o port estiver ocupado, altere-o e verifique a configuração do proxy.
- Defina `PUBLIC_ORIGIN` como a origem exata do navegador, incluindo esquema e qualquer porta não padrão, sem caminho ou barra final. HTTP é aceito apenas para `localhost`, `127.0.0.1` e `[::1]`. Para outros hosts use HTTPS, por exemplo `https://ai.example.org`. Encaminhe solicitações para a porta Runóza. Verifique uma resposta em streaming e conexão terminal. Desabilite o buffer do proxy para fluxos de eventos HTTP para que as respostas apareçam conforme são geradas.
- Para [Artefatos](guide:artifacts/), use o mesmo `PUBLIC_ORIGIN` na API e no worker. Encaminhe `/a/` para a API sem cache e preserve os cabeçalhos de segurança. Não registre URLs temporárias de arquivos.
- Para um erro de origem, compare a barra de endereço com `PUBLIC_ORIGIN`. Após alterá-lo, verifique também o [callback OIDC](guide:team/). Mantenha `OIDC_ALLOW_INSECURE_HTTP=false` em produção.

## Banco de dados e arquivos

Por padrão, o `COMPOSE_PROFILES=local-db,local-storage` inicia o PostgreSQL e o RustFS. Configure serviços externos antes da instalação. Alterar apenas um endpoint não move os dados existentes. [Faça um backup](guide:upgrades/) de uma instalação funcional primeiro.

| Serviço: | Configuração: |
| --- | --- |
| PostgreSQL Externo: | Remova o `local-db` dos perfis. Configure o `DATABASE_URL` com o host, porta, banco de dados e credenciais. Conceda permissões ao usuário do banco de dados para migrações.: |
| S3 Externo: | Remova o `local-storage`. Configure o `S3_ENDPOINT` com o esquema, um `S3_BUCKET` dedicado, `S3_REGION`, `S3_ACCESS_KEY` e `S3_SECRET_KEY`. Mantenha o `S3_PATH_STYLE=true` para o `host/bucket/key`. Use o `false` para o `bucket.host/key`.: |
| Ambos externos: | Deixe o `COMPOSE_PROFILES=` vazio e configure ambas as conexões. Verifique a conectividade a partir dos containers, faça o upload de um pequeno arquivo e baixe-o.: |

Dedique armazenamento a cada instalação. Limpeza remove objetos ausentes do banco de dados. Mantenha `SECRETS_KEY` e `PROVIDER_SECRETS_KEY` entre movimentos e atualizações. Perdi-los pode tornar configurações criptografadas inacessíveis.

## Terminal compartilhado

`TERMINAL_MEMORY=2g` e `TERMINAL_CPUS=2` limitam todo o container. Para o serviço embutido, deixe `SHARED_TERMINAL_URL` e `SHARED_TERMINAL_API_KEY` não definidos. O job `terminal-init` cria uma chave. Para apontar o worker para um Open Terminal externo, defina ambas as variáveis. O terminal embutido e seu job de inicialização ainda começam no projeto Compose padrão. Para `SHARED_TERMINAL_URL` use um origem HTTP ou HTTPS sem credenciais, caminho, consulta ou fragmento. Forneça uma chave de API de uma linha com pelo menos 32 caracteres. Use uma instância dedicada com `OPEN_TERMINAL_MULTI_USER=true` e um `OPEN_TERMINAL_USER_PREFIX` vazio. Um proxy entre o worker e o Open Terminal deve suportar conexões WebSocket. Verifique [execução e persistência de arquivos](guide:workspace/) em um chat de teste.

## Funcionalidades opcionais

| Variável | Quando alterá-la |
| --- | --- |
| `RUNOZA_MAX_SUBAGENT_DEPTH` | Profundidade inicial de delegação de 0 a 16, normalmente 4. Uma vez salva para uma organização, ajuste-a em [Assistant](guide:assistant/). |
| `RUNOZA_READ_BATCH` | Ativar leituras agrupadas de resultados salvos e metadados. |
| `RUNOZA_MODEL_JOURNAL` | Ativar limites de rodadas salvos e recuperação limitada após interrupções. |
| `RUNOZA_RESEARCH` | Ativar junto com o diário para [pesquisadores](guide:agents/) apenas leitura. |
| `RUNOZA_ROLLBACK_PREVIEW` | Verificar [revisões](guide:workspace/) mais antigas salvas através da API sem escritas. Isso não adiciona controles à interface. |
| `RUNOZA_ROLLBACK_APPLY` | Ativar junto com a pré-visualização para permitir restaurações de arquivo confirmadas separadamente. |
| `RUNOZA_SKILL_DIRECTORIES` | Definir diretórios visíveis à API para [habilidades e conjuntos](guide:skills/). Montar os diretórios no container também. |
| `MCP_ALLOWED_INTERNAL_ORIGINS`, `MCP_OAUTH_ALLOWED_ORIGINS` | Exceções para serviços internos e endpoints HTTPS OAuth adicionais. Vazio por padrão. Veja [formato e acesso MCP](guide:extensions/). |
| `MCP_CATALOG_MAX_TOOLS` | Máximo de ferramentas em um catálogo de conexões. Aceita 1–20.000, normalmente 2.000. Catálogos maiores são rejeitados. |
| `MCP_FORM_TIMEOUT_SECONDS` | Aguarde 5–300 segundos para uma resposta de formulário MCP, padrão 120. |

Alternativas de leitura em lote, diário, pesquisa e reversão estão desligadas por padrão. Por exemplo, para permitir verificações de reversão sem gravações, adicione ou atualize os seguintes valores em `.env`.

```dotenv
RUNOZA_ROLLBACK_PREVIEW=true
RUNOZA_ROLLBACK_APPLY=false
```

## Versões do container

O arquivo de lançamento fornece as imagens para o Runóza, PostgreSQL, RustFS e Open Terminal. O digest do RustFS é definido diretamente no arquivo Compose. Deixe `RUNOZA_IMAGE`, `POSTGRES_IMAGE` e `SHARED_TERMINAL_IMAGE` não definidos para uma instalação padrão. Para um registro privado, especifique cópias verificadas com versões e digests correspondentes. Revise todas as sobreescritas na atualização. Um `RUNOZA_IMAGE` antigo no ambiente tem precedência sobre o novo arquivo de lançamento.

## Aplicar alterações

Aguarde o trabalho ativo terminar. Mantenha o nome original do projeto Compose e quaisquer sobreposições de configuração. Para uma instalação padrão, execute esses comandos a partir do seu diretório.

```sh
docker compose config --quiet &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

`/health/live` verifica o processo da API. `/health/ready` verifica o esquema do banco de dados, o armazenamento de objetos e o batimento cardíaco do worker. Se retornar 503, verifique essas três dependências. Uma vez pronto, tente um pedido de chat. Para falhas de inicialização, inspecione `docker compose logs --tail 100 migrate api worker` localmente. Para problemas de terminal, verifique `terminal-init terminal worker`. `LOG_LEVEL` aceita `info` por padrão, além de `debug`, `warn` e `error`. Mantenha logs brutos e `.env` privados. Siga [instruções de atualização](guide:upgrades/) ao alterar versões.

## Memória

[Memória pessoal e de projeto](guide:memory/)

O Compose usa PostgreSQL 18 com pgvector instalado. Faça backup antes da atualização. Em **Estado**, ative pgvector e atribua um modelo de vetores. Um banco externo precisa da extensão compatível e de permissão para ativá-la. Durante a reconstrução ou sem extensão, a busca textual continua disponível. Trocar de modelo cria um novo índice mesmo com a mesma dimensão.
