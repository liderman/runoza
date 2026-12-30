---
title: "Conta, acesso à equipe e SSO"
sidebar:
  label: "Contas e login"
---

Abra **Configurações** usando o ícone de engrenagem na barra lateral. **Conta** controla seus dados e o login. **Administração** altera as configurações da organização. Se este último estiver ausente, entre em contato com um administrador.:

## Primeiro login e papéis:

Após [instalação](guide:install/), abra o endereço em `PUBLIC_ORIGIN`. Digite seu nome, nome da organização, o valor de `BOOTSTRAP_TOKEN` de `.env`, seu e-mail e uma nova senha de 12 a 128 caracteres. Selecione **Criar espaço de trabalho**. O primeiro usuário torna-se administrador do sistema e da organização. Use seu e-mail e senha para logins subsequentes.:

| Acesso necessário: | O que selecionar: |
| --- | --- |
| Use chat e trabalhe em projetos acessíveis: | **Membro** |
| Gerencie usuários, disponibilidade de recursos e visualize atividades: | **Administrador da organização** |
| Configure provedores, modelos, SSO, o assistente, revisor, navegador, pesquisa na web, rede MCP e habilidades compartilhadas, e nomeie outros administradores do sistema | Também ativar **Administrador do sistema** |

As privilégios de administrador não abrem sozinho chats privados de outras pessoas ou projetos restritos. O [proprietário do projeto](guide:projects/) concede acesso separadamente. Os privilégios do sistema aplicam-se independentemente do papel na organização. Um administrador do sistema também pode gerenciar usuários e recursos e visualizar atividades, mesmo com o papel Membro.

## Adicionar um colega

1. Abra **Administração → Usuários → Adicionar usuário**. Digite o nome da pessoa, um endereço de e-mail não utilizado e uma senha inicial de 12 a 128 caracteres.
2. Escolha um papel. Mantenha **Membro** a menos que eles precisem de acesso administrativo. Selecione **Adicionar usuário**.
3. Compartilhe o endereço do servidor e as credenciais de forma privada. Runóza não envia convites nem força uma mudança de senha na primeira entrada. Peça-lhes para alterar a senha em **Conta → Segurança**.
4. Verifique a entrada em um perfil de navegador separado. Adicione o usuário aos projetos relevantes. Se nenhum modelo aparecer, [verifique a disponibilidade do modelo](guide:models/).

### Alterar ou revogar o acesso

Selecione **Gerenciar acesso** ao lado do usuário. Para nomear um administrador do sistema, crie a conta primeiro, depois ative **Administrador do sistema** aqui. Você não pode editar seu próprio acesso. Apenas um administrador do sistema pode gerenciar outro administrador do sistema. Mantenha pelo menos um administrador do sistema ativo.:

- **Função** e **Administrador do sistema** entram em vigor quando salvos. Salvar encerra as sessões ativas do usuário.:
- **Desativado** bloqueia o login, mas mantém os dados. As emparelhamentos permanecem salvos. Limpe o interruptor e salve para restaurar o acesso, incluindo para computadores previamente emparelhados.:
- **Redefinir senha** substitui uma senha local. Digite-a duas vezes. Confirmar encerra as sessões e revoga dispositivos. Para usuários apenas com SSO, gerencie senhas com o provedor de identidade.:
- Para **excluir um usuário**, é necessário o e-mail exato mostrado. Isso remove permanentemente métodos de login e membros, revoga dispositivos e desativa agendamentos. Dados compartilhados e histórico de auditoria mantêm um autor anônimo. Antes de excluir o dono do projeto, peça a ele para conceder acesso aos colegas. A exclusão não transfere a propriedade. Editores não podem gerenciar membros ou excluir o projeto. Se outra pessoa precisar desses direitos, peça a ela para criar um projeto e copiar os arquivos necessários antes da exclusão.

Se o reset ou exclusão não estiver disponíveis, salve ou descarte quaisquer alterações de função ou status primeiro. A lista de usuários mostra até 500 registros.

## Verificar o log de atividades

Abra **Administração → Registro de atividades** para ver o tipo de evento e a hora dos últimos 100 eventos da organização. Após alterar um papel, por exemplo, procure por “Acesso do usuário atualizado”. Um evento “Escrever no espaço solicitado” significa que o pedido foi submetido. Verifique o espaço para o resultado. Eventos não reconhecidos aparecem com seus códigos técnicos.

## Escolha recursos disponíveis

Abra **Administração → Recursos disponíveis**, selecione os recursos que você precisa e escolha **Salvar alterações**. A seleção aplica-se a toda a organização. Instalações novas habilitam os sete. Verifique os valores salvos após uma atualização.

