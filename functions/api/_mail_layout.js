const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

// Only the internal message composers supply content markup. The private
// transport accepts plain text and escapes it before using the same layout.
export function planningMail(title, content) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f1f4f7;color:#172d40;font:16px/1.5 Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff">
<tr><td style="background:#10283f;color:#fff;padding:18px 24px;border-bottom:4px solid #3777d4">
<img src="https://www.cws-planning.com/assets/website/cws-logo.svg" alt="CWS" width="40" height="40" style="vertical-align:middle"> &nbsp; <strong>CWS Planning</strong></td></tr>
<tr><td style="padding:18px 24px"><h1 style="font-size:23px;line-height:1.25;color:#10283f">${escape(title)}</h1>${content}</td></tr>
<tr><td style="padding:14px 24px;background:#eaf0f5;font-size:13px"><a href="mailto:info@cws-planning.nl" style="color:#174a83">info@cws-planning.nl</a></td></tr>
</table></td></tr></table></body></html>`;
}

export function plainPlanningMail(title, text) {
  // URLs in user notes remain text. Only complete official app links become
  // clickable, with the original destination visible to the reader.
  const body = text.split(/(https:\/\/[^\s<>"]+)/g).map(part => {
    if (part.startsWith('https://')) {
      const match = part.match(/^(https:\/\/app\.cws-planning\.com\/[^\s<>"]*?)([.,;!?]*)$/);
      if (match) {
        const url = escape(match[1]);
        return `<a href="${url}" style="color:#174a83;overflow-wrap:anywhere">${url}</a>${escape(match[2])}`;
      }
    }
    return escape(part).replace(/\n/g, '<br>');
  }).join('');
  return planningMail(title, `<p style="overflow-wrap:anywhere">${body}</p>`);
}

export function customerMailUrl(raw) {
  // This is the previous production app host. Preview and test origins retain
  // their own destination and can never send the user to a production tenant.
  const url = new URL(raw);
  if (url.origin === 'https://planning-cop.pages.dev') url.hostname = 'app.cws-planning.com';
  return url.href;
}
