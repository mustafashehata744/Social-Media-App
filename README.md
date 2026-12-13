# تواصل

تطبيق اجتماعي بواجهة عربية (RTL) وواجهة إنجليزية (LTR)، مبني بـ React 19 + Vite + TypeScript + Tailwind، والباك إند بتاعه Supabase.

**الموقع:** https://mustafashehata744.github.io/Social-Media-App/

## إيه ده بالظبط

تواصل فيه وضعين، والشريط العلوي بيقولك إنت في أنهي واحد:

1. **حساب حقيقي على السيرفر.** بتعمل حساب بالاسم والبريد وكلمة المرور، وبتدخل على طول. المنشورات والأصدقاء والمحادثة والسوق والإيفنتات كلها في قاعدة بيانات Supabase، فبتفتح من أي جهاز وتلاقي كل حاجة زي ما سبتها.
2. **ديمو على المتصفح.** حساب جاهز (`ahmed@tawasol.com` / `123456`) وبياناته في `localStorage` على جهازك. فيه مزايا مش موجودة في الحساب الحقيقي لسه (التفاعلات، القصص، المحفوظات، المسودات، البحث، الإدارة، التصدير).

الحسابين منفصلين تمامًا: الدخول أو الخروج من الحساب الحقيقي مش بيلمس بيانات الديمو، والديمو مش بيوصل للسيرفر.

## اللي شغال فعلًا

على السيرفر (حساب حقيقي):

- إنشاء حساب ودخول بكلمة مرور، من غير تأكيد بريد.
- منشورات نصية، وكل منشور بيتحدد مين يشوفه: الأصدقاء أو صاحبه بس.
- بروفايل باسم ونبذة، وكود تواصل بيتشارك لطلب الصداقة.
- طلبات صداقة: إرسال بالكود، وقبول أو رفض من الطرف التاني.
- محادثة نصية مع أي صديق مقبول، بتحديث لحظي.
- إشعارات جوه التطبيق للرسائل والطلبات، وتعلّم كمقروء.
- سوق وإيفنتات للأصدقاء، وردود RSVP بتظهر لصاحبها بس.

في الديمو (المتصفح):

- تفاعلات بستة أنواع، تعليقات (منها الصوتية)، قصص، بول.
- متابعة وكتم، محفوظات، مسودات ومنشورات مجدولة، بحث وهاشتاجات.
- بلاغات ولوحة إدارة، توثيق، إنجازات وذكريات، تصدير البيانات وحذف الحساب.
- الوضع الداكن، PWA، ومساعد ذكاء اصطناعي على Cloudflare Worker.

## اللي لسه ناقص

- مفيش رفع صور أو فيديو في الحساب الحقيقي (الصور في الديمو بس، ومحفوظة كـ data URL في المتصفح).
- مفيش مكالمات ولا بث مباشر.
- مفيش دفع ولا إعلانات مدفوعة، والسوق للأصدقاء بس من غير checkout.
- مفيش تنبيهات إيميل أو push؛ الإشعارات جوه التطبيق بس.
- البحث والمسودات والذكريات والتصدير لسه في الديمو بس.
- البيانات مش مشفرة من طرف لطرف، والحسابات حسابات تجريبية على مشروع تجريبي (مفيش إيميلات بتتبعت أصلًا).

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

Tawasol is an Arabic-first social app: React 19 + Vite + TypeScript on the front, Supabase on the back. A real account gets server-side posts with audience privacy, profiles, friend requests, in-app notifications, a live text chat, a friends-only marketplace and events with private RSVPs. Privacy is enforced with Row Level Security, so it holds even if someone edits the browser. A separate browser demo (same login it always had) still runs every browser-only feature: reactions, stories, comments, drafts, search, moderation, achievements and data export. Not there yet: uploads in a real account, calls, payments, email or push alerts.