| Funcionalidade | Efeito |
| --- | --- |
| Conversa | Permite solicitações para modelos. Desabilitá-lo também impede que as tarefas iniciem chats. O histórico é mantido. |
| Código | Permite arquivos e comandos em um [workspace](guide:workspace/). Também é necessário para servidores MCP stdio locais e para o controle do agente do [browser](guide:browser/) e [Mac windows](guide:desktop/) fora do modo Plan. Os usuários podem abrir o navegador sozinhos em uma conversa de desktop editável com Code desligado. |
| Habilidades | Habilita a biblioteca de habilidades e instruções de habilidades. Desabilitar mantém as versões armazenadas. |
| Conexões MCP | Permite [external tools](guide:extensions/). Configure e habilite conexões separadamente. |
| Perguntas das ferramentas MCP | Com MCP habilitado, permite que as ferramentas façam perguntas através de formulários de chat. Acesso completo e [task runs](guide:schedules/) não têm formulários interativos. |
| Busca de documentos do projeto | Permite indexação de documentos e recuperação de passagens. Desligar a pesquisa mantém os arquivos. |
| Tarefas agendadas | Habilita tarefas e execuções agendadas. Para parar apenas um agendamento, pause-o individualmente. |

Se um recurso está ativado, mas indisponível, verifique os direitos do projeto, a seleção do modelo, a preparação do workspace e a conexão do dispositivo. Um interruptor habilita o recurso para toda a organização. Serviços e acesso ainda exigem configuração.

## Outras configurações do administrador do sistema

Abra [fornecedores de modelos e modelos](guide:models/) de **Configurações** para configurar o acesso à API e habilitar modelos. As outras seções estão sob **Administração**.

- Use [Assistente](guide:assistant/) para modelos específicos de tarefa, limites e capacidades do agente. Para criar e editar [imagens](guide:images/), também verifique o cartão do modelo.
- Use [Permissões do Agente](guide:review/) para configurar a revisão automática de ações.
- Use [Navegador e pesquisa na web](guide:browser/) para configurar navegação e fontes.
- [MCP](guide:extensions/) controla os endereços de conexão permitidos. [Skills and sets](guide:skills/) controla instruções compartilhadas e padrões para usuários."

## Configurar OpenID Connect

Mantenha uma sessão de administrador local aberta durante os testes. Apenas usuários SSO não podem fazer login enquanto o provedor estiver desligado.

1. Defina `PUBLIC_ORIGIN` com o endereço HTTPS externo sem caminho ou barra final. Registre um cliente confidencial para Código de Autorização, S256 PKCE e as `openid`, `email`, `profile` escopos. Para `https://chat.example.org`, o callback exato é `https://chat.example.org/api/v1/auth/oidc/callback`.
2. Em **Administração → Single sign-on**, copie o **URL do emissor** da configuração OpenID do provedor. Inclua o caminho do tenant se houver. Insira o **ID do cliente** e o **Segredo do cliente**. Forneça o segredo na primeira configuração e ao alterar o issuer ou o Client ID. Para um cliente inalterado, deixe-o vazio para manter o segredo armazenado ou insira um novo para substituí-lo.
3. Ative **Habilitado**. Deixe **Permitir novas contas via SSO** desativado para provisionar usuários antecipadamente e restringir o login SSO a contas vinculadas. Com o cadastro ativado, qualquer pessoa admitida pelo provedor com um e-mail verificado e não utilizado pode se juntar como Membro. Restrie o acesso ao cliente no provedor antes de ativar o cadastro. Grupos de provedor não concedem acesso administrativo.
4. Salve as alterações. Reinicie qualquer autenticação SSO em andamento. Faça uma cópia de segurança do `SECRETS_KEY` separadamente do banco de dados para recuperar configurações criptografadas.
5. Teste em outra janela. Faça login localmente e selecione **Conta → Perfil e dados → Vincular identidade SSO** dentro de 10 minutos. Confirme sua conta da organização. Faça logout e escolha **Continuar com SSO**. Verifique se você vê as mesmas conversas.

Endereços de e-mail correspondentes não mesclam contas automaticamente. Se solicitado para vincular SSO, repita o passo 5. Se o login falhar, compare o callback, o emissor e o segredo com as configurações do provedor. Para o registro, a afirmação `email` no token ID deve corresponder ao e-mail retornado no perfil do provedor, ignorando o caso. O token deve conter `email_verified` definido como o booleano `true`. Um link usa o emissor e o assunto. Alterar o emissor pode impedir que usuários previamente vinculados façam login.

## Gerencie sua conta

- **Perfil e dados** oferece o download de `runoza-export.ndjson` com seu perfil, chats e mensagens acessíveis, projetos e metadados de arquivos. Baixe o conteúdo dos arquivos separadamente. As exportações podem conter dados de projetos compartilhados.
- **Segurança** solicita a senha local atual e uma nova. Faça login novamente após alterá-la. Seus computadores emparelhados ainda podem se reconectar. Para contas apenas SSO, altere sua senha no provedor de identidade.
- Em **Sessões ativas**, você pode ver seus 100 logins ativos mais recentes. Selecione **Revogar** ao lado de um login para encará-lo imediatamente. Revogar **Esta sessão** desloga você. Para desconectar um computador inteiramente, revogue o acesso em [Dispositivos de desktop](guide:desktop/).
- Sob **Permissões do agente**, revise [workspaces confiáveis e regras salvas](guide:permissions/) para seus próprios execuções.
- Selecione um dos sete idiomas e um tema claro ou escuro no final da barra lateral. Após o login, seu perfil armazena o idioma e seu dispositivo armazena o tema.

[Referência técnica no GitHub](https://github.com/liderman/runoza/blob/main/docs/identity.md)
