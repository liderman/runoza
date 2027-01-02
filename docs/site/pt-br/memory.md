---
title: Memória pessoal e de projeto
---

Salve suas preferências ou fixe uma decisão da equipe. Troque de modelo e mantenha os registros no seu servidor.

## Retomar o trabalho em outra conversa

Em **Conta → Memória**, adicione um registro, edite ou fixe no resumo curto. Use a aba **Memória** do projeto para compartilhar decisões. O proprietário e os editores revisam sugestões. Leitores veem os registros aprovados. O proprietário controla importações e configurações.

Em **+**, escolha **Usar e lembrar**, **Apenas usar** ou **Sem memória** para a próxima solicitação. Escreva “Lembre que prefiro exemplos em SQL” e pergunte sobre suas preferências em outra conversa. O agente principal decide quando buscar. Abra **Memória** abaixo da resposta para conferir referências. Sem memória, as mensagens ficam na conversa e não entram nas próximas buscas do agente. Comece outra conversa para deixar o contexto anterior de lado.

**Esquecer** apaga o registro e suas versões. Respostas anteriores podem conter citações. Exporte em JSON ou Markdown. Confira a prévia do JSON do Runóza ou de texto e Markdown com um registro por parágrafo. Verifique o destino antes de confirmar. A importação não dá acesso às conversas originais.

O ZIP do Runóza contém um manifesto JSON e arquivos Markdown por assunto. O manifesto restaura as versões com novos identificadores. As conversas originais permanecem na instalação anterior. Cole o texto selecionado do Claude ou ChatGPT. Confira duplicatas e conflitos antes de confirmar até 500 registros de 4.000 caracteres cada.

Envie um ZIP contendo apenas Markdown ou um JSON com uma lista `memories` de strings ou objetos com um campo `text`. Revise o conteúdo antes. Os membros do projeto veem os registros aprovados.

## Configurar o processamento

Um administrador ativa **Memória** nos recursos disponíveis. Em **Administração → Memória**, o administrador do sistema atribui modelos, testa com dados sintéticos e pode restringir o uso às conexões internas selecionadas. Inclua a conexão da conversa principal. Modelos em nuvem recebem o conteúdo necessário para a tarefa. Ative as sugestões separadamente na conta ou no projeto.

Registros manuais e busca textual dispensam outro modelo. Extração, seleção para o resumo e reclassificação exigem JSON. A busca híbrida exige API de vetores e pgvector.

O Compose usa PostgreSQL 18 com pgvector instalado. Faça backup antes da atualização. Em **Estado**, ative pgvector e atribua um modelo de vetores. Um banco externo precisa da extensão compatível e de permissão para ativá-la. Durante a reconstrução ou sem extensão, a busca textual continua disponível. Trocar de modelo cria um novo índice mesmo com a mesma dimensão.

Em **Processamento**, defina extrações simultâneas, limites diários e horários de tarefas pesadas. Horas iguais permitem o dia selecionado inteiro. Zero remove o limite diário. A busca não espera na fila. Zero desativa o OpenRouter Batch. Quando ativo, processa tarefas do histórico nos EUA e mantém dados por até 30 dias. Confira a compatibilidade e os preços.

Em projetos, o autor das mensagens e o proprietário do projeto precisam permitir sugestões. Em um projeto privado, o proprietário pode incluir preferências pessoais fixadas. Adicionar um membro desativa essa opção. Mover a conversa apaga registros vinculados. Revise as respostas antes de compartilhar.

**Status** mostra totais diários por operação em UTC. O símbolo ≈ indica uma estimativa de quatro caracteres por token. Batch mede as transferências. Consulte a fatura do provedor para conferir o custo.

O limite padrão é de 1800 ms para o vetor da consulta e de 2400 ms para todos os grupos de reclassificação juntos. Cada limite aceita de 100 a 30.000 ms. Se o tempo acabar, os resultados anteriores serão mantidos. As chamadas em segundo plano usam 30 segundos por padrão e aceitam de 5 a 90 segundos. Meça uma consulta de teste antes de escolher um modelo local lento.

Defina limites independentes para extração, resumos e reclassificação de 128 a 8192 tokens de saída, com 1500 por padrão. Se o modelo não aceitar JSON obrigatório, escolha **Solicitar JSON apenas na instrução**. Modelos compatíveis permitem desativar o raciocínio com `chat_template_kwargs.enable_thinking=false`. Teste o modelo depois. O servidor continua validando a resposta.

Se um lote for rejeitado, confira a chave e os ajustes antes de iniciar o processamento manualmente. Se o resultado for incerto, consulte o provedor primeiro. Nesse caso, o Runóza bloqueia o reenvio automático.

[OpenRouter Batch API](https://openrouter.ai/docs/guides/features/batch-api)
