/**
 * Sends the 6-digit sign-in code by email through Resend (https://resend.com), using plain HTTPS,
 * so no extra package. Settings on the server: RESEND_API_KEY and MAIL_FROM
 * (for example "Outrank <no-reply@your-domain.com>"; the domain must be verified in Resend).
 * Without a key, a developer's own computer prints the code (and the app shows it); servers refuse.
 */
export async function sendCodeEmail(to: string, code: string, locale: 'ar' | 'en'): Promise<'sent' | 'logged'> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Only on a developer's own computer (never on Render, even the test server): anyone could
    // otherwise sign in to any email.
    const local = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
    if (local && !process.env.RENDER) {
      console.log(`[mail] sign-in code for ${to}: ${code}`);
      return 'logged';
    }
    throw new Error('MAIL_NOT_SET');
  }
  const ar = locale === 'ar';
  const subject = ar ? `رمز الدخول إلى أوت رانك: ${code}` : `Your Outrank sign-in code: ${code}`;
  const html = `<div dir="${ar ? 'rtl' : 'ltr'}" style="font-family:system-ui,Tahoma,sans-serif;font-size:16px;color:#17301F">
<p>${ar ? 'رمز الدخول الخاص بك:' : 'Your sign-in code:'}</p>
<p style="font-size:32px;font-weight:800;letter-spacing:6px;color:#237A50">${code}</p>
<p style="color:#5B6F62">${ar ? 'ينتهي خلال 10 دقائق. إن لم تطلبه فتجاهل هذه الرسالة.' : 'It expires in 10 minutes. If you did not ask for it, ignore this email.'}</p></div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'Outrank <onboarding@resend.dev>', to: [to], subject, html }),
  });
  if (!res.ok) {
    console.error('[mail] Resend error', res.status, (await res.text()).slice(0, 300));
    throw new Error('MAIL_FAILED');
  }
  return 'sent';
}
