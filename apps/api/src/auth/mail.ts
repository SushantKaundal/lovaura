import nodemailer from 'nodemailer';

export type MailMessage = { to: string; subject: string; text: string; html: string };

/** Sends transactional email. Implementations must never log message bodies (they carry sign-in codes). */
export type Mailer = { send(message: MailMessage): Promise<void> };

export type SmtpSettings = {
  host: string;
  port: number;
  from: string;
  auth: { user: string; pass: string } | undefined;
  /** Production refuses unauthenticated or plaintext SMTP. */
  requireAuthenticatedTls: boolean;
};

/** SMTP mailer: Mailpit locally (no auth), an authenticated TLS relay elsewhere. */
export function createSmtpMailer(settings: SmtpSettings): Mailer & { close(): void } {
  if (settings.requireAuthenticatedTls && !settings.auth) {
    throw new Error('SMTP authentication is required in this environment');
  }
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    requireTLS: settings.requireAuthenticatedTls && settings.port !== 465,
    ...(settings.auth ? { auth: settings.auth } : {}),
    logger: false,
    debug: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: settings.from, ...message });
    },
    close: () => transport.close(),
  };
}

/** In-memory mailer for tests. */
export function createFakeMailer() {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message: MailMessage) {
      sent.push(message);
    },
    /** The six-digit code from the newest message to `to`. */
    lastCodeFor(to: string): string | undefined {
      const message = [...sent].reverse().find((m) => m.to === to);
      return message?.text.match(/\b(\d{6})\b/)?.[1];
    },
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function loginCodeEmail(to: string, code: string, minutes: number): MailMessage {
  const text = [
    `Your Lovaura sign-in code is ${code}`,
    '',
    `It expires in ${minutes} minutes and works once.`,
    "If you didn't try to sign in, you can ignore this email. Never share this code with anyone.",
  ].join('\n');
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#222">
<p>Your Lovaura sign-in code is</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px">${escapeHtml(code)}</p>
<p>It expires in ${minutes} minutes and works once.</p>
<p style="color:#666">If you didn't try to sign in, you can ignore this email. Never share this code with anyone.</p>
</body></html>`;
  return { to, subject: `${code} is your Lovaura sign-in code`, text, html };
}
