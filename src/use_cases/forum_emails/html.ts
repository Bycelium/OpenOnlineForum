interface Layout {
  readonly preheader: string
  readonly forumName: string
  readonly eyebrow: string
  readonly content: string
  readonly footer: string
}

interface DigestItem {
  readonly title: string
  readonly author: string
  readonly url: string
}

const htmlEntities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => htmlEntities[character])
}

function emailHtml({ preheader, forumName, eyebrow, content, footer }: Layout): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(preheader)}</title>
</head>
<body style="margin:0;padding:0;background:#eef3f7;color:#192a3c;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}</div>
  <main style="display:block;width:100%;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef3f7" style="width:100%;border-collapse:collapse;background:#eef3f7;">
      <tr><td align="center" style="padding:24px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-collapse:collapse;text-align:left;">
          <tr><td bgcolor="#ffffff" style="padding:20px 24px;background:#ffffff;color:#172d44;font-size:16px;font-weight:700;letter-spacing:-0.3px;">
            <span aria-hidden="true" style="display:inline-block;width:30px;height:30px;margin-right:10px;border-radius:5px;background:#21456c;color:#ffffff;font-size:22px;font-weight:400;line-height:30px;text-align:center;vertical-align:middle;">⚛︎</span><span style="vertical-align:middle;">Open Online Forums</span>
          </td></tr>
          <tr><td bgcolor="#21456c" style="padding:30px 24px 32px;background:#21456c;color:#ffffff;">
            <p style="margin:0 0 10px;color:#d6e6f5;font-size:12px;font-weight:700;letter-spacing:1px;line-height:1.4;text-transform:uppercase;">${escapeHtml(eyebrow)}</p>
            <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:700;letter-spacing:-0.7px;line-height:1.2;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(forumName)}</h1>
          </td></tr>
          <tr><td bgcolor="#ffffff" style="background:#ffffff;">${content}</td></tr>
          <tr><td style="padding:24px;color:#526377;font-size:13px;line-height:1.65;overflow-wrap:anywhere;word-break:break-word;">${footer}</td></tr>
        </table>
      </td></tr>
    </table>
  </main>
</body>
</html>`
}

export function digestHtml({ forumName, items, replyTo, postalAddress, unsubscribe }: {
  readonly forumName: string
  readonly items: readonly DigestItem[]
  readonly replyTo: string
  readonly postalAddress: string
  readonly unsubscribe: string
}): string {
  const count = `${items.length} new ${items.length === 1 ? 'session' : 'sessions'}`
  const first = items[0]
  const preheader = `${first.title} by @${first.author}`
  const rows = items.map(({ title, author, url }, index) => `<a href="${escapeHtml(url)}" style="display:block;padding:22px 0;color:#183755;text-decoration:none;${index ? 'border-top:1px solid #dae1e8;' : ''}">
  <span aria-hidden="true" style="float:right;margin-left:12px;color:#21456c;font-size:20px;line-height:1.3;">→</span>
  <span style="display:block;overflow-wrap:anywhere;word-break:break-word;font-size:19px;font-weight:700;line-height:1.35;">${escapeHtml(title)}</span>
  <span style="display:block;margin-top:6px;color:#526377;font-size:14px;line-height:1.5;overflow-wrap:anywhere;word-break:break-word;">@${escapeHtml(author)}</span>
</a>`).join('')
  return emailHtml({
    preheader,
    forumName,
    eyebrow: count,
    content: `<div style="padding:0 24px;">${rows}</div>`,
    footer: `<p style="margin:0 0 10px;">You subscribed to updates from ${escapeHtml(forumName)}.</p>
<p style="margin:0 0 10px;">Questions? Reply to ${escapeHtml(replyTo)}.</p>
<p style="margin:0 0 10px;white-space:pre-line;">${escapeHtml(postalAddress)}</p>
<p style="margin:0;"><a href="${escapeHtml(unsubscribe)}" style="color:#21456c;font-weight:600;text-decoration:underline;">Unsubscribe</a></p>`,
  })
}

export function rejoinHtml({ forumName, confirmation, postalAddress }: {
  readonly forumName: string
  readonly confirmation: string
  readonly postalAddress: string
}): string {
  return emailHtml({
    preheader: 'Confirm rejoin on the next page within 24 hours.',
    forumName,
    eyebrow: 'Confirm your subscription',
    content: `<div style="padding:28px 24px 32px;color:#192a3c;font-size:16px;line-height:1.65;">
  <p style="margin:0 0 20px;">To receive daily digests again, select <strong>Confirm rejoin</strong> on the next page. This link expires in 24 hours.</p>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#21456c" style="border-radius:6px;background:#21456c;">
    <a href="${escapeHtml(confirmation)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-size:15px;font-weight:700;line-height:1.4;text-decoration:none;">Open confirmation page</a>
  </td></tr></table>
  <p style="margin:22px 0 0;color:#526377;font-size:14px;">If you didn’t request this, you can ignore this email.</p>
</div>`,
    footer: `<p style="margin:0;white-space:pre-line;">${escapeHtml(postalAddress)}</p>`,
  })
}
