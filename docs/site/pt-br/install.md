---
title: "Instalar Runóza"
---

Runóza roda no seu servidor. Uma vez que estiver em execução, todos na sua equipe podem usar um navegador. O [app de desktop](guide:desktop/) adiciona pastas locais e um navegador incorporado.

Para usar um agente de IA com acesso ao terminal, escolha **Copiar prompt de instalação** na [página inicial](/#agent-install) e cole o texto no chat do seu agente. O ícone de olho abre uma prévia. O próprio site não instala nada. Verifique onde o agente planeja implantar o servidor. Insira senhas, chaves e o primeiro token de login no Runóza.

Para testar em seu computador, [copie os comandos Docker Compose](/#docker). Eles geram as chaves e iniciam o servidor. Siga os passos manuais abaixo para configurar um servidor para sua equipe.

Para uma implantação em equipe, primeiro [planeje seu piloto](guide:pilot/).

## Baixar uma versão

Use **Docker Engine e Docker Compose v2** em um host Linux amd64 ou arm64. A imagem do servidor inclui o aplicativo. O Compose inicia o PostgreSQL, o RustFS e um terminal compartilhado ao lado dele.

:::caution[Instalação existente?]
Siga o [guia de atualização](guide:upgrades/) para manter seus dados e chaves.
:::

Para uma nova instalação, escolha uma tag em [GitHub Releases](https://github.com/liderman/runoza/releases). Inclua o prefixo `v`, por exemplo `{{release}}`. Execute os dois blocos no mesmo shell Linux ou macOS. O segundo baixa e verifica os arquivos.

<!-- install -->

## Configurar o servidor

Após ambas as verificações dizerem `OK`, execute `cd runoza` e abra `.env`. Gere seis segredos independentes usando `openssl rand -hex 32` uma vez para **cada um dos seis campos abaixo**. Deixe campos opcionais vazios, como as listas de permissão MCP, inalterados.

- `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` protegem o banco de dados e o armazenamento.
- `SECRETS_KEY` e `PROVIDER_SECRETS_KEY` devem ser cada um 64 caracteres hexadecimais. Faça backup deles com os dados.
- `BOOTSTRAP_TOKEN` deve ter pelo menos 32 caracteres. Use-o para criar o primeiro administrador e mantê-lo configurado para inícios de servidor subsequentes.

Mantenha o endereço local `http://127.0.0.1:3000` para testes no mesmo host. Para uso remoto, coloque um proxy reverso HTTPS à frente do serviço e defina `PUBLIC_ORIGIN` como a origem exata do navegador, sem barra final. Se o proxy estiver em outra máquina, defina `BIND_ADDRESS` como o endereço LAN do servidor e restrinja o acesso a esse proxy.

## Iniciar e verificar

```sh
docker compose config --quiet &&
  docker compose pull &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

Em uma instalação padrão, procure por cinco serviços saudáveis. As tarefas de uso único `migrate` e `terminal-init` devem sair com o código 0. Abra o endereço configurado, insira `BOOTSTRAP_TOKEN` e crie um administrador. [Conecte um modelo](guide:models/) para iniciar sua primeira conversa.

Para desligar e manter os volumes nomeados, execute `docker compose down`. O terminal compartilhado é destinado a uma organização confiável. [Verifique como a execução funciona](guide:workspace/) antes de dar acesso à equipe.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/README.md#quick-start)
