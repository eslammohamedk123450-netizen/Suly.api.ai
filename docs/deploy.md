# النشر على Cloudflare Workers

البوابة مكتوبة Cloudflare Worker + D1 (قاعدة SQLite مُدارة). الخطة المجانية بتغطي البداية،
وبتتوسّع بعد كده من غير ما تغيّر كود.

> أرقام الخطط بتتغير. راجع صفحة أسعار Cloudflare قبل ما تعتمد على رقم معيّن.

## ١. تجهيز محلي

```bash
npm install
npx wrangler login        # بيفتح المتصفح ويسجّل دخول بحسابك
```

## ٢. قاعدة البيانات

```bash
npx wrangler d1 create suly-api
```

الأمر بيطبّع `database_id`. حطّه في `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "suly-api"
database_id = "الـ id اللي طلع"
```

بعدين طبّق السكيما على قاعدة Cloudflare (مش المحلية):

```bash
# كل الملفات بالترتيب (0001 ← 0005)
for f in migrations/*.sql; do npx wrangler d1 execute DB --remote --file=$f; done
```

## ٣. الأسرار

```bash
# سر الجلسات — ولّد نص طويل عشوائي
npx wrangler secret put SESSION_SECRET

# مفتاح المزوّد (واحد على الأقل حسب إعداد الموديلات في src/config.js)
npx wrangler secret put GEMINI_API_KEY
# أو
npx wrangler secret put OPENAI_API_KEY

# اختياري: حماية زيادة لصفحة الإعداد الأولى
npx wrangler secret put SETUP_TOKEN
```

## ٤. النشر

```bash
npx wrangler deploy
```

بيطلعلك رابط زي `https://suly-api.<اسم-حسابك>.workers.dev`.

## ٥. أول تشغيل

1. افتح `/setup` واعمل حساب الإدارة (الصفحة بتقفل بعد أول حساب).
2. من `/admin` اعمل كود دعوة.
3. سجّل مستخدم بكود الدعوة، ولّد مفتاح، وأضِف له رصيد من `/admin`.
4. جرّب من الطرفية:

```bash
curl https://<الرابط>/v1/chat/completions \
  -H "Authorization: Bearer sk-suly-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"suly-onyx","messages":[{"role":"user","content":"مرحبا"}]}'
```

## ٦. الدومين (اختياري)

من لوحة Cloudflare: Workers → الإعدادات → Domains & Routes → Add custom domain.
لو الدومين مُدار على Cloudflare (زي `suly.cloud`)، تقدر تحط `api.suly.cloud` في دقيقة.
لازم تغيّر `name` في `wrangler.toml` لو عايز اسم Worker مختلف.

## ٧. التحديث بعد أي تعديل

```bash
npx wrangler deploy
```

لو غيّرت السكيما: أمر `d1 execute --remote` بملف migration جديد.

> **قبل نشر فرع `feat/billing-referrals`:** طبّق `migrations/0005_billing_referrals.sql` على قاعدة الإنتاج
> قبل الـ deploy. الصفحتين `/billing` و`/referrals` ولوحة الأدمن بتقرا جدول `topup_requests`،
> ولو الجدول مش موجود الصفحات دي هترجع خطأ (باقي الموقع هيفضل شغال).

## ملاحظات تشغيلية

- **النسخ الاحتياطي:** `npx wrangler d1 export suly-api --remote --output backup.sql` (شغّله قبل أي ترحيل كبير).
- **متابعة الأخطاء:** `npx wrangler tail` بيعرض الطلبات والأخطاء لحظيًا.
- **تغيير الأسعار:** من `src/config.js` ثم `npx wrangler deploy` — الأسعار مش مخزّنة في قاعدة البيانات.
- **الرصيد:** بيتغيّر من لوحة الأدمن فقط. مفيش دفع داخل الموقع في المرحلة دي.
