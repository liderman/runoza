---
title: "Conexões MCP"
---

Conecte o MCP para permitir que o agente use ferramentas fornecidas por outro serviço, como uma ferramenta de busca para sua base de conhecimento interna. Para reutilizar um fluxo de trabalho, crie uma [habilidade](guide:skills/).

Habilitar **conexões MCP** em **Administração → Funcionalidades disponíveis**. Selecione um [model](guide:models/) com suporte a ferramentas. Use Streamable HTTP para um serviço com URL. Para um programa que roda em um workspace, escolha stdio e ative também **Código**.

## Conectar um serviço HTTP

1. Abrir **Extensões → MCP → Adicionar MCP**. Escolha quem pode usar a conexão. É pessoal por padrão. Compartilhar com um projeto requer permissão de escrita. Administradores podem adicionar conexões para toda a organização. O público vê as configurações de conexão. Cada pessoa fornece suas próprias credenciais.
2. Digite um nome de até 100 caracteres e escolha **Streamable HTTP**. Sob **Endpoint do MCP**, insira a URL final do serviço (até 2.000 caracteres), como `https://example.org/mcp`. Inclua o caminho do endpoint. Omita nomes de usuário, senhas, parâmetros de consulta após `?` e fragmentos após `#`. Redirecionamentos são bloqueados.:
3. Deixe **Ferramentas permitidas** em branco se você ainda não conhece os nomes exatos. Isso bloqueia todas as chamadas. Mantenha **Disponível no chat** marcado e selecione **Salvar**.:
4. Se o serviço exigir autenticação, conecte sua conta no cartão MCP. Pule este passo para um serviço público.:
5. Selecione **Configurar → Descobrir usando minha chave**. A descoberta consulta o endpoint salvo. Selecione apenas as ferramentas que você precisa e salve. Comece com uma ferramenta de leitura apenas. **Permitir todas as ferramentas descobertas** substitui sua seleção pela lista inteira, que pode incluir operações de escrita.

Você também pode inserir nomes exatos, um por linha. Use até 2.000 nomes únicos de 1 a 64 caracteres. Use letras A–Z ou a–z, dígitos, `-`, `_` e `.`. Descobrir ou atualizar ferramentas não concede acesso.

### Chave pessoal ou OAuth

- Para OAuth, selecione **Conectar OAuth → Abrir autorização**, conclua o login no site do serviço, retorne ao Runóza e escolha **Concluído**. Para alternar entre contas, use **Reconectar OAuth**.
- Para um token, selecione **Minha chave** ou **Alterar minha chave**. Cole apenas o token (até 8.000 caracteres) em **Bearer token**, sem o prefixo `Bearer`. Selecione **Salvar**. Salvar um campo vazio remove sua chave. **Cancelar** mantém-a inalterada.
- Se configurar ambos os métodos, a autenticação OAuth disponível tem precedência. Para remover ambos, desconecte o OAuth e exclua o token separadamente.

Limpar **Disponível no chat** e salvar desabilita a conexão para todos que a estão usando. Para desabilitá-la apenas para si mesmo, escolha **Extensões → Gerenciar → Catálogo → Para mim** e desligue a conexão na lista. Renomear ou desabilitar uma conexão preserva as credenciais. Salvar um transporte, endpoint ou comando diferente limpa o cache da ferramenta e remove chaves e credenciais OAuth **para todos que estão usando aquela conexão**. Reautorize e atualize as ferramentas após uma alteração.

## Permitir um endereço interno

Por padrão, o Runóza se conecta a serviços HTTPS públicos na porta 443. O servidor deve ser capaz de resolver o host para IPv4 e alcançá-lo. No Compose, `localhost` refere-se ao contêvedor chamador. Use um endereço acessível tanto da API quanto do worker. Para HTTP, uma rede interna ou uma porta diferente, um administrador do sistema abre **Administração → MCP**. Sob **Origens MCP internas permitidas**, insira até 100 origens confiáveis, uma por linha. Inclua apenas o esquema, host e porta.

| Onde inserir | Exemplo |
| --- | --- |
| Lista de administração | `http://192.168.1.100:9584` |
| Ponto de conexão | `http://192.168.1.100:9584/mcp` |

Omit wildcards, paths and secrets from the allowlist. Select **Salvar**. Changes apply without a restart, including subsequent requests in open sessions. Clearing the list removes organization exceptions. Additional entries from `MCP_ALLOWED_INTERNAL_ORIGINS` appear as read-only. In the server environment, separate origins with commas. If OAuth uses a separate host, add its exact origin to `MCP_OAUTH_ALLOWED_ORIGINS` as well. This list does not grant network access on its own.:

## Execute um programa via stdio:

Escolha **Extensões → MCP → Adicionar MCP → stdio · no workspace**. Instale o programa e as dependências no alvo [workspace](guide:workspace/) primeiro. Sob **Comando e argumentos**, insira o executável na primeira linha e cada argumento em uma linha separada. Use até 32 linhas de 2.000 caracteres cada. Mantenha segredos fora dos argumentos. Para um servidor instalado invocado como `node server.mjs`, insira

```text
node
server.mjs
```

