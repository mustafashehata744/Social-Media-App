# تواصل — واجهة موقع تواصل اجتماعي

[![CI](https://github.com/mustafashehata744/Social-Media-App/actions/workflows/ci.yml/badge.svg)](https://github.com/mustafashehata744/Social-Media-App/actions/workflows/ci.yml)


تطبيق اجتماعي ثنائي اللغة (العربية RTL والإنجليزية LTR)، مبني بـ **React + Vite + TypeScript + Tailwind CSS + React Router**.

## حالة المشروع — بصراحة

دي واجهة كاملة لتطبيق اجتماعي، والديمو منفصل عن تجربة الشات اللي بتشتغل على Supabase. المزايا كلها شغالة فعلاً جوه المتصفح، لكن البيانات محفوظة في تخزين المتصفح (`localStorage`) على الجهاز، فحسابين في الديمو على جهازين مختلفين مش بيشوفوا بعض. الخصوصية (مين يشوف المنشور، حساب خاص، إخفاء البريد) مطبّقة في كود الواجهة، وفرضها على مستوى المستخدمين محتاج خادم.

| بيشتغل فعلاً في المتصفح | بيتوصل بالسيرفر | الخطوة الجاية |
| --- | --- | --- |
| المنشورات والتفاعلات والتعليقات (بما فيها الصوتية)، القصص، الأصدقاء والطلبات، المتابعة والكتم، المحفوظات والمسودات والمجدولة، السوق، الإيفنتات بـ RSVP، التحليلات، البلاغات ولوحة الإدارة، التوثيق، الإنجازات والذكريات، QR، الإعدادات والخصوصية، تصدير البيانات وحذف الحساب | الدخول وإنشاء الحساب عبر `POST /users/signin` و`POST /users/signup` (مع بديل محلي للحسابات التجريبية)، ومساعد الذكاء الاصطناعي عبر Cloudflare Worker | نقل باقي المزايا للسيرفر |

## الشات بين الأجهزة / Cross-device chat

الشات النصي متاح للحسابات اللي مسؤول المشروع بيضيفها للتجربة، من غير تسجيل عام. حسابات الديمو وبياناتها ما اتنقلتش للسيرفر.

Open **Cross-device chat** on the landing page of a configured build. Sign in with a separate pilot account provisioned by the project owner. Share a contact code with the person you want to message. Only thread participants can access its messages; this is not end-to-end encryption. Friends can send a request using a contact code. Only the recipient can accept or decline it. Members can edit their own name and bio and publish text posts to themselves or accepted friends. Accepted friends can share text marketplace listings and events; listing owners can mark items sold, and event RSVPs are visible only to the responding account. There are no checkout, paid listings, or uploads. The pilot also has private in-app notifications for messages, new friend requests and accepted requests. It has no push or email alerts. The pilot has no public signup, simulated receipts, calls or attachments. The original login and signup still use the course API or the local demo as before.

For maintainers: apply `server/supabase/schema.sql` to a fresh project. Keep self-signup disabled and add pilot users in Supabase Auth, with a matching `chat_profiles` row per account. Apply `server/supabase/friends.sql` after the base schema. Then apply `server/supabase/notifications.sql` `server/supabase/feed.sql`, and `server/supabase/community.sql`. Run `policy-test.sql`, `friends-test.sql` `notifications-test.sql` `feed-test.sql` and `community-test.sql` as the database owner to check access; fixtures roll back. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the deploy workflow or as local environment values. These two values are public browser configuration. Never use a secret or service-role key in the frontend.

## In English (short version)

Tawasol is a bilingual (Arabic RTL / English LTR) social feed built as a portfolio project with **React 19 + Vite + TypeScript (strict) + Tailwind + React Router**, deployed to GitHub Pages.

**What this is:** a browser demo and a separate Supabase text-chat pilot. Every feature works, but the data lives in browser storage on one device, so two demo accounts on two devices never see each other. Privacy settings are enforced by client code; enforcing them for real needs a backend.

**Server-backed:** sign-in and sign-up through `POST /users/signin` / `POST /users/signup` (with a local fallback for the demo accounts), the feed and post creation when the API answers, and the AI helper through a Cloudflare Worker, so no server key ships in the bundle.

**Browser-only, on sample data:** messages, notifications, friends, marketplace, events, analytics, moderation, verification, achievements and every privacy setting.

**Phase 1 features:** six reactions (like, love, haha, wow, sad, angry) with a picker and per-kind counts; stories with text or photo, a 24-hour expiry, a viewer with progress and views; a real theme switcher (light / dark / system, saved per user, applied before first paint); and a PWA: installable, an offline app shell, and device notifications while the app is open.

**What is a demo:** messages, stories, notifications, friends, polls and reactions/comments on API posts are stored in the browser only. This describes the browser demo only, not the separate chat pilot. Demo accounts and the demo reset code are inside the bundle on purpose, which is fine for a demo and would not be for a product.

**Known tradeoffs:** `HashRouter` keeps deep links working on GitHub Pages without a 404 redirect; images are stored as data URLs in `localStorage` (4.5 MB budget) rather than IndexedDB; the API is the course's shared training server, so it can change or go away.

**Run it:**

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 125 unit tests: services, API boundary, validation, reactions, moderation, marketplace, events, analytics
npm run test:e2e # 26 Playwright journeys against the built app (needs a build first)
npm run build    # typecheck + production build
```

Code review notes live in `src/lib` (validation and URL helpers) and `src/services/posts.api.ts` (one normalised shape per API object). Next steps would be moving images to IndexedDB and adding an offline queue for failed writes.

> **تنبيه مهم:** المشروع غير جاهز بعد كمنتج متكامل. رمز جلسة API يُخزَّن في `sessionStorage` (يُمسح بإغلاق التبويب)، وبيانات المستخدم المؤقتة في `localStorage`، وبعض الميزات ما زالت محلية. لا تستخدم بيانات حقيقية قبل إعداد المصادقة والتخزين الآمنين على الخادم. أثناء الجلسة المحلية يظهر شعار «وضع تجريبي» في الشريط العلوي.

## الديمو المباشر

**https://mustafashehata744.github.io/Social-Media-App/**

حساب تجريبي جاهز: `ahmed@tawasol.com` / `123456`

## لقطات من التطبيق

<p align="center">
  <img src="public/img/feed-desktop-light.jpg" alt="الصفحة الرئيسية على الكمبيوتر — الوضع الفاتح" width="49%" />
  <img src="public/img/feed-desktop-dark.jpg" alt="الصفحة الرئيسية على الكمبيوتر — الوضع الداكن" width="49%" />
</p>
<p align="center">
  <img src="public/img/feed-mobile-light.jpg" alt="الصفحة الرئيسية على الموبايل" width="32%" />
  <img src="public/img/messages-mobile-light.jpg" alt="المحادثات على الموبايل" width="32%" />
  <img src="public/img/profile-mobile-light.jpg" alt="الملف الشخصي على الموبايل" width="32%" />
</p>

## التشغيل

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # فحص TypeScript + بناء الإنتاج
npm run preview    # معاينة نسخة الإنتاج
npm run lint       # ESLint
npm test           # اختبارات الخدمات (Vitest)
```

## إعداد الـAPI

عنوان API الافتراضي هو `https://route-posts.routemisr.com`. لتغييره، عرّف `VITE_API_BASE_URL` في ملف `.env.local`:

```env
VITE_API_BASE_URL=https://your-api.example.com
```

المصادقة تستدعي `POST /users/signin` و`POST /users/signup`، ويُتوقع أن يعيد الخادم رمز دخول وبيانات المستخدم. المنشورات تستدعي `GET /posts/feed` و`POST /posts`.

## الحسابات التجريبية

| البريد | كلمة المرور |
| --- | --- |
| `ahmed@tawasol.com` | `123456` |
| `sara@tawasol.com` | `123456` |

هذه الحسابات جزء من البيانات المحلية التجريبية، ولا تعمل لتسجيل الدخول عبر API إلا إذا كانت موجودة على الخادم. في صفحة الدخول يوجد زر لكل حساب تجريبي يسجّل الدخول المحلي مباشرة، وتظهر معه علامة «وضع تجريبي» أعلى التطبيق.

## الصفحات

| المسار | الوصف | محمي؟ |
| --- | --- | --- |
| `/` | صفحة هبوط للزائر | لا |
| `/register` | إنشاء حساب مع تحقق من الحقول | لا |
| `/login` | تسجيل دخول مع رسائل أخطاء | لا |
| `/feed` | منشورات، تفاعلات Like/Love/Care، تعديل وإخفاء المنشورات، إدارة التعليقات، قصص الأصدقاء، ورفع الصور | نعم |
| `/profile/:id` | بروفايل المستخدم ومنشوراته بصورة شخصية وغلاف | نعم |
| `/profile/edit` | تعديل الاسم، النبذة، رفع الصورة الشخصية وصورة الغلاف | نعم |
| `/friends` | طلبات، قبول/رفض، اقتراحات، إزالة | نعم |
| `/messages` | محادثات فورية تجريبية | نعم |
| `/notifications` | إشعارات مع تحديد كمقروء | نعم |
| `/settings` | اللغة، المظهر، خلفية التطبيق، إشعارات، خصوصية، خروج، وإعادة البيانات | نعم |

## هيكل المجلدات

```
src/
├── components/
│   ├── ai/          مساعد الشات العائم
│   ├── layout/      الهيدر، الشريط الجانبي، تنقل الموبايل
│   ├── posts/       المنشور، التعليقات، التفاعلات، عارض الصور، كاتب المنشور
│   ├── stories/     إنشاء قصص الأصدقاء وعرضها
│   └── ui/          مكونات مشتركة (Avatar, Modal, ImagePicker, Spinner...)
├── context/         Auth / Language / Theme / Toast
├── data/seed.ts     البيانات التجريبية جاهزة الاستخدام
├── hooks/           useDataVersion, useClickOutside, useFocusTrap
├── lib/             storage + lang + image (ضغط الصور) + backgrounds + utilities
├── pages/           كل صفحة في ملف مستقل
├── routes/          ProtectedRoute / PublicRoute
├── services/        طبقة البيانات + طبقة AI
└── types/           الأنواع المشتركة
```

## طبقة البيانات — حالة الربط الحالية

طبقة API موجودة في `src/lib/api.ts`، والمكوّنات تتعامل مع الخدمات في `src/services/`.

```ts
// نقاط API المستخدمة حاليًا
POST /users/signin
POST /users/signup
GET  /posts/feed
POST /posts
```

بقية عمليات المنشورات (التعديل، الحذف، التفاعلات والتعليقات والمشاركة) وملفات `users.service.ts`, `messages.service.ts`, `stories.service.ts`, `notifications.service.ts`, `settings.service.ts` ما زالت محلية. يلزم ربطها بـAPI وتحديد عقود الطلبات والاستجابات قبل استخدامها كبيانات مشتركة بين المستخدمين.

حدود معروفة في الوضع الحالي:

- **الاستطلاعات** محلية فقط؛ تُخفى من كاتب المنشور أثناء جلسة API لأن عقد `POST /posts` لا يدعمها بعد.
- **الرسائل** محلية بالكامل، وعلامات التسليم والقراءة (✓✓) محاكاة بمؤقت وليست إشعارات حقيقية بين مستخدمين.
- **التفاعلات والتعليقات** على منشورات الـAPI تُحفظ محليًا على الجهاز ولا تصل للخادم.

المفاتيح المحلية تبدأ بـ `tawasol:*`. القيم المقروءة تُحفظ في الذاكرة داخل `lib/storage.ts` حتى لا يُعاد تحليل المخزن كله مع كل قراءة، ومع كل كتابة يزيد عدّاد إصدار ويُطلق حدث `tawasol:changed`، فتتحدث الواجهة عبر `useDataVersion` من غير أي طلب شبكة.

استجابات الـAPI تُقرأ كـ`unknown` وتُفحص مرة واحدة عند الحدود في `lib/validate.ts` و`src/services/posts.api.ts`، فلا يصل للواجهة شكل لم يتأكد منه الكود. وأخطاء الشبكة كلها من نوع `ApiError` (شبكة / مهلة / جلسة منتهية / خطأ خادم)، وللفيد حالة خطأ بزر «حاول تاني» بدل رسالة «لا توجد منشورات».

> كلمة المرور في الحسابات التجريبية موجودة للعرض فقط. لا تُخزّن كلمات مرور المستخدمين في الواجهة؛ إدارة الجلسات الآمنة مسؤولية الخادم.

## المرحلة الأولى من ميزات فيسبوك

- **التفاعلات:** ستة أنواع (أعجبني، أحببته، هاها، واو، أحزنني، أغضبني) مع منتقي تفاعلات وعدّاد لكل نوع. الأسماء والألوان كلها في `src/lib/reactions.ts`، والعدّاد بيرجع لـ`likes` للمنشورات القديمة.
- **القصص:** نص أو صورة، تختفي بعد ٢٤ ساعة، عارض فيه شريط تقدم وعدّاد مشاهدات وردود، وحلقة رمادية للقصة اللي اتشافت وجرادينت للي لسه.
- **الوضع الداكن:** فاتح / داكن / تلقائي (يتبع إعداد النظام)، محفوظ لكل مستخدم، وبيتطبق قبل أول رسم عن طريق سكربت صغير في `index.html` فمفيش وميض، وكمان جوه قائمة الحساب على الموبايل.
- **PWA:** `public/manifest.webmanifest` بأيقونات PNG (192/512/maskable)، و`public/sw.js` بيحفظ هيكل التطبيق للعمل بدون إنترنت (من غير تخزين ردود الـAPI)، وزرار تثبيت في الإعدادات لما المتصفح يدعمه، وتنبيهات جهاز حقيقية عن طريق الـservice worker.

> التنبيهات محلية: التطبيق لازم يكون شغال. مفيش سيرفر push، فمفيش تنبيهات والتطبيق مقفول — وده مكتوب صريح في الإعدادات.

## مساعد AI الحقيقي

النسخة المنشورة تستخدم Cloudflare Workers Free وWorkers AI مع نموذج Gemma 4 للترجمة وتحسين وكتابة المنشورات واقتراح المشاريع. الطلبات تُرسل إلى Cloudflare لمعالجتها. لا ترسل بيانات حساسة. يوجد حد مجاني يومي مشترك؛ عند نفاده تظهر رسالة خطأ، ولا يوجد بديل مدفوع تلقائي.

- إعداد الواجهة في `src/services/ai.ts` و`src/services/turnstile.ts`.
- إعداد الخادم في `server/cloudflare/wrangler.jsonc` و`worker.mjs`.
- تحقق Turnstile منفصل لكل طلب مع فحص الخادم للرمز واسم الموقع والإجراء.
- حد 5 طلبات لكل دقيقة لكل IP، وحدود لطول النص والطلب والإجابة، ونموذج ثابت.
- مفتاح Turnstile السري محفوظ في إعدادات Worker فقط، وليس في المستودع أو الواجهة.
- مفاتيح `VITE_*` المنشورة هي الرابط ومفتاح الموقع العام فقط.

لإعادة النشر بإذن صاحب الحساب:

```sh
npx wrangler deploy -c server/cloudflare/wrangler.jsonc
npx wrangler secret put TURNSTILE_SECRET -c server/cloudflare/wrangler.jsonc
```

يجب استخدام Widget إنتاجي مسموح له باسم موقع الواجهة. لا تستخدم مفاتيح الاختبار في الإنتاج. لا تفعل الخطة المدفوعة أو تضف بطاقة دون إذن. إذا تعطلت الخدمة تُعرض رسالة واضحة، ولا يُستبدل الرد الحقيقي برد مزيف. النسخ غير المعدّة تعرض علامة صريحة على الردود التجريبية.

## Tests

- `npm test` — unit and service tests (Vitest) plus the Cloudflare Worker security checks.
- `npm run test:e2e` — 26 Playwright journeys against the built app: sign in, post, react, comment, share link, search, friend request, bookmark, story, dark mode, account deletion, narrow-width popovers, WCAG checks with axe, marketplace, events, analytics and voice comments. Add `E2E_BASE_URL=...` (or `npm run test:e2e:live`) to point the suite at the deployed site.
- `.github/workflows/ci.yml` runs lint, typecheck, unit tests and the E2E suite on every push and pull request.
