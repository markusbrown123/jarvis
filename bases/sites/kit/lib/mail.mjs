/**
 * Mail out of the kit, through Resend. Only ever to a client's own owner (their notifyEmail),
 * never to a visitor: the kit tells the owner something happened; the owner writes to the customer.
 */
export const deps = { fetch: (...a) => fetch(...a) }

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const mailConfigured = (env = process.env) => Boolean(env.RESEND_API_KEY && env.KIT_NOTIFY_FROM)

/** → true when Resend took it. A failure is logged and returned as false, never thrown. KIT_COPY_TO, if set, is blind-copied so Markus sees what went out. */
export async function sendMail({ to, subject, html, text, replyTo }, env = process.env) {
  if (!mailConfigured(env) || !to) return false
  try {
    const res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.KIT_NOTIFY_FROM,
        to: [to],
        ...(env.KIT_COPY_TO ? { bcc: [env.KIT_COPY_TO] } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: String(subject).slice(0, 150),
        html,
        ...(text ? { text } : {}),
      }),
    })
    if (!res.ok) console.error('[mail] failed', res.status)
    return res.ok
  } catch (e) {
    console.error('[mail] error', e.message)
    return false
  }
}
