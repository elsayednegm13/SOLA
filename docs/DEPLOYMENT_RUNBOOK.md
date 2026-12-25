# دليل التشغيل والنشر الإنتاجي — مشروع تطبيق سولا (Sola)

هذا الدليل المرجعي يغطي التشغيل المحلي الفوري على نظام **Windows**، وخطوات النشر الإنتاجي الكاملة فور شراء السيرفر (VPS) والدومين، واستبدال مزودات التطوير بمزودات الإنتاج، وقائمة الجاهزية للنشر على متاجر **Apple App Store** و **Google Play**.

---

## 1. التشغيل المحلي الفوري على Windows (Local Setup & UAT)

### المتطلبات المسبقة
- **Docker Desktop** قيد التشغيل.
- **Node.js 22+** و **npm 10+**.

### خطوات التشغيل السريع بأمر واحد
من جذر المستودع (`i:\WORK\sola-app`) في **PowerShell**:

```powershell
.\scripts\dev-local.ps1
```

يقوم السكربت تلقائياً بما يلي:
1. التحقق من تشغيل Docker Desktop ورفع حاويات `infra/docker-compose.yml` (`postgres` على `5434`، `redis` على `6379`، `minio` على `9000/9001` + تهيئة الـ 3 Buckets).
2. بناء حزمة العقود المشتركة `@sola/shared` وتوليد عميل Prisma.
3. تنفيذ ترحيلات قاعدة البيانات (`prisma migrate deploy`) والبذر الآمن (`prisma:seed` — Idempotent).
4. تشغيل الباك-إند (`apps/api` على `:8000`) ولوحة التحكم (`apps/admin` على `:3000`) والانتظار حتى يستجيبا بـ `200 OK`.

### تشغيل تطبيق الموبايل (Expo)
بعد نجاح `dev-local.ps1` افتح طرفية جديدة ونفّذ:

```powershell
npm run dev:mobile
```
- اضغط `w` لتشغيل نسخة الويب على `http://localhost:8081` (مسموح به تلقائياً في `CORS_ORIGIN`).
- أو اضغط `a` لمحاكي Android (مع تعيين `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000` في `apps/mobile/.env`).
- أو امسح رمز QR عبر **Expo Go / Development Build** على جهازك (مع استبدال `localhost` بـ IP جهازك المحلي على الشبكة مثل `http://192.168.1.x:8000` وإضافته في `CORS_ORIGIN`).

### العناوين المحلية وحسابات لوحة التحكم التجريبية
| الخدمة | الرابط المحلي | ملاحظات / بيانات الدخول المحلية |
| --- | --- | --- |
| الباك-إند (Health) | `http://localhost:8000/api/v1/health` | يفحص PostgreSQL + Redis + MinIO |
| توثيق Swagger | `http://localhost:8000/api/docs` | متاح للتطوير فقط ومغلق في الإنتاج |
| لوحة التحكم (RTL) | `http://localhost:3000/login` | كلمة المرور الافتراضية المحلية: `SolaAdminDev!2026` |
| واجهة MinIO S3 | `http://localhost:9001` | `sola_minio_admin` / `sola_minio_dev_pw_123` |

**الحسابات الإدارية المحلية الخمسة (لاختبار عزل الصلاحيات والجنس):**
- `superadmin@sola.local` — مدير النظام العام (`super_admin`, `male`)
- `mod.female@sola.local` — مشرفة قسم الفتيات (`female_moderator`, `female`)
- `mod.male@sola.local` — مشرف قسم الشباب (`male_moderator`, `male`)
- `kyc@sola.local` — مسؤولة توثيق الهويات (`kyc_officer`, `female`)
- `finance@sola.local` — مدير المالية والاشتراكات (`finance_manager`, `male`)

### كيفية تجربة رحلة شاب + فتاة محلياً
1. افتح متصفحين منفصلين (مثلاً نافذة عادية + نافذة تصفح خفي) على `http://localhost:8081`.
2. في النافذة الأولى سجّل حساب **فتاة** (في التطوير يظهر رمز OTP المكوّن من 6 أرقام في تلميح التطوير `devOtp` وفي سجل الـ API)، أكمل التسجيل، ارفع صورة شخصية، نفّذ السيلفي الحي (تُفتح لك الباقة الماسية مجاناً)، وفعّل وضع ولي الأمر من `/privacy`.
3. في النافذة الثانية سجّل حساب **شاب**، أرسل طلب إظهار صورة وطلب تواصل للفتاة.
4. من نافذة الفتاة، افتح تبويب **الطلبات** واقبل الطلب باختيار سؤال البداية، ثم أجب من النافذتين لفتح الخزنة والمحادثة الفورية عبر `Socket.IO`، وصولاً إلى تأكيد الجدية ومشاركة ولي الأمر الصريحة، وراقب قمع التحوّل وبلاغات الأمان في لوحة التحكم (`http://localhost:3000`).