Digite os nomes exatos das ferramentas permitidas e salve. O programa inicia quando solicitado em um ambiente de trabalho adequado. A execução do servidor requer Open Terminal. Para trabalho local, conecte-se ao [app de desktop](guide:desktop/) e selecione uma pasta no dispositivo à direita no chat.

### Conectar uma configuração local

Adicione uma definição ao seu usuário `config.toml` ou ao `.runoza/config.toml` no workspace selecionado. O exemplo usa uma variável de ambiente chamada `MY_MCP_TOKEN` no dispositivo. Substitua `search` pelo nome da sua ferramenta.:

```toml
[mcp_servers.docs]
command = "node"
args = ["server.mjs"]
allowed_tools = ["search"]
env = { TOKEN = "env:MY_MCP_TOKEN" }
```

Para stdio, defina `cwd` como um subdiretório de workspace usando um caminho relativo sem `..`. Em `env`, use apenas referências como `env:MY_MCP_TOKEN`. Ambos os nomes de variável devem começar com uma letra ASCII ou sublinhado e podem conter dígitos após o primeiro caractere. Para HTTP, substitua `command`, `args`, `env` e `cwd` por `url = "https://example.org/mcp"`. O servidor Runóza se conecta sem uma vinculação de dispositivo. Para qualquer transporte, `enabled = false` desabilita a conexão e um `allowed_tools` vazio bloqueia chamadas.:

No aplicativo desktop, abra **Extensões → Gerenciar → Fontes locais → Atualizar**. Selecione **Conectar** na entrada. Revise o comando, argumentos, diretório de trabalho, referências de variáveis e escopo de instalação, depois confirme. O Runóza registra as referências de variáveis e resolve os valores no dispositivo. O programa local recebe os valores e pode incluí-los na sua saída. Conecte apenas programas que você confia. Atualize o registro após alterações de configuração. Uma conexão stdio vinculada a um dispositivo pode ser pessoal ou compartilhada com um projeto. Ela requer um espaço de trabalho nesse dispositivo.:

No [CLI](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources), `mcp list --local` mostra entradas locais e `mcp test docs --local` inicia o programa salvo na pasta atual para verificar a conexão e a lista de ferramentas. Pré-visualize importações TOML ou JSON compatíveis com `mcp import ./mcp.json`. Adicione `--apply` para salvar entradas no `config.toml` do usuário ou inclua `--scope project` para escrever no `.runoza/config.toml` na pasta atual. Revise conflitos de nome antes de substituir entradas com `--replace`. Conecte as entradas sob Fontes locais.:

## Verifique o acesso em um chat:

Abra **Extensões → Gerenciar → Catálogo**, escolha o projeto e verifique **Escopo de configurações**. Alterar projetos redefinirá o escopo para **Para mim**. Ativar entra em vigor imediatamente. Configurações de projetos compartilhados exigem permissão de escrita. Configurações de organização exigem um administrador do sistema. O cartão mostra seu acesso efetivo após restrições de organização.:

A aba **Habilitado** lista as extensões habilitadas para você. A disponibilidade também depende das configurações do servidor, do workspace e do dispositivo. Para HTTP, selecione **Atualizar ferramentas**. Compare os contagens de ferramentas e esquemas permitidos no seu cache. **Fixar** pré-carrega esquemas disponíveis e torna-se disponível assim que você tiver esquemas para carregar. Sem pinning, o agente solicita esquemas conforme necessário. Autenticação e [action approvals](guide:permissions/) são verificações separadas.

Em um chat, abra o menu de adicionar → **Conexões MCP → Tentar**. Edite o exemplo, como “Use Knowledge base to find the return policy and give me its link. Leave everything unchanged.” Envie-o e verifique a ferramenta no histórico de atividades. Se o agente pesquisou o catálogo ou consultou um esquema, verifique uma chamada de ferramenta MCP separada e seu resultado. Se uma conexão cair durante uma escrita, verifique o resultado externo antes de tentar novamente.

### Se uma ferramenta fizer uma pergunta

Abra a conversa marcada. Verifique o servidor, a ferramenta e a pergunta no cartão de atividade. Apenas o dono da execução pode enviar uma resposta, recusar ou cancelar. Formulários suportam até 16 campos. Uma ferramenta pode solicitar texto de até 4.000 caracteres, uma data, um número, um número inteiro, uma resposta de sim ou não ou uma escolha única. Um asterisco marca campos obrigatórios. Revise os limites e os valores pré-preenchidos. Limpe campos opcionais para excluí-los.

**Enviar resposta** passa os valores para a ferramenta. **Recusar** e **Cancelar** informam à ferramenta sua escolha sem enviar valores de campo. Para encerrar toda a execução, selecione **Parar resposta** na conversa. Uma resposta fornece dados para a chamada atual sem conceder permissões adicionais. Insira senhas e chaves apenas nas configurações de conexão.

Habilite **Perguntas de ferramentas MCP** em **Administração → Funcionalidades disponíveis**. Formulários não estão disponíveis no acesso total e [tasks](guide:schedules/). A janela de resposta padrão é de 120 segundos. Defina `MCP_FORM_TIMEOUT_SECONDS` no ambiente do worker como um inteiro entre 5 e 300. Você pode reabrir um chat enquanto a chamada está ativa. Formulários expirados não aceitam mais respostas.
