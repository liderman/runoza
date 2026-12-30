---
title: "LLM プロバイダーと API エンドポイント"
sidebar:
  label: "API プロバイダー"
description: "クラウドチャットモデルを Runóza に接続します。適切なキー、ベース URL、モデル ID を特定し、応答をテストします。"
---

システム管理者は、クラウドチャット API を直接接続できます。表内のプロバイダー名は、公式のセットアップ手順にリンクしています。接続前に、サーバーリージョンでのサービス可用性、料金、データ処理を確認してください。

## 接続してテスト

1. **設定 → モデルプロバイダー → プロバイダー追加**を開きます。**プロバイダープリセット**を名前または URL で検索します。自前のゲートウェイの場合は、**カスタムサーバー / LiteLLM**を選択し、[そのベース URL](guide:models/#接続を追加) を入力します。
2. 追加フィールドが表示された場合は、プロバイダーコンソールからその値を入力してください。Runóza は URL 内の大括弧内のテキストを置換します。ドメインを確認し、`Bearer` 接頭辞なしでキーを貼り付け、**プロバイダーを保存**を選択します。プレセットを変更するとキーフィールドがクリアされます。
3. 保存後、接続チェックが開始されます。後で戻りたい場合は、プロバイダーの横にある**テスト**をクリックしてください。**カタログテスト**では、発見可能なリストを確認します。公開カタログは生成アクセスがなくても応答する場合があります。モデルを選択するか、その ID を入力し、**レスポンステスト**をクリックしてください。Runóza は履歴やツールなしに、256 トークンの制限で一度に `Reply with OK.` を送信します。プロバイダーはこのリクエストに対して課金する場合があります。成功したチェックはテキストの受信を確認します。
4. **モデルの管理**を選択し、モデルを有効化します。存在しない場合は、**ID による追加**を選択し、接続を選択、同じ ID を入力、追加し、エントリを有効化します。テストはモデルを追加しません。[他の機能](guide:capabilities/) を別々に確認してください。

## ID によるモデル

Runóza はこれらのプレセットの自動検出をスキップします。ID を手動で追加してください。

<div class="provider-directory">

| プレセットとベース URL | セットアップ |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | `us-east-1` などのリージョン、Bedrock API キー、Bedrock Runtime で Chat Completions をサポートするモデルを入力してください。ここでは IAM キーペアはサポートされていません。 |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | プロジェクト ID、Google Cloud OAuth アクセストークン、および `google/…` モデル ID を入力してください。プリセットでは `global` が使用されます。有効期限切れになる前にトークンを更新するか、トークンリフレッシュ機能付きゲートウェイを使用してください。 |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | リソース名とそのキーを入力してください。モデル ID には Azure デプロイメント名を使用してください。 |

</div>

## チャットプロバイダー

<div class="provider-directory">

| プレセットとベース URL | セットアップ |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | モデルへのアクセス権限を持つ Qianfan V2 アプリケーションの API キーを作成してください。 |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | 32桁の十六進数アカウントIDと Workers AI トークンを入力してください。`@cf/` が存在する場合、そのモデル ID を完全に保持してください。 |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | Cohere キーとチャット対応のモデルを使用してください。ディスカバリーでは Cohere API が使用されます。 |
| [CoreWeave · W&B Inference](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | Serverless Inference アクセスを有する W&B キーを使用します。 |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | 出版元とケースを `publisher/model` に保持してください。 |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | 現在の API ID をコピーしてください。プリセットでは `/v1` が省略されます。 |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | リアルタイム推論アクセスを使用し、レートリミットを確認してください。 |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | 完全なモデルまたはデプロイメントパスを維持し、`accounts/…` も含む。 |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | テキスト生成には国際 API キーを使用してください。 |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | OpenAI 互換性はプレビュー中です。Discovery は`/v1/models` を使用します。 |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | Modular キーと Playground から共有されたエンドポイントのモデル ID を使用してください。 |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | General inference からチャットモデルを選択してください。 |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | プロジェクトキーと Chat Completions をサポートするモデルを使用してください。 |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | Parasail から有効なモデル ID を入力してください。 |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | Sail から Chat Completions モデル ID を選択してください。 |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | 国際版 TokenHub キーとそのモデル ID を使用してください。 |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | Together サーバーレスモデル ID を使用してください。 |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | Upstage コンソールキーと Solar チャット ID を使用してください。 |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | サーバーレスカタログから大文字小文字を区別する ID をコピーしてください。 |

</div>

## より多くのクラウド API

<div class="provider-directory">

| プレセットとベース URL | セットアップ |
| --- | --- |
| [アリババクラウド · Qwen (国際版)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Model Studio の国際キーと、同じリージョンのモデルを使用してください。 |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | Claude の OpenAI 互換レイヤーを使用しますが、独自の制限があります。Anthropic は本番環境ではネイティブの Messages を推奨しています。 |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | AI Studio キーを使用してください。ID には `models/` を省略してください。Discovery は Gemini API を使用します。 |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | GroqCloud キーとアクティブなチャットモデルを使用してください。 |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | NVIDIA でホストされたモデルの場合、サーバーリージョンでの利用可能性を確認してください。 |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | 別の接続タイプを使用します。作者プレフィックスは ID に残します。OpenRouter はリクエストをルーティングします。 |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | モデルが Chat Completions をサポートしているか確認してください。xAI はこの API を非推奨と标记しています。 |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | 標準の API キーを使用してください。Coding Plan は別のエンドポイントを使用します。 |

</div>

## トラブルシューティング

- **キーが拒否されました。** リージョン、権限、有効期限を確認してください。プロバイダーと API アクセスおよび請求を確認してください。
- **カタログが利用できません。** URL とキーが正しい場合、正確なモデル ID を試してください。プリセットはストリーミング Chat Completions を使用します。レスポンス専用モデルは互換性の高いゲートウェイが必要です。
- **256 トークンの範囲内でのテキストはありません。** 推論はチェックの出力予算を消費する可能性があります。[設定された出力制限](guide:models/#モデルの詳細を確認) を使用した通常の会話に試してください。

この選択は、2026 年 12 月 30 日に確認した [OpenRouter](https://openrouter.ai/providers) での日次トークン量に基づいたチャットモデルプロバイダー 20 社（追加 API 含む）を含んでいます。ボリュームは该平台のトラフィックを反映しています。モデルの可用性と利用規約は変更される可能性があります。
