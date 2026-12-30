---
title: "مقدمي LLM ونقاط نهاية API"
sidebar:
  label: "مقدمي API"
description: "قم بتوصيل نماذج المحادثة السحابية مع Runóza. ابحث عن المفتاح الصحيح، عنوان URL الأساسي، ورمز النموذج، ثم اختبر ردًا."
---

يمكن للمسؤول النظام توصيل واجهة برمجة التطبيقات (API) للمحادثة السحابية مباشرة. أسماء الموردين في الجداول ترابطها بتعليمات التثبيت الرسمية. تحقق من توفر الخدمة في منطقة خادمك، والتسعير، وإدارة البيانات قبل التوصيل.

## توصيل واختبار

1. افتح **الإعدادات → مزودو النماذج → إضافة مزود**. ابحث عن **قالب مزود** بالاسم أو الرابط. بالنسبة لبوابة خاصة بك اختر **خادم مخصص / LiteLLM** و [أدخل عنوانه الأساسي](guide:models/#إضافة-اتصال).
2. إذا ظهر حقل إضافي، أدخل قيمته من وحدة تحكم المزود. تقوم Runóza باستبدال النص بين الأقواس في الرابط. تحقق من النطاق، الصق المفتاح بدون ما قبل `Bearer` واختر **حفظ المزود**. تغيير الإعدادات المسبقة يمسح حقل المفتاح.
3. تفتح عمليات فحص الاتصال بعد الحفظ. للعودة لاحقًا، انقر على **اختبار** بجانب المزود. **اختبار الفهرس** يفحص القائمة المتاحة للاكتشاف. يمكن للفهرس العام الاستجابة حتى في حال عدم وجود وصول لتوليد النصوص. اختر نموذجًا أو أدخل معرفه وانقر على **اختبار الرد**. ترسل Runóza `Reply with OK.` مرة واحدة مع حد 256 رمزًا، دون سجل أو أدوات. قد يفرض مزودك رسومًا على هذا الطلب. يؤكد فحص ناجح استلام النص.
4. اختر **إدارة النماذج** وقم بتفعيل النموذج. إذا كان غير موجود، استخدم **إضافة عبر معرف**، اختر الاتصال، أدخل نفس المعرف، أضف وقم بتفعيل الإدخال. الاختبار لا يضيف نموذجًا. تحقق من [القدرة الأخرى](guide:capabilities/) بشكل منفصل.

## النماذج عبر معرف

يتخطى Runóza اكتشاف هذه القوالب. أضف المعرف يدويًا.

<div class="provider-directory">

| القالب وعنوان URL الأساسي | الإعداد |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | أدخل منطقة مثل `us-east-1`، مفتاح API لـ Bedrock، ونموذج يدعم Chat Completions على Bedrock Runtime. أزواج مفاتيح IAM غير مدعومة هنا. |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | أدخل معرف المشروع، ورمز الوصول OAuth من Google Cloud، و `google/…` معرف النموذج. يستخدم الإعداد المبدئي `global`. قم بتجديد الرمز قبل انتهاء الصلاحية، أو استخدم بوابة مع تحديث الرمز. |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | أدخل اسم المورد ومفتاحه. استخدم اسم نشر Azure كمعرف للنموذج. |

</div>

## مقدمي المحادثة

<div class="provider-directory">

| القالب وعنوان URL الأساسي | الإعداد |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | أنشئ مفتاح API لتطبيق Qianfan V2 مع وصول إلى النموذج. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | أدخل معرف الحساب الهكساديسي 32 رقمًا، ورمز Workers AI. احتفظ بمعرف النموذج الكامل، بما في ذلك `@cf/` عند وجوده. |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | استخدم مفتاح Cohere ونموذج يدعم الدردشة. يستخدم الاكتشاف واجهة برمجة تطبيقات Cohere. |
| [CoreWeave · W&B Inference](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | استخدم مفتاح W&B مع وصول Serverless Inference. |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | احفظ الناشر والحالة في `publisher/model`. |
| [ديب سيك](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | انسخ معرف الـ API الحالي. يتجاهل الإعداد المبدئي `/v1`. |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | استخدم الوصول إلى الاستدلال في الوقت الفعلي وفحص حدود السرعة. |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | احفظ النموذج الكامل أو مسار النشر، بما في ذلك `accounts/…`. |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | استخدم مفتاح API دولي لتوليد النص. |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | توافق OpenAI في مرحلة المعاينة. يستخدم الاكتشاف `/v1/models`. |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | استخدم مفتاحًا من نوع Modular، ورمز نموذج النهاية المشترك من Playground. |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | اختر نموذج محادثة من الاستدلال العام. |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | استخدم مفتاح مشروع ونموذج يدعم إكمال المحادثات. |
| [باراسيل](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | أدخل معرف نموذج نشط من Parasail. |
| [سيل ريسيرش](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | اختر معرف نموذج إكمال المحادثات من Sail. |
| [تشنغ تشينغ كلاود · توكين هاب الدولي](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | استخدم مفتاح TokenHub الدولي ومعرف نموده. |
| [توجيثر إيه آي](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | استخدم معرف نموذج بدون خادم من Together. |
| [أب ستيج · سولار](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | استخدم مفتاح وحدة تحكم Upstage ومعرف محادثة Solar. |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | انسخ معرف الحساس للحروف من سجل Serverless. |

</div>

## واجهات برمجة التطبيقات السحابية الأخرى

<div class="provider-directory">

| القالب وعنوان URL الأساسي | الإعداد |
| --- | --- |
| [ألبا كلاود · Qwen (الدولي)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | استخدم مفتاح Model Studio الدولي ونموذج من نفس المنطقة. |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | يستخدم طبقة توافق Claude مع OpenAI وحدودها الخاصة. يوصي Anthropic باستخدام Messages الأصلي للإنتاج. |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | استخدم مفتاح AI Studio. احذف `models/` من معرف ID. يستخدم اكتشاف واجهة Gemini API. |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | استخدم مفتاح GroqCloud ونموذج دردشة نشط. |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | للنماذج التي تستضيفها NVIDIA، تحقق من التوفر في منطقة الخادم. |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | نوع اتصال منفصل. احتفظ بـ اسم المؤلف في معرف الـ ID. يقوم OpenRouter بتوجيه الطلب. |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | تحقق من أن النموذج لا يزال يدعم Chat Completions. يحدد xAI هذه الـ API بأنها قديمة. |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | استخدم مفتاح API قياسي. يستخدم Coding Plan نقطة نهاية منفصلة. |

</div>

## تشخيص المشاكل

- **تم رفض المفتاح.** تحقق من المنطقة والصلاحيات والصلاحية. تأكد من الوصول إلى الـ API والفواتير مع المزود.
- **القائمة غير متاحة.** إذا كانت URL والمفتاح صحيحين، جرب معرف النموذج بالتحديد. تستخدم الإعدادات الافتراضية Chat Completions بتدفق. تحتاج نماذج الاستجابات فقط إلى بوابة متوافقة.
- **لا يوجد نص في 256 رمز.** يمكن أن تستهلك الاستدلال ميزانية مخرجات الفحص. جرب محادثة عادية مع حد مخرجات مُعدّ [في](guide:models/#فحص-تفاصيل-النموذج).

يحتوي هذا الاختيار على 20 مزود لنماذج المحادثة حسب حجم الرموز اليومي [على OpenRouter](https://openrouter.ai/providers) كما تم التحقق في 30 ديسمبر 2026، بالإضافة إلى واجهات برمجة التطبيقات الإضافية. يعكس الحجم حركة المرور على تلك المنصة. قد تتغير توافر النماذج وشروطها.
