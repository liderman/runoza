---
title: "モデルの機能と API の比較"
sidebar:
  label: "機能マトリックス"
description: "Runóza で LiteLLM、OpenAI 互換 API および OpenRouter を比較します。モデル要件を確認し、接続をテストしてください。"
---

タスクから始め、モデルの能力を確認してください。その後、Runóza が使用できる [API を比較](#接続マトリックス) します。一つのプロバイダーは、チャット、画像、音声認識のために異なるモデルを提供する場合があります。

## タスクごとにモデルを選択

| タスク | 必要なモデル機能 |
| --- | --- |
| [チャット](guide:chat/) と [会話タイトル](guide:assistant/#会話タイトル) | テキスト応答をストリーミング表示 |
| [ファイル操作](guide:workspace/)、[MCP](guide:extensions/)、[ウィンドウ制御](guide:browser/#コンピューターの使用) | ツール (`tools`) を呼び出します。アクションには [権限](guide:permissions/) も必要です。 |
| [推論制御](guide:models/#推論の設定) | 努力レベル、トークン予算、または推論スイッチを受け付けます。 |
| [写真とスクリーンショットの解析](guide:images/#2-ツールの割り当て) | 画像を受け取り、テキストを返します（ビジョン）。比較には、リクエストごとに複数の画像が必要です。 |
| [画像生成](guide:images/) | テキストの説明から画像を返す。 |
| [画像編集](guide:images/#3-入力を用意) | ソース画像と指示を受け取り、新しい画像を返す。 |
| [音声入力](guide:dictation/#組織設定) | 音声ファイルをテキストに変換する。チャットモデルはテキストのみである場合もある。 |
| [自動承認](guide:review/) | 審査用スキーマに従って判定を JSON で返す。 |
| [メモリ](guide:memory/) | 手動記録と全文検索には追加モデルは不要です。抽出、概要の選択、再ランキングには JSON 出力が必要です。ハイブリッド検索には埋め込み API と pgvector が必要です。 |

## 接続マトリックス

Runóza は 2 つの [接続タイプ](guide:models/#接続を追加) を持っています。LiteLLM、OpenAI および他の互換性のあるサーバーの場合は **OpenAI 互換 / LiteLLM** を選択してください。OpenRouter の直接アクセスの場合は **OpenRouter** を選択してください。Runóza とプロバイダーの間にプロキシが存在する場合は、そのプロキシが公開する API を使用してください。

セルには、ベース URL とリクエストパラメータに対する相対パスが表示されます。特定のモデル ID とキーの動作を確認してください。例えば、チャットへのアクセスだけでは、音声認識へのアクセスは得られません。

<div class="model-capabilities">

| 機能 | OpenAI 互換 API と LiteLLM | OpenRouter |
| --- | --- | --- |
| チャット、ツール、ビジョン | `/chat/completions` | `/chat/completions` |
| 自動検出された推論努力 | `reasoning_effort` | `reasoning.effort` |
| 音声入力 | <code>/音声/<wbr>転写</code> | <code>/音声/<wbr>転写</code> |
| 画像による生成 | `/images/generations` | `/images` |
| 画像による編集 | `/images/edits` | `/images` で参照付き |
| 画像による PNG マスク | `mask` エディタが受け入れる場合 | Runóza によって適用 |
| モデルカタログ | 通常は `/models`、[API](guide:providers/) によって異なります | `/models` |
| 画像モデルのメタデータ | `/model/info` の利用可能なカスタムサーバーで | `/images/models` |

</div>

- **Reasoning.** サーバーがサポートする [別のリクエスト形式](guide:models/#推論の設定) を手動で選択できます。チャットでレベルを変更できない場合は、モデル設定のレベルを確認してください。
- **画像。** 画像行は **OpenAI Images · LiteLLM** と **OpenRouter Images** をカバーします。チャットを通じて画像を返すモデルの場合は、**Chat Completions · modalities** を選択してください。Runóza はその後、どちらの接続タイプも `/chat/completions` にリクエストを送信します。[マスキング](guide:images/#4-必要に応じて編集領域を制限する) が有効の場合、Runóza は API がマスキングを受け付けない場合でも、選択範囲外のピクセルを復元します。
- **口頭入力。** [ファイルとレスポンス形式](guide:dictation/#api-要件) を確認してください。口頭入力には有効な接続と転写 ID が必要です。音声モデルはチャットカタログから除外される場合があります。

## サポートの確認

1. **設定 → モデル**を開き、モデル名をクリックします。利用可能な場合、入力タイプ、出力タイプ、およびツールサポートをサーバーのドキュメントと比較してください。
2. **設定 → 管理 → アシスタント**の下で、[必要な操作にモデル](guide:assistant/) を割り当て、会話でチャットモデルを選択します。
3. サンプルデータで操作を試みてください。例えば、エージェントにチャートのラベルを読み取るように指示するか、短いフレーズを口述させるように指示します。**テストカタログ**はリストを要求し、**テスト返信**はテキストチャットのみを確認します。

Responses API のみの場合、チャット用のチャット完了をサポートするサーバーが必要です。カタログが空の場合は、[接続トラブルシューティング](guide:models/#モデルが欠如している場合のトラブルシューティング) を参照してください。

API リファレンスには [LiteLLM](https://docs.litellm.ai/docs/supported_endpoints)、[OpenAI](https://developers.openai.com/api/docs/guides/images-vision/)、[OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) が含まれます。
