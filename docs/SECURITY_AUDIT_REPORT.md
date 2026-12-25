# تقرير التدقيق الأمني واختبار الاختراق — مشروع سولا (Sola)

**تاريخ التدقيق:** 2026-12-21  
**نطاق التدقيق:** كامل المنظومة (`apps/api`, `apps/admin`, `apps/mobile`, `packages/shared`, `infra/`)  
**المرجعية:** `docs/ENGINEERING_STANDARDS.md` + **OWASP API Security Top 10 (2023)** + ضوابط الخصوصية الشرعية لتطبيق سولا.

---

## 1. ملخص تنفيذي لنتائج التدقيق واختبار الاختراق

تم إخضاع المنظومة لاختبارات آلية متكاملة تشمل **6 مجموعات E2E** (منها مجموعة اختبار الاختراق الشامل ورحلة المستخدم الكاملة `apps/api/test/phase7-security-uat.e2e-spec.ts`) ضد **PostgreSQL 16 + Redis 7 + MinIO S3 + Socket.IO** الحية، وتم إغلاق جميع الثغرات المرصودة قبل الاعتماد النهائي.

### الثغرات والتحسينات التي تم اكتشافها وإصلاحها أثناء تدقيق المرحلة 7
1. **ثغرة صلاحية كشف الصور (`MediaService.approvePhotoReveal` و `revokePhotoReveal`):**
   - **الوصف:** أثناء اختبار مصفوفة IDOR (`A1`)، تمكّن مستخدم دخيل (من نفس الجنس وبدون طلب كشف قائم) من استدعاء `POST /api/v1/photos/reveal-permissions/:viewerUserId/approve` مما أنشأ سجل موافقة غير مطلوب وبث حدث `photo:reveal.updated` عبر Socket.IO؛ كما كان `DELETE` يعيد `200 OK` صامتاً عند غياب الصلاحية.
   - **الإصلاح (`apps/api/src/media/media.service.ts`):** فرض التحقق من اختلاف الجنس (`403 OPPOSITE_GENDER_REQUIRED`)، واشتراط وجود طلب كشف فعلي سابق بين الطرفين قبل الموافقة (`404 REVEAL_REQUEST_NOT_FOUND`)، وإعادة `404 REVEAL_PERMISSION_NOT_FOUND` عند محاولة سحب صلاحية غير موجودة. تم التحقق من الإصلاح عبر اختبار مستخدم دخيل من نفس الجنس ومن الجنس الآخر.
2. **توحيد قراءة `CORS_ORIGIN` / `CORS_ORIGINS` ومنع `*` في الإنتاج (`apps/api/src/common/http/cors.util.ts`):**
   - **الوصف:** توحيد قراءة متغيرات CORS بين REST (`main.ts`) و WebSockets (`chat.gateway.ts`) مع تقسيم آمن على الفواصل وحظر صريح للقيمة `*` عند `NODE_ENV=production`.

---

## 2. مصفوفة الضوابط الأمنية والشرعية المختبرة برمجياً

