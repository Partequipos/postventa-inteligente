export interface ResendEmailInput {
  to: string[];
  subject: string;
  html: string;
  text?: string;
}

function uniqueEmails(recipients: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of recipients) {
    const email = raw.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

/** Envío Resend desde rutas Next.js (servidor). */
export async function sendResendEmailServer(input: ResendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.ALERT_FROM_EMAIL?.trim() ??
    process.env.ALERT_FROM_NAME?.trim() ??
    'alertas@partequipos.com';

  const to = uniqueEmails(input.to);
  if (!apiKey || to.length === 0) {
    return false;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('[resend] send failed', response.status, detail.slice(0, 300));
  }

  return response.ok;
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}