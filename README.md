# Vynk

تطبيق اجتماعي بواجهة عربية (RTL) وواجهة إنجليزية (LTR)، مبني بـ Next.js 16 (App Router) + TypeScript + Tailwind، وبيتصدّر كموقع ستاتيك على GitHub Pages.

- المسارات كلها صفحات حقيقية (`/feed`, `/profile/u1`, `/groups/g1` ...) لأن `output: 'export'` بيطلّع HTML لكل مسار، وأي لينك مش متصدّر بيتعامل معاه `404.html` ويعرض نفس الشاشة.
- البيانات لسه محلية في المتصفح بنفس مفاتيح `localStorage` القديمة، فأي حد فاتح الموقع قبل كده هيلاقي حسابه وبوستاته زي ما هي.
- أوامر الشغل: `npm run dev` للتطوير، `npm run build` يطلّع `out/`، `npm run lint`، `npm test` (vitest) للاختبارات.

## إيه ده بالظبط

Vynk تطبيق اجتماعي بواجهة عربية كاملة، وكل بياناته في متصفحك (`localStorage`). بتعمل حساب أو بتدخل بالحساب الجاهز، وبتلاقي المنشورات والقصص والأصدقاء والمحادثات والسوق والإيفنتات شغالة، وكل حاجة بتفضل زي ما سبتها لما ترجع من نفس الجهاز.

فيه في المستودع شغل على باك إند Supabase (`server/supabase` و`src/services/server.ts` و`src/pages/server`) لم يُربط بالواجهة: الحساب الحقيقي اتشال من التطبيق لأنه كان معقد وصعب في التسجيل. الكود موجود لو رجع له تاني، ومش بيظهر للمستخدم في أي مكان.

## اللي شغال فعلًا

- منشورات بصور، تفاعلات بستة أنواع، تعليقات (منها الصوتية)، قصص، بول.
- أصدقاء وطلبات، متابعة وكتم، بروفايل وصورة غلاف.
- محادثات وإشعارات جوه التطبيق، ومحفوظات ومسودات ومنشورات مجدولة.
- سوق وإيفنتات بردود RSVP، تحليلات، بلاغات ولوحة إدارة، توثيق.
- إنجازات وذكريات، QR للبروفايل، بحث وهاشتاجات.
- تصدير البيانات وحذف الحساب، وضع داكن، PWA، ومساعد ذكاء اصطناعي على Cloudflare Worker.

## اللي لسه ناقص

- مفيش سيرفر مشترك: حسابين على جهازين مختلفين مش بيشوفوا بعض، وده أهم حد في المشروع.
- مفيش مكالمات ولا بث مباشر.
- مفيش تنبيهات إيميل أو push؛ الإشعارات جوه التطبيق والتطبيق مفتوح بس.
- الصور بتتحفظ كـ data URL في المتصفح، فالمساحة محدودة (حوالي ٤.٥ ميجا).
- مفيش دفع ولا إعلانات مدفوعة.

## إزاي شغال

- الواجهة: `src/pages` لكل صفحة، و`src/components` للمكوّنات المشتركة.
- الحساب الحقيقي: `src/context/ServerAuthContext.tsx` بيدير جلسة Supabase، و`src/services/server.ts` فيه كل استعلامات البيانات.
- الديمو: `src/services/*.service.ts` بتشتغل على `localStorage` بمفاتيح `tawasol:*`.
- نفس المسارات بتشتغل في الوضعين: `src/components/server/ModeSwitch.tsx` بيختار صفحة الحساب الحقيقي أو صفحة الديمو حسب الجلسة.
- الخصوصية متطبقة في قاعدة البيانات بـ Row Level Security، مش في كود الواجهة. يعني حتى لو حد عدّل في المتصفح، الاستعلام بيرجع بس اللي من حقه.

قاعدة البيانات في `server/supabase`:

```
schema.sql          الحسابات البروفايلات، والمحادثات
friends.sql         طلبات الصداقة
notifications.sql   الإشعارات
feed.sql            المنشورات والبروفايل العام
community.sql       السوق والإيفنتات وردود RSVP
signup.sql          بروفايل تلقائي لكل حساب جديد
chat-friends.sql    فتح محادثة مع صديق مقبول + قائمة الأصدقاء بالمعرّف
*-test.sql          اختبارات الصلاحيات (بتترجع كلها rollback)
```

الاختبارات دي بتشتغل على قاعدة البيانات نفسها بدور `authenticated` وبتحاول تعمل حاجات ممنوعة، وبتتأكد إنها اترفضت. شغّلها كلها بعد أي تغيير في الـSQL.

## التشغيل

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run lint
npm test           # اختبارات الوحدات + فحص أمان Cloudflare Worker
npm run test:e2e   # رحلات Playwright على نسخة مبنية
npm run build
```

محتاج متغيرين بيئة في `.env.local` (أو في workflow النشر):

```env
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

دول إعدادات عامة بتوصل للمتصفح. ممنوع تحط service-role key أو أي سر في الواجهة.

## إعداد Supabase من الأول

1. اعمل مشروع جديد، وشغّل ملفات `server/supabase` بالترتيب المكتوب فوق.
2. من Authentication → Sign In / Providers: شغّل "Allow new users to sign up" واقفل "Confirm email" (عشان محدش يستنى إيميل مش موجود).
3. ضيف `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` في إعدادات النشر.

## اللي اتعلمته من المشروع

- إن الخصوصية في الواجهة لوحدها ملهاش معنى؛ أول ما البيانات تبقى مشتركة، لازم تتفرض في قاعدة البيانات.
- إن اختبارات الصلاحيات أهم من اختبارات الواجهة هنا: أي سياسة RLS بتتكتب، بتتكتب معاها محاولة تتعمل فيها حاجة ممنوعة.
- إن فصل الحالتين (حساب حقيقي / ديمو) في مسار واحد أسهل في الصيانة من نسختين من التطبيق، بس لازم يبقى واضح للمستخدم هو في أنهي وضع.

## في سطور (English)

Vynk is an Arabic-first social app: React 19 + Vite + TypeScript on the front, Supabase on the back. A real account gets server-side posts with audience privacy, profiles, friend requests, in-app notifications, a live text chat, a friends-only marketplace and events with private RSVPs. Privacy is enforced with Row Level Security, so it holds even if someone edits the browser. A separate browser demo (same login it always had) still runs every browser-only feature: reactions, stories, comments, drafts, search, moderation, achievements and data export. Not there yet: uploads in a real account, calls, payments, email or push alerts.