| # | الضابط الأمني / معيار OWASP | آلية التنفيذ الفعلي في الكود | ملف/اختبار التحقق | الحالة |
| --- | --- | --- | --- | --- |
| 1 | **API1 — Broken Object Level Authorization (IDOR)** | فحص عضوية المستخدم في كل محادثة/خزنة/طلب، ومنع الوصول لصلاحيات الصور والملفات عبر المستخدمين (`403`/`404`) + فحص مزدوج في Socket.IO `chat:join` | `phase7-security-uat.e2e-spec.ts` (`A1`), `phase4.e2e-spec.ts` | **PASS** |
| 2 | **API2 — Broken Authentication** | OTP من 6 أرقام بـ Redis TTL 180s، حد 5 محاولات، تدوير Refresh Tokens بـ Family Reuse Detection، عزل كامل لـ `JWT_ACCESS_SECRET` عن `ADMIN_JWT_SECRET`، وتخزين التوكنات في `expo-secure-store` (موبايل) و `HttpOnly Cookies` (لوحة التحكم — صفر JWT في `localStorage`) | `phase1.e2e-spec.ts`, `apps/admin/src/app/api/auth/*`, `token-storage.ts` | **PASS** |
| 3 | **API3 — Mass Assignment / BOPLA** | تفعيل `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` عالمياً؛ رفض أي حقول محمية (`role`, `selfieVerified`, `idVerified`, `seriousnessScore`) بـ `400` | `phase7-security-uat.e2e-spec.ts` (`A2`) | **PASS** |
| 4 | **API4 — Rate Limiting & Resource Protection** | حدود OTP حسب الهاتف والـ IP، حدود يومية للطلبات والمقترحات في معاملات ذرية، وتقييد Edge Rate Limiting في Nginx لـ `/auth/otp/` و `/admin/auth/login` | `phase1.e2e-spec.ts`, `phase3.e2e-spec.ts`, `nginx.prod.template.conf` | **PASS** |
| 5 | **API5 — Broken Function Level Authorization (RBAC & عزل الجنس)** | عزل طوابير بلاغات وصور ووثائق الفتيات حصرياً للمشرفات النسائيات (`admin.gender === 'female'`)، حصر الإدارة المالية في `super_admin`/`finance_manager`، منع غير `super_admin` من إنشاء موظفين، ومنع تعطيل الحساب الذاتي أو آخر `super_admin`، مع `AdminAuditLog` غير قابل للتعديل | `phase2.e2e-spec.ts`, `phase5a.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`A4`, `Part B`) | **PASS** |
| 6 | **التمويه السيرفري وتجريد EXIF/GPS** | معالجة إلزامية عبر `sharp` لإزالة `EXIF/GPS/ICC` وتوليد نسخة مموّهة غير قابلة للعكس (`320px + blur(28)`) في `sola-public-blurred` وأصلية في `sola-private-media` بروابط موقّعة قصيرة الأجل (`180s`) قابلة للسحب الفوري؛ حظر `originalUrl` بالكامل قبل الموافقة، وحظر وصول Nginx المباشر إلى `/sola-kyc-encrypted/` و `/sola-private-media/` | `phase2.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`Part B Step 2, 6, 9`), `BlurredPortrait.tsx` | **PASS** |
| 7 | **خزنة سؤال البداية الذرية (Zero-Leak Starter Vault)** | قفل صفّي (`SELECT ... FOR UPDATE`) في PostgreSQL؛ إرجاع `partnerAnswer: null` إلزامياً قبل إجابة الطرفين وكشف متزامن ذري عند إكمال الإجابتين | `phase3.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`Part B Step 8`) | **PASS** |
| 8 | **حذف وثائق الهوية الآلي بعد 72 ساعة** | تشفير الاسم الكامل (`AES-256-GCM`)، حفظ صور الوثائق في `sola-kyc-encrypted` بروابط `60s` مع Audit Log، وجدولة الحذف الدائم `purgeScheduledAt = reviewedAt + 72h` عبر `KycPurgeService` | `phase2.e2e-spec.ts`, `kyc-purge.service.ts` | **PASS** |
| 9 | **تشفير بيانات ولي الأمر والموافقة الصريحة** | تشفير اسم ورقم ولي الأمر بـ `AES-256-GCM` في DB (`waliPhoneEncrypted`)، حجبها كلياً عن الشاب حتى تأكيد الجدية من الطرفين **وموافقة الفتاة الصريحة** عبر `POST /wali-contact/share` (دون بث الرقم المفكوك عبر WebSocket) | `phase4.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`Part B Step 4, 10`) | **PASS** |
| 10 | **فلترة النصوص العربية ومكافحة التحايل** | تطبيع كامل (`NFKC`، إزالة الأحرف الصفرية `\u200B`، التطويل `\u0640`، التشكيل الكامل، تحويل الأرقام العربية والهندية `٠-٩`، وتقليص الفراغات والرموز) لصد الألفاظ المسيئة وأرقام الجوال والتطبيقات الخارجية بـ `422` في السيرفر | `phase1.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`A3`) | **PASS** |
| 11 | **التحقق من المدخلات وترويسات الأمان (`Helmet` & Fuzzing)** | `ParseUUIDPipe` على جميع مسارات المعرّفات (`400` بدلاً من `500` ضد SQLi و UUID مشوّه)، تفعيل `Helmet` (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, إزالة `X-Powered-By`)، وإخفاء `stack` traces من استجابات الأخطاء | `phase7-security-uat.e2e-spec.ts` (`A2`) | **PASS** |
| 12 | **أمان الدفع والـ Webhooks وسياسات المتاجر** | توقيع `HMAC-SHA256` بـ `crypto.timingSafeEqual` و Idempotency ذرية (`SELECT ... FOR UPDATE`) للـ Webhooks، منع دفع الفتاة الموثّقة (`409 ALREADY_FREE_FOR_VERIFIED_FEMALE`)، وفصل كامل لـ Apple StoreKit 2 / Google Play Billing عن بوابات الويب المحلية | `phase5a.e2e-spec.ts`, `phase7-security-uat.e2e-spec.ts` (`A4`, `Part B Step 5`), `checkout.tsx` | **PASS** |
| 13 | **حماية لقطات الشاشة والسيلفي الحي بالموبايل** | تفعيل `useScreenProtection` (`expo-screen-capture`) على الشاشات الحساسة والمحادثات مع تسجيل محاولات iOS في السيرفر، وتعطيل رفع الملفات تماماً في وضع السيلفي الحي (`CameraCaptureModal`) مع تحدي حيوية أحادي الاستخدام من السيرفر | `useScreenProtection.ts`, `CameraCaptureModal.tsx`, `phase4.e2e-spec.ts` | **PASS** |
| 14 | **عزل البنية التحتية في الإنتاج** | صور Docker متعددة المراحل تعمل بـ Non-Root User (`node`)، عدم فتح منافذ PostgreSQL أو Redis للإنترنت، وملفات `.env` مستثناة من Git و `.dockerignore` | `apps/api/Dockerfile`, `apps/admin/Dockerfile`, `infra/docker-compose.prod.yml` | **PASS** |

---

## 3. توصيات ما قبل الإطلاق العام (Operational Hardening)
1. استبدال مزودات التطوير (`ConsoleSmsProvider`, `DevLivenessVerifierProvider`, `DevSandboxIapVerifierProvider`) بمزودات الإنتاج الفعلية وفق `docs/DEPLOYMENT_RUNBOOK.md`.
2. تفعيل `ENABLE_DEV_OTP_RESPONSE=false` و `ENABLE_SWAGGER=false` وتوليد مفاتيح عشوائية جديدة تماماً قبل الإطلاق.
3. تقييد الوصول إلى `admin.YOUR_DOMAIN` بشبكة VPN أو قائمة عناوين IP ثابتة للفريق الإداري عند التوسع، وتفعيل المصادقة الثنائية (TOTP) للمشرفين.