### إيقاف البيئة المحلية نظيفاً
```powershell
.\scripts\stop-local.ps1              # إيقاف API و Admin فقط
.\scripts\stop-local.ps1 -StopDocker  # إيقاف API و Admin + حاويات Docker مع حفظ البيانات
```

---

## 2. خطوات النشر الإنتاجي عند توفير السيرفر (VPS) والدومين

تم تصميم المنظومة بحيث لا يتطلب الانتقال من المحلي للإنتاج **أي تعديل في الكود** — فقط ملف بيئة وإعدادات DNS/SSL.

### الخطوة 1: إعداد سجلات DNS
أنشئ سجلات `A` (أو `AAAA`) تشير إلى عنوان IP السيرفر الإنتاجي:
- `api.YOUR_DOMAIN` ← الباك-إند + Socket.IO
- `admin.YOUR_DOMAIN` ← لوحة التحكم المستقلة
- `media.YOUR_DOMAIN` ← الصور المموهة العامة (أو CNAME لـ Cloudflare R2 Public Bucket)

### الخطوة 2: تجهيز ملف البيئة الإنتاجية وتوليد المفاتيح السرية
على السيرفر الإنتاجي (Ubuntu 22.04/24.04 مع Docker Engine + Compose v2):

```bash
cp infra/.env.production.example infra/.env.production
chmod 600 infra/.env.production
```

ولّد مفتاحاً فريداً ومستقلاً لكل متغير سري باستخدام `openssl`:
```bash
# كرّر الأمر لكل مفتاح على حدة (لا تعيد استخدام أي مفتاح بين الجوال والإدارة):
openssl rand -hex 32
```
تأكّد من ضبط القيم الإلزامية التالية داخل `infra/.env.production`:
- `NODE_ENV=production`
- `ENABLE_DEV_OTP_RESPONSE=false` (إلزامي — يمنع تسريب OTP في الاستجابة)
- `ENABLE_SWAGGER=false`
- `CORS_ORIGIN=https://admin.YOUR_DOMAIN,https://app.YOUR_DOMAIN` (يُمنع وضع `*`)
- `ENCRYPTION_KEY` (64 محرفاً سداسياً بالضبط — AES-256-GCM)
- `JWT_ACCESS_SECRET` و `JWT_REFRESH_SECRET` معزولان تماماً عن `ADMIN_JWT_SECRET` و `ADMIN_REFRESH_SECRET`.
- `BILLING_WEBHOOK_SECRET` و `HASH_PEPPER` قويان وفريدان.

### الخطوة 3: توليد إعداد Nginx وإصدار شهادات SSL (Certbot / Cloudflare)
```bash
sed 's/YOUR_DOMAIN/solaapp.com/g' infra/nginx/nginx.prod.template.conf > infra/nginx/nginx.prod.conf
```
أصدر شهادات Let's Encrypt للنطاقات الثلاثة (`api.`, `admin.`, `media.`) عبر Certbot (أو فعّل Cloudflare Origin Certificates + Full Strict TLS)، وتأكد من وجودها في `/etc/letsencrypt/live/...`.

### الخطوة 4: بناء وتشغيل الحاويات وترحيل قاعدة البيانات
```bash
# بناء الصور الإنتاجية وتشغيل المكدس (PostgreSQL + Redis + API + Admin + Nginx)
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production up -d --build

# (اختياري) في حال استخدام MinIO ذاتي الاستضافة بدلاً من Cloudflare R2 / AWS S3:
# docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.production --profile self-hosted-storage up -d --build

# تطبيق ترحيلات قاعدة البيانات الإنتاجية
docker compose -f infra/docker-compose.prod.yml exec api npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
```

### الخطوة 5: تحصين حسابات الإدارة فور الإطلاق (إلزامي قبل فتح التسجيل)
1. أنشئ حساب `super_admin` إنتاجي جديد ببريد رسمي وكلمة مرور قوية (16+ محرفاً).
2. عطّل جميع حسابات الاختبار المحلية (`*.sola.local`) أو احذفها من جدول `admin_users` فوراً.
3. تأكد عبر جدار الحماية (`ufw`) من إغلاق جميع المنافذ عدا `22` (SSH بالمفاتيح فقط)، `80`، و `443` — علماً أن `docker-compose.prod.yml` لا يكشف منافذ PostgreSQL أو Redis للخارج إطلاقاً.
4. فعّل النسخ الاحتياطي اليومي المشفّر لقاعدة بيانات PostgreSQL (`pg_dump` يومياً إلى سلة تخزين خارجية).

