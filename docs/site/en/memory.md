---
title: Personal and project memory
---

Save a preference once or pin a team decision. Switch chat models and keep the same records on your own server.

## Use memory across conversations

In **Account → Memory**, add a record, edit it or pin it to the short summary. Open a project’s **Memory** tab for decisions that members can see. Owners and editors review suggestions. Viewers can read approved records. The owner manages imports and settings.

In the **+** menu, choose **Use and remember**, **Use only** or **Without memory** for the next request. Try “Remember that I prefer examples in SQL” and ask about your preference in a new chat. The main agent decides when to search. Check **Memory** under a reply to inspect referenced records. With memory off, messages remain in the chat but are excluded from later memory searches. Start a new chat to leave earlier context behind.

Select **Forget** to delete a record and its versions. Earlier replies may still quote it. Export as JSON or Markdown. Preview JSON from Runóza or plain text and Markdown with one entry per paragraph. Check the destination before confirming. Imported text does not grant access to the original chats.

A Runóza ZIP holds a JSON manifest and Markdown files grouped by topic. The manifest restores version history with new IDs. Source conversations stay on the original installation. You can paste chosen text from Claude or ChatGPT. Review duplicates and conflicts, then confirm up to 500 records at once. Each record can contain up to 4,000 characters.

Upload a ZIP containing only Markdown or a JSON file with a `memories` array of strings or objects with a `text` field. Review the content first. Project members can see approved records.

## Set up processing

An administrator enables **Memory** under available features. In **Administration → Memory**, a system administrator can assign models, check them with synthetic data, choose internal connections and restrict processing to those connections. Include the main chat connection in the allowed list. Cloud models receive the content used for their task. Enable suggestions separately in the personal or project settings.

Manual records and full-text search need no extra model. Extraction, summary selection and reranking require JSON output. Hybrid search needs an embeddings endpoint and pgvector.

Compose uses PostgreSQL 18 with pgvector available. Back up the database before upgrading. In **Status**, enable pgvector, then assign an embedding model. External PostgreSQL needs the matching extension installed and permission to activate it. While rebuilding or if the extension is missing, full-text search remains available. Changing the embedding model starts a new index even at the same dimension.

Use **Processing** to control extraction concurrency, daily limits and heavy processing hours. Equal start and end times allow all hours on selected days. Zero daily limits mean unlimited. Foreground searches do not wait for the queue. OpenRouter Batch is off at zero. It sends eligible historical jobs to the US and retains data for up to 30 days. Check model support and pricing before enabling it.

For a project, both the author and the project owner must allow suggestions. In a private project, the owner can include pinned personal preferences. Adding a member turns this off. Moving a conversation deletes linked records. Check past replies for personal information before sharing.

**Status** shows daily operation totals in UTC. The ≈ symbol indicates an estimate of four characters per token. Batch counts measure transfers. Check the provider statement for charges.

Query embedding has a default timeout of 1800 ms. All reranking groups together have 2400 ms. Each limit can range from 100 to 30,000 ms. Timeouts preserve the previous results. Background calls default to 30 seconds each and allow 5 to 90 seconds. Time a sample request before selecting a slower local model.

For extraction, summaries and reranking, set output limits independently from 128 to 8192 tokens. The default is 1500. If the model cannot enforce JSON, select **Request JSON in the prompt only**. Compatible templates can disable thinking via `chat_template_kwargs.enable_thinking=false`. Test the model after changes. The server still validates the response.

For a rejected batch, check the key and settings before starting processing manually. For an uncertain result, check the provider status first. Runóza blocks automatic resubmission in that case.

[OpenRouter Batch API](https://openrouter.ai/docs/guides/features/batch-api)
