---
title: "Ditado de mensagens"
description: "Entrada de voz na web e no desktop, configuração de reconhecimento de voz e solução de problemas de microfone."
---

A ditacao adiciona texto ao seu rascunho. Você pode ditar mesmo quando o modelo de chat aceita apenas texto. Um [administrador do sistema](#configuração-da-organização) seleciona o serviço de reconhecimento de voz.

## Ditar uma mensagem

1. Selecione **Ditar** ao lado de Enviar. Permita que seu navegador ou aplicativo de desktop use o microfone.
2. Comece a falar quando o timer e as barras de nível de áudio aparecerem. Para cancelar o gravação, selecione o X.
3. Selecione **Concluído**. O transcrição aparece no final do seu rascunho. Edite-o e envie a mensagem quando estiver pronto.

Alternar entre chats cancela a gravação. O microfone para automaticamente após 10 minutos. Selecione **Concluído** dentro de dois minutos de parar.

## Transcrever uma gravação com o agente

Coloque o gravação no workspace selecionado. Peça ao agente para “Transcrever `meetings/interview.mp3`”. A ferramenta `transcribe_audio` recebe um caminho relativo à raiz do workspace. Ela usa as configurações de ditado da organização e não requer acesso ao microfone.

O arquivo é enviado para o provedor de reconhecimento de voz configurado. O transcrição é retornado ao agente e pode entrar no contexto da conversa. Verifique o provedor antes de compartilhar áudio sensível. O arquivo deve ter no máximo 16 MiB. Os formatos suportados são MP3, WAV, FLAC, M4A, Ogg e WebM. Seu provedor deve aceitar o formato original.

## Configuração da organização

A ditado está desligado por padrão. Você precisa de acesso de administrador do sistema para configurá-lo.

1. Em **Configurações → Provedores de modelos**, [adicionar uma conexão](guide:models/#adicionar-uma-conexão) ou usar uma existente. Certifique-se de que ela está habilitada. Escolha **OpenAI-compatible / LiteLLM** para LiteLLM e outros servidores compatíveis. Escolha **OpenRouter** para uma conexão direta com o OpenRouter.
2. Abra **Configurações → Administração → Assistente → Ditado** e selecione o provedor.
3. Em **ID do modelo**, insira o ID ou o alias que o servidor aceita para transcrição. Alternar conexões reinicia este campo. Você pode substituir o valor sugerido. O modelo de transcrição não precisa estar habilitado no catálogo de chat.
4. Selecione **Salvar**. Dita uma frase curta no chat e verifique se aparece no rascunho.

**Exemplos de IDs.** Um administrador LiteLLM pode configurar um alias como `TinyASR`. Um exemplo no OpenRouter é `openai/whisper-large-v3-turbo`. Confirme que seu provedor oferece o ID que você escolheu.

## Para onde o gravação é enviada

Durante o gravação, o Runóza envia fragmentos de áudio para a memória do próprio servidor. Ao selecionar **Concluído**, o servidor encaminha o gravação completa para o provedor de transcrição selecionado. Enviar a mensagem compartilha o texto com o modelo de chat. Se o áudio deve permanecer na sua rede, verifique para onde qualquer proxy encaminha as solicitações.

## Resolução de problemas

| Sintoma | O que verificar |
| --- | --- |
| Ditado está desligado | Verifique se a conexão está habilitada e se as configurações do assistente contêm um ID de modelo salvo. |
| O microfone não está iniciando | Em um navegador, use HTTPS ou localhost. Verifique as permissões do site e o acesso ao microfone do sistema para o navegador ou aplicativo de desktop. |
| Gravação muito grande | Tente várias frases curtas. O servidor Runóza limita cada gravação a 16 MiB. |
| Gravação expirada | Diga novamente. A gravação expira dois minutos após a chegada do último fragmento. |
| Configurações alteradas | Se a conexão, URL ou ID do modelo mudar durante a gravação, o Runóza cancela a entrega ao provedor. Verifique as novas configurações e grave novamente. |
| Erro após Finalizado | Verifique o ID, as permissões da chave e o suporte a formatos de áudio. Carregar o catálogo não testa a transcrição. |

## Requisitos da API

O Runóza anexa `/audio/transcriptions` à URL base. O servidor deve aceitar um POST `multipart/form-data` com `file`, `model` e `response_format=json` e retornar JSON com uma string `text`. O cliente seleciona um formato de gravação suportado entre WebM, MP4 e Ogg. O Runóza encaminha o arquivo sem transcodificação.

Veja a [comparação de APIs](guide:capabilities/) e guias de transcrição para [LiteLLM](https://docs.litellm.ai/docs/audio_transcription), [OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text/) e [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/stt).
