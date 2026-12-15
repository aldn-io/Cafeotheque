import "server-only";
import { createTransport } from "nodemailer";
import { fill, t } from "@/i18n";

const TIMEOUT_MS = 10_000;

/** Someone receives the requests (ACCESS_REQUESTS_TO), and a mail server sends them. */
export const canSendAccessRequests = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_SENDER && process.env.ACCESS_REQUESTS_TO);

/** Tells the app's owner that someone asks for photo reading. A reply goes to that person. */
export async function sendAccessRequest(person: { email: string; firstName: string }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SENDER, ACCESS_REQUESTS_TO } =
    process.env;
  const port = Number(SMTP_PORT || 587);
  const transport = createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    // Never send the password in clear: only a server without a login may go without TLS.
    requireTLS: Boolean(SMTP_USER),
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  await transport.sendMail({
    from: { name: t.meta.appName, address: SMTP_SENDER! },
    to: ACCESS_REQUESTS_TO,
    replyTo: person.email,
    subject: fill(t.accessMail.subject, { app: t.meta.appName, email: person.email }),
    text: fill(t.accessMail.text, {
      app: t.meta.appName,
      name: person.firstName,
      email: person.email,
    }),
  });
}