---

## 3. قائمة استبدال مزودات التطوير بالمزودات الإنتاجية الحقيقية

تم عزل جميع المزودات الخارجية خلف واجهات (Provider Interfaces) قابلة للاستبدال النظيف داخل `apps/api`:

| المكوّن | التنفيذ المحلي الحالي | المطلوب للإنتاج |
| --- | --- | --- |
| **إرسال OTP (SMS / WhatsApp)** | `ConsoleSmsProvider` (في `auth/sms/`) | ربط **Twilio Verify** أو **Unifonic** أو **WhatsApp Business API** مع تعيين `ENABLE_DEV_OTP_RESPONSE=false` |
| **فحص حيوية السيلفي (Liveness)** | `DevLivenessVerifierProvider` (في `verification/liveness/`) | ربط مزود فحص حيوية حقيقي (**AWS Rekognition Face Liveness** أو **Sumsub** أو **Onfido**) |
| **التحقق من إيصالات المتاجر (IAP)** | `DevSandboxIapVerifierProvider` (في `billing/iap/`) | تفعيل التحقق الحي ضد **Apple App Store Server API v2** و **Google Play Developer API** |
| **بوابات الدفع الإلكتروني (الويب)** | جلسة Redirect قابلة للتهيئة + Webhook HMAC | ربط APIs الفعلية لكل دولة (**QPAY / MyFatoorah / Tap / Fawry**) وتوجيه Webhooks إلى `https://api.YOUR_DOMAIN/api/v1/billing/webhooks/:provider` |
| **التخزين السحابي (Object Storage)** | MinIO المحلي (`3 Buckets`) | **Cloudflare R2** أو **AWS S3** مع 3 Buckets منفصلة وتشفير KMS لـ `sola-kyc-encrypted` وحظر الوصول العام تماماً لـ `sola-private-media` و `sola-kyc-encrypted` |
| **التوسع الأفقي لـ Socket.IO** | خادم Socket.IO مفرد | إضافة `@socket.io/redis-adapter` على `REDIS_URL` عند تشغيل أكثر من نسخة من حاوية `api` |
| **إشعارات الدفع (Push)** | تخزين `pushToken` في `user_devices` | إرسال إشعارات **Expo Push / FCM / APNs** (بدون تضمين محتوى رسائل حساسة في نص الإشعار) |

---

## 4. قائمة التحقق قبل الرفع لمتاجر Apple App Store و Google Play

1. **الامتثال المالي وسياسات المتاجر:**
   - الشراء داخل تطبيق iOS يمر حصراً عبر **Apple StoreKit 2**، وعلى Android حصراً عبر **Google Play Billing** (تم عزل بوابات الويب عن التطبيق الأصلي بالكامل في `checkout.tsx` و `plans.tsx`).
   - إظهار رابط **استعادة المشتريات** وإرشاد إدارة الإلغاء عبر المتجر (`managedByStore: true`).
2. **متطلبات الخصوصية وحذف الحساب (Apple 5.1.1(v) & Google Play Data Safety):**
   - ميزة الحذف الدائم للحساب متوفرة داخل التطبيق (`/privacy` ← `DELETE /api/v1/account`) مع تنظيف البيانات وفترة تهدئة 7 أيام.
   - نشر صفحتي **سياسة الخصوصية** و **شروط الاستخدام** على الدومين الرسمي وربطهما في بطاقة المتجر.
   - توضيح نصوص أذونات `NSCameraUsageDescription` و `NSMicrophoneUsageDescription` و `NSPhotoLibraryUsageDescription` في `apps/mobile/app.json`.
3. **بناء نسخ المتجر عبر EAS:**
   - ضبط `EXPO_PUBLIC_API_URL=https://api.YOUR_DOMAIN` و `EXPO_PUBLIC_WS_URL=https://api.YOUR_DOMAIN` في ملفات بناء EAS (`eas.json`).
   - تشغيل `npx eas-cli@latest build --platform all --profile production` واختبارها على أجهزة iOS/Android حقيقية (TestFlight & Internal Testing) للتأكد من عمل `expo-screen-capture` و `expo-secure-store` و `expo-audio` و `expo-camera`.
4. **المراجعة الشرعية والمجتمعية (حسب دليل تطبيق سولا):**
   - مراجعة واعتماد نصوص الأسئلة اليومية وأسئلة البداية وآداب الحوار وتدفق ولي الأمر من قبل جهة استشارية شرعية/أسرية قبل الإطلاق العام.
   - تجهيز فريق مشرفات نسائيات مدرّب ومعتمد (`female_moderator` و `kyc_officer`) قبل قبول تسجيل الفتيات.
