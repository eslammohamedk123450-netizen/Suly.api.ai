# Suly.Api.Ai

بوابة موديلات (Model Gateway) بواجهة عربية RTL، من **Suly Technology**.

المستخدم بيسجل بكود دعوة، بياخد مفتاح API واحد، ورصيده بيتحدد من لوحة الأدمن.
الطلبات بتتحول لمزوّد الموديل باسم موديل بتاعنا، والرصيد بيقل مع كل طلب وبيقف عند صفر.

## الحالة

المرحلة الأولى — قيد التنفيذ.

## الهيكل

```
src/index.js       نقطة الدخول (Cloudflare Worker) والتوجيه
src/routes/        مسارات الويب والـ API
src/lib/           قاعدة البيانات، الجلسات، التشفير، الحسابات
src/providers/     محوّلات مزوّدي الموديلات
src/ui/            صفحات الواجهة (HTML/CSS عربي RTL)
public/            ملفات ثابتة
migrations/        سكيما قاعدة البيانات (D1)
docs/              التوثيق وقرارات التصميم
test/              اختبارات محلية شاملة
wrangler.toml      إعداد Cloudflare Workers
```

## التشغيل محليًا

```bash
npm install
npm run db:local      # إنشاء قاعدة البيانات المحلية
npm run dev           # تشغيل على http://localhost:8787
npm test              # اختبار شامل ضد السيرفر المحلي
```
