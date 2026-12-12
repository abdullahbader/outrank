import { Controller, Get, Header } from '@nestjs/common';

/**
 * The privacy policy and terms of use, in Arabic and English, as plain web pages. The app links
 * here and so do the Google Play and App Store listings (both stores require a public link).
 * The contact address comes from SUPPORT_EMAIL.
 */
const UPDATED = '2026-12-11';

function page(title: string, ar: string, en: string): string {
  const email = process.env.SUPPORT_EMAIL;
  const contactAr = email ? `<a href="mailto:${email}">${email}</a>` : 'خيارات الدعم داخل التطبيق (الملف الشخصي)';
  const contactEn = email ? `<a href="mailto:${email}">${email}</a>` : 'the support options in the app (Profile)';
  return `<!doctype html>
<html lang="ar">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; background: #F5FAF6; color: #17301F; font: 16px/1.7 system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
  section { background: #fff; border: 1px solid #DCE8DF; border-radius: 16px; padding: 24px; margin-bottom: 24px; }
  h1 { font-size: 26px; margin: 0 0 4px; color: #237A50; }
  h2 { font-size: 18px; margin: 24px 0 6px; }
  p, li { margin: 6px 0; }
  .muted { color: #5B6F62; font-size: 14px; }
  a { color: #237A50; }
  nav { text-align: center; margin-bottom: 20px; font-size: 14px; }
</style>
</head>
<body>
<main>
<nav><a href="#ar">العربية</a> · <a href="#en">English</a></nav>
<section id="ar" dir="rtl" lang="ar">${ar.replaceAll('{contact}', contactAr)}<p class="muted">آخر تحديث: ${UPDATED}</p></section>
<section id="en" dir="ltr" lang="en">${en.replaceAll('{contact}', contactEn)}<p class="muted">Last updated: ${UPDATED}</p></section>
</main>
</body>
</html>`;
}

const PRIVACY_AR = `
<h1>سياسة الخصوصية — أوت رانك</h1>
<p>أوت رانك لعبة جماعية. نجمع أقل قدر ممكن من البيانات لتعمل اللعبة، ولا نبيع بياناتك ولا نعرض إعلانات ولا نتتبعك بين التطبيقات.</p>
<h2>ما الذي نجمعه</h2>
<ul>
<li><b>معرّف عشوائي للجوال:</b> يُنشأ عند أول تشغيل ليعرفك الخادم دون حساب أو بريد أو رقم هاتف.</li>
<li><b>الاسم والصورة الرمزية واللغة:</b> ما تختاره أنت في ملفك الشخصي، ويظهر للاعبين معك.</li>
<li><b>بيانات اللعب:</b> الألعاب التي تستضيفها أو تنضم إليها، والإجابات والنقاط، لعرض النتائج وإحصاءاتك.</li>
<li><b>رسائل الدردشة:</b> ما تكتبه في دردشة اللعبة، ويراه من في اللعبة نفسها فقط.</li>
<li><b>الصورة الشخصية (اختيارية):</b> إن اخترت صورة تُصغَّر على جوالك ثم تُرفع، ويراها اللاعبون معك.</li>
<li><b>الحساب (اختياري):</b> إن أنشأت حسابًا نحفظ بريدك الإلكتروني والجنس ورقم الجوال إن أضفته. نستخدم البريد فقط لإرسال رمز الدخول عبر خدمة Resend. الجنس ورقم الجوال لا يظهران لأي لاعب ولا نشاركهما مع أحد.</li>
</ul>
<h2>الميكروفون والكاميرا</h2>
<ul>
<li><b>الميكروفون:</b> يُستخدم فقط عندما تنضم إلى المحادثة الصوتية. ينتقل صوتك مباشرة إلى اللاعبين في اللعبة عبر خدمة LiveKit، ولا نسجله ولا نحفظه.</li>
<li><b>الكاميرا:</b> تُستخدم فقط لمسح رمز QR للانضمام إلى لعبة. تُعالج الصورة على جوالك ولا تُرفع.</li>
</ul>
<h2>أين تُحفظ البيانات ومن يعالجها</h2>
<p>تعمل اللعبة على خوادم Render، وتُحفظ البيانات في قاعدة بيانات على Render، وتمر المحادثة الصوتية عبر LiveKit، وتُرسَل رسائل رمز الدخول عبر Resend. قد تكون هذه الخوادم خارج بلدك. تنتقل البيانات مشفرة (HTTPS).</p>
<h2>مدة الحفظ والحذف</h2>
<p>نحتفظ بسجلات الألعاب لعرض النتائج والإحصاءات. يمكنك حذف بياناتك في أي وقت من التطبيق: <b>الملف الشخصي ← حذف بياناتي</b>. يحذف ذلك اسمك وصورتك وإحصاءاتك ورسائلك وحسابك (البريد والجنس ورقم الجوال)، ويستبدل اسمك بكلمة «لاعب» في الألعاب السابقة. حذف التطبيق من جوالك يزيل البيانات المحفوظة عليه.</p>
<h2>الأطفال</h2>
<p>اللعبة غير موجهة للأطفال دون 13 عامًا، ولا نجمع بيانات منهم عن قصد.</p>
<h2>التواصل</h2>
<p>لأي سؤال أو طلب بخصوص بياناتك: {contact}.</p>
<h2>التغييرات</h2>
<p>قد نحدّث هذه السياسة، وسنغيّر تاريخ آخر تحديث أدناه.</p>`;

