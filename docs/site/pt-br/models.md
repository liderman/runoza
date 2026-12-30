---
title: "Conectar um modelo"
---

Um administrador do sistema conecta uma API e seleciona os modelos disponíveis para a organização. Para a primeira resposta, ative tanto uma conexão quanto pelo menos um modelo de chat. Abra **Configurações** na barra lateral.:

[Configuração do provedor e endpoints](guide:providers/) · <span id="model-capability-matrix">[Matriz de capacidades do modelo e comparação de APIs](guide:capabilities/)</span> · [Configuração de ditado](guide:dictation/#configuração-da-organização) · [Ferramentas de imagem](guide:images/)

## Adicionar uma conexão

1. Selecione **Fornecedores de modelos → Adicionar fornecedor**. Pesquise **Preset de fornecedor** por nome ou URL. Um preset preenche o nome, o tipo e a URL. Alguns serviços [requerem campos adicionais](guide:providers/). Escolha **Servidor personalizado / LiteLLM** para configuração manual. Dê à conexão um nome reconhecível de até 120 caracteres, como GPU Local. Sua equipe o vê ao selecionar um modelo.
2. Para **OpenRouter**, mantenha `https://openrouter.ai/api/v1`. Para **OpenAI-compatible / LiteLLM**, insira a URL base da API, geralmente terminando em `/v1`. Use o endereço final HTTP ou HTTPS sem redirecionamentos, credenciais, parâmetros de consulta ou fragmentos. O Runóza anexa o caminho da operação, como `/chat/completions` para chat ou `/audio/transcriptions` para ditado.
3. Verifique o URL e cole a **chave API** do seu provedor. Escolha o preset e o tipo primeiro, pois alternar entre eles limpa o campo da chave. Para um servidor compatível que aceita solicitações sem chave, selecione explicitamente **Este servidor não requer autenticação**.
4. Deixe **Habilitado** marcado e selecione **Salvar provedor**. Runóza salva a conexão e solicita o catálogo onde suportado. **Testar catálogo** repete a descoberta sem atualizar a lista. **Testar resposta** envia uma mensagem curta ao modelo selecionado. [Testar uma resposta pode gerar custos](guide:providers/#conectar-e-testar).

**Para chat**, escolha **Gerenciar modelos** e habilite um modelo. Se o provedor não tiver catálogo, [adicionar o modelo pelo ID](#curar-o-catálogo). Inicie um [chat](guide:chat/), escolha esse modelo e peça um resumo de um parágrafo de amostra curto.

**Para ditado**, vá diretamente para [configurações de reconhecimento de voz](guide:dictation/#configuração-da-organização). Uma conexão usada apenas para ditado precisa apenas da operação `/audio/transcriptions`.

**Para Docker Desktop.** Se a API estiver rodando no seu host e o Runóza estiver rodando em um container, tente `http://host.docker.internal:11434/v1` com seu próprio port. Verifique se a API aceita conexões do container. Dentro de um container, `localhost` se refere a esse container.

**Para substituir uma chave**, escolha **Editar**, digite a nova chave e salve. Deixá-la em branco na mesma URL mantém a chave criptografada. Alterar a URL exige inserir a chave novamente. Salvar com a opção sem autenticação limpa a chave antiga. A caixa começa desmarcada cada vez que você abre o formulário. Deixar a chave em branco mantém o atual na mesma endereço. Para suspender todos os modelos na conexão, limpe **Habilitado** e salve. As configurações do modelo são mantidas. Administradores ainda podem testar o catálogo e as respostas do modelo em conexões desativadas. O contador no seu cartão mostra quantos modelos estão habilitados, incluindo modelos apenas de imagem.

Runóza identifica solicitações de modelo e catálogo usando `User-Agent` com o valor `Runoza (+https://runoza.app)`. Solicitações diretas ao OpenRouter também incluem `HTTP-Referer` definido como `https://runoza.app` e `X-OpenRouter-Title` definido como `Runoza`. O OpenRouter pode agregar o uso em instalações em uma [página de aplicativo público](https://openrouter.ai/docs/app-attribution). Esses cabeçalhos não contêm URL de instalação, nome de usuário ou ID de conversa. Um proxy controla quais cabeçalhos chegam ao provedor upstream.

## Curar o catálogo

Abra **Configurações → Modelos**. Abrir esta seção atualiza catálogos ausentes e aqueles com mais de 24 horas. Selecione **Atualizar** ao lado de um provedor para atualizar imediatamente. Se a descoberta falhar, o catálogo anterior permanece disponível. Uma atualização preserva IDs anteriores, estados habilitados e configurações manuais. Novos modelos começam desabilitados.

![Um GPU interno e OpenRouter no catálogo de modelos](/models-pt-br.webp)

- **Pesquisa** corresponde a nomes, IDs, grupos, conexões e capacidades exibidas. Tente pesquisar por **Raciocínio** ou **Edição de imagens**. Alterar a pesquisa limpa qualquer seleção. Contagens de grupo mostram modelos habilitados entre todas as correspondências.
- **O interruptor à direita** altera imediatamente a disponibilidade para um modelo. As caixas de seleção à esquerda selecionam linhas para **Habilitar** e **Desabilitar**. **Selecionar correspondente** inclui todas as correspondências, mesmo fora da área visível.
- **Ativar grupo** e **Desativar grupo** afetam imediatamente todos os correspondentes nesse grupo, independentemente das caixas de seleção. Com uma pesquisa vazia, afetam todo o grupo. Uma única ação suporta até 2.000 modelos. Refine sua pesquisa para catálogos maiores.
- **Adicionar por ID** funciona para APIs sem descoberta de modelos. Escolha uma conexão, copie o identificador exato da API (até 200 caracteres) e selecione **Adicionar**. Ative a nova entrada. Se o ID já existir nesta conexão, clique no seu nome para editá-lo. Adicioná-lo novamente redefinirá as configurações manuais.

## Verificar os detalhes do modelo

Clique no nome do modelo. Quando disponível, o diálogo lista os tipos de entrada e saída suportados, suporte a ferramentas e preços de referência por milhão de tokens, incluindo taxas de cache. Verifique os preços reais e o acesso contra o plano do seu provedor.

| Campo | O que digitar |
| --- | --- |
| Grupo | Um nome compartilhável de até 100 caracteres para organizar entradas do catálogo. Limpe-o para agrupar automaticamente por dados do provedor ou ID do modelo. |
| Tokens de contexto do modelo | A janela total de entrada e saída, de 1.024 a 2.147.483.647 tokens. Digite a janela real para um alias local. Deixe em branco para o valor do catálogo. Para APIs compatíveis, o Runóza também verifica os dados de referência. Se desconhecido, o Runóza assume 131.072 tokens. |
| Máximo de tokens de saída | Um número inteiro positivo. Deixe espaço para a pergunta, histórico, ferramentas e uma margem de segurança. O raciocínio pode contar para a saída. Limpe o campo para restaurar o limite do catálogo. |

Se o limite de saída for desconhecido, o provedor determina o comprimento da resposta. Runóza reserva até 8192 tokens, no máximo um quarto da janela, ao calcular o contexto disponível. Runóza também reserva 1% da janela, arredondado para cima para pelo menos 128 tokens. Um limite de saída que preenche a janela restante não deixa espaço para entrada. Se o provedor omitir o limite de saída, Runóza pode usar um valor de referência quando provedor e ID coincidirem. Os preços de referência são estimativas.

Abra **Imagens** para configurar [geração, edição e máscaras](guide:images/). Modelos apenas de imagem podem não aparecer na lista de chat. Salve as alterações no diálogo do modelo.

## Configure raciocínio

Inicie com **Automático**. Runóza verifica os níveis no catálogo. Para OpenRouter, ele pode preencher níveis faltantes com dados de referência do provedor correspondente. Se os níveis ainda forem desconhecidos, Runóza verifica o perfil embutido para o ID exato. Níveis desconhecidos permanecem ocultos no chat. **Não suportado** esconde o controle. O modelo ainda pode raciocinar internamente.

Para um alias local com uma API conhecida, escolha **Configuração manual** e selecione um formato de solicitação.

| Formato | O que a API recebe |
| --- | --- |
| `openrouter` | `reasoning.effort` para um nível selecionado ou `reasoning.enabled=false` para Desligado. |
| `reasoning_effort` | O nome do nível no campo de mesmo nome, incluindo `none` para Off. Use para servidores compatíveis que aceitam este parâmetro. |
| `thinking_budget` | `thinking.type=enabled` e um valor `thinking.budget_tokens` para cada nível. Off envia `thinking.type=disabled`. Digite um número inteiro de pelo menos 1024 e estritamente abaixo do limite de saída. Por exemplo, reserve 2048 tokens com um limite de saída de 8192. |
| `enable_thinking` | Um interruptor `chat_template_kwargs.enable_thinking`. Todos os níveis, exceto Off, têm o mesmo efeito. |

Verifique pelo menos um nível suportado de **Desligado**, `minimal`, `low`, `medium`, `high`, `xhigh` e `max`. Escolha um **Nível padrão**. **Padrão do provedor** deixa a escolha para o servidor. **Desligado** solicita explicitamente a desativação do raciocínio quando suportado. Salve e tente uma resposta. Alternar modelos no chat reinicia o nível selecionado. Para remover o perfil manual, selecione Automatic novamente e salve.

## Investiguar um modelo ausente

- **Catálogo vazio.** Verifique a URL base, a conectividade do servidor Runóza e a chave. Se o provedor não tiver `/models`, adicione o ID manualmente.
- **Listado apenas no catálogo.** Verifique os interruptores de conexão e de modelo. Verifique **Imagens → Mostrar como modelo de chat** no diálogo do modelo. Limpe os filtros de pesquisa e de provedor no chat.
- **Descoberta funciona, mas as respostas falham.** Verifique o acesso à chave e o saldo restante. Restabeleça o raciocínio automático e compare as configurações de contexto e saída com os limites reais do servidor.

Antes de usar informações sensíveis, revise os provedores para [análise de títulos e imagens](guide:assistant/), [ditado](guide:dictation/), [aprovação automática](guide:review/) e [verificações de navegador](guide:browser/#captcha). Cada um pode usar um provedor diferente do modelo de chat.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
