---
title: Message dictation
description: Voice input on web and desktop, speech recognition setup and microphone troubleshooting.
---

Dictation adds text to your draft. You can dictate even when the chat model accepts only text. A [system administrator](#organization-setup) selects the speech recognition service.

## Dictate a message

1. Select **Dictate** beside Send. Allow your browser or desktop app to use the microphone.
2. Start speaking when the timer and audio level bars appear. To cancel the recording, select the cross.
3. Select **Done**. The transcript appears at the end of your draft. Edit it and send the message when ready.

Switching chats cancels recording. The microphone stops automatically after 10 minutes. Select **Done** within two minutes of stopping.

## Transcribe a recording with the agent

Put the recording in the selected workspace. Ask the agent to “Transcribe `meetings/interview.mp3`”. The `transcribe_audio` tool takes a path relative to the workspace root. It uses the organization’s dictation settings and requires no microphone access.

The file is sent to the configured speech recognition provider. The transcript is returned to the agent and can enter the conversation context. Check the provider before sharing sensitive audio. The file must be at most 16 MiB. Supported formats are MP3, WAV, FLAC, M4A, Ogg and WebM. Your provider must accept the original format.

## Organization setup

Dictation is off by default. You need system administrator access to set it up.

1. Under **Settings → Model providers**, [add a connection](guide:models/#add-a-connection) or use an existing one. Make sure it is enabled. Choose **OpenAI-compatible / LiteLLM** for LiteLLM and other compatible servers. Choose **OpenRouter** for a direct OpenRouter connection.
2. Open **Settings → Administration → Assistant → Dictation** and select the provider.
3. In **Model ID**, enter the ID or alias the server accepts for transcription. Switching connections resets this field. You can replace the suggested value. The transcription model does not need to be enabled in the chat catalog.
4. Select **Save**. Dictate a short phrase in chat and check that it appears in the draft.

**Example IDs.** A LiteLLM administrator might configure an alias such as `TinyASR`. One example on OpenRouter is `openai/whisper-large-v3-turbo`. Confirm that your provider offers the ID you choose.

## Where the recording goes

During recording, Runóza sends audio chunks to its own server memory. When you select **Done**, the server forwards the complete recording to the selected transcription provider. Sending the message shares the text with the chat model. If audio must stay on your network, check where any proxy forwards requests.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Dictation is off | Check that the connection is enabled and the assistant settings contain a saved model ID. |
| Microphone does not start | In a browser, use HTTPS or localhost. Check site permissions and system microphone access for the browser or desktop app. |
| Recording too large | Try several short phrases. The Runóza server limits each recording to 16 MiB. |
| Recording expired | Dictate again. The recording expires two minutes after the last chunk arrives. |
| Settings changed | If the connection, URL or model ID changes during recording, Runóza cancels delivery to the provider. Check the new settings and record again. |
| Error after Done | Verify the ID, key permissions and audio format support. Loading the catalog does not test transcription. |

## API requirements

Runóza appends `/audio/transcriptions` to the base URL. The server must accept a `multipart/form-data` POST with `file`, `model` and `response_format=json` and return JSON with a `text` string. The client selects a supported recording format from WebM, MP4 and Ogg. Runóza forwards the file without transcoding.

See the [API comparison](guide:capabilities/) and transcription guides for [LiteLLM](https://docs.litellm.ai/docs/audio_transcription), [OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text/) and [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/stt).