const PRIVACY_EN = `
<h1>Privacy policy — Outrank</h1>
<p>Outrank is a party game. We collect as little as possible to make the game work. We do not sell your data, show ads, or track you across apps.</p>
<h2>What we collect</h2>
<ul>
<li><b>A random phone ID:</b> created the first time you open the app, so the server knows you without an account, email or phone number.</li>
<li><b>Name, picture and language:</b> what you choose in your profile. Other players in your games see your name and picture.</li>
<li><b>Game data:</b> the games you host or join, your answers and scores, to show results and your stats.</li>
<li><b>Chat messages:</b> what you write in a game's chat. Only people in that game can see them.</li>
<li><b>Profile photo (optional):</b> if you choose one, it is made small on your phone, then uploaded. Players in your games see it.</li>
<li><b>Account (optional):</b> if you create one, we keep your email, gender, and phone number if you add it. The email is used only to send your sign-in code, through the Resend email service. Gender and phone are never shown to other players or shared with anyone.</li>
</ul>
<h2>Microphone and camera</h2>
<ul>
<li><b>Microphone:</b> used only when you join a game's voice chat. Your voice goes live to the other players through LiveKit. We do not record or store it.</li>
<li><b>Camera:</b> used only to scan a game's QR code. The picture is read on your phone and never uploaded.</li>
</ul>
<h2>Where data is kept and who handles it</h2>
<p>The game runs on Render servers, data is kept in a Render database, voice chat goes through LiveKit, and sign-in emails are sent through Resend. These servers may be outside your country. Data travels encrypted (HTTPS).</p>
<h2>How long we keep it, and deleting it</h2>
<p>We keep game records to show results and stats. You can delete your data at any time in the app: <b>Profile → Delete my data</b>. This removes your name, picture, stats, chat messages and account (email, gender, phone), and replaces your name with "Player" in past games. Removing the app deletes what it saved on your phone.</p>
<h2>Children</h2>
<p>Outrank is not meant for children under 13, and we do not knowingly collect their data.</p>
<h2>Contact</h2>
<p>For any question or request about your data: {contact}.</p>
<h2>Changes</h2>
<p>We may update this policy and will change the date below when we do.</p>`;

const TERMS_AR = `
<h1>شروط الاستخدام — أوت رانك</h1>
<p>باستخدامك أوت رانك فإنك توافق على هذه الشروط.</p>
<h2>الاحترام</h2>
<ul>
<li>لا تكتب أو تقل في الدردشة أو المحادثة الصوتية ما هو مسيء أو عنصري أو مهدد أو غير لائق، ولا تستخدم اسمًا مسيئًا.</li>
<li>يمكن لأي لاعب الإبلاغ عن رسالة أو إخفاء رسائل لاعب آخر، ويمكن للمضيف حذف الرسائل وكتم اللاعبين. تُخفى الرسالة تلقائيًا إذا أبلغ عنها أكثر من لاعب.</li>
<li>قد نحذف المحتوى المسيء أو نمنع من يسيء الاستخدام.</li>
</ul>
<h2>المضيف</h2>
<p>المضيف يدير اللعبة ويحكم على الإجابات. النتائج للتسلية فقط ولا جوائز مالية.</p>
<h2>الأسئلة</h2>
<p>نجتهد في دقة الأسئلة والترتيب ومصادرها، لكنها قد تحتوي أخطاء أو تتغير مع الوقت. إن وجدت خطأ فأخبرنا.</p>
<h2>الخدمة</h2>
<p>نقدم اللعبة «كما هي» وقد تتوقف أو تتغير أحيانًا. لا نتحمل مسؤولية أي خسارة ناتجة عن استخدامها في حدود ما يسمح به القانون.</p>
<h2>التواصل</h2>
<p>{contact}</p>`;

const TERMS_EN = `
<h1>Terms of use — Outrank</h1>
<p>By using Outrank you agree to these terms.</p>
<h2>Be respectful</h2>
<ul>
<li>Do not write or say anything abusive, racist, threatening or inappropriate in chat or voice chat, and do not use an offensive name.</li>
<li>Any player can report a message or hide another player's messages, and the host can delete messages and mute players. A message is hidden automatically when more than one player reports it.</li>
<li>We may remove offensive content and block people who misuse the game.</li>
</ul>
<h2>The host</h2>
<p>The host runs the game and rules on answers. Scores are for fun only; there are no money prizes.</p>
<h2>Questions</h2>
<p>We work to keep the questions, rankings and sources accurate, but they may contain mistakes or change over time. Tell us if you find one.</p>
<h2>The service</h2>
<p>The game is provided "as is" and may sometimes stop or change. To the extent the law allows, we are not liable for any loss from using it.</p>
<h2>Contact</h2>
<p>{contact}</p>`;

const DELETE_AR = `
<h1>حذف حسابك وبياناتك — أوت رانك</h1>
<p>يمكنك حذف بياناتك في أي وقت، كلها أو جزءًا منها.</p>
<h2>من داخل التطبيق (أسرع طريقة)</h2>
<ol>
<li>افتح أوت رانك واضغط على <b>الملف الشخصي</b>.</li>
<li>اضغط <b>حذف بياناتي</b> ثم أكّد.</li>
</ol>
<p>يحذف ذلك فورًا: اسمك، صورتك، إحصاءاتك، رسائل الدردشة، وحسابك (البريد الإلكتروني والجنس ورقم الجوال). يبقى اسمك في الألعاب السابقة مستبدلًا بكلمة «لاعب» حتى تبقى نتائج اللاعبين الآخرين صحيحة.</p>
<h2>حذف جزء من بياناتك فقط</h2>
<ul>
<li><b>الصورة الشخصية:</b> الملف الشخصي ← إزالة الصورة.</li>
<li><b>رقم الجوال:</b> الملف الشخصي ← امسح الرقم ثم احفظ.</li>
<li><b>أي شيء آخر</b> (مثل رسائل الدردشة أو الإحصاءات): راسلنا على {contact} واذكر ما تريد حذفه.</li>
</ul>
<h2>إن لم يعد التطبيق لديك</h2>
<p>راسلنا على {contact} من البريد المرتبط بحسابك واكتب «احذف حسابي». نحذف الحساب وكل بياناته خلال 30 يومًا ونؤكد لك ذلك بالبريد.</p>
<h2>ما الذي قد نحتفظ به</h2>
<p>لا نحتفظ بأي بيانات شخصية بعد الحذف. تبقى نتائج الألعاب السابقة دون اسمك (باسم «لاعب»).</p>`;

const DELETE_EN = `
<h1>Delete your account and data — Outrank</h1>
<p>You can delete your data at any time, all of it or only part of it.</p>
<h2>In the app (fastest)</h2>
<ol>
<li>Open Outrank and tap <b>Profile</b>.</li>
<li>Tap <b>Delete my data</b> and confirm.</li>
</ol>
<p>This deletes right away: your name, picture, stats, chat messages and your account (email, gender, phone number). Past games keep a "Player" in your place so other players' results still add up.</p>
<h2>Delete only some of your data</h2>
<ul>
<li><b>Profile photo:</b> Profile → Remove photo.</li>
<li><b>Phone number:</b> Profile → clear the number and save.</li>
<li><b>Anything else</b> (such as chat messages or stats): email {contact} and tell us what to delete.</li>
</ul>
<h2>If you no longer have the app</h2>
<p>Email {contact} from the address linked to your account and write "Delete my account". We delete the account and all its data within 30 days and confirm by email.</p>
<h2>What we may keep</h2>
<p>No personal data is kept after deletion. Past game results stay, without your name (shown as "Player").</p>`;

@Controller()
export class LegalController {
  @Get('privacy')
  @Header('content-type', 'text/html; charset=utf-8')
  privacy() { return page('Outrank — Privacy policy | سياسة الخصوصية', PRIVACY_AR, PRIVACY_EN); }

  @Get('terms')
  @Header('content-type', 'text/html; charset=utf-8')
  terms() { return page('Outrank — Terms of use | شروط الاستخدام', TERMS_AR, TERMS_EN); }

  /** Google Play asks for a web link where people can ask to delete their account and data. */
  @Get(['delete-account', 'delete-data'])
  @Header('content-type', 'text/html; charset=utf-8')
  deleteAccount() { return page('Outrank — Delete your data | حذف بياناتك', DELETE_AR, DELETE_EN); }
}
