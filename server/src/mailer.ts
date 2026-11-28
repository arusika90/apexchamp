// Письма со ссылкой входа. На сервере — через SMTP почтового сервиса, локально — в консоль.
// Настройки: SMTP_URL (smtps://логин:пароль@smtp.example.ru:465), MAIL_FROM, APP_URL (адрес сайта).
import type { Mailer } from './app.ts';

const subject = 'Вход в ApexChamp';
const text = (link: string) => `Здравствуйте!\n\nСсылка для входа в ApexChamp:\n${link}\n\nОна действует 30 минут и срабатывает один раз. Если вы не запрашивали вход, просто не открывайте её.`;

export async function createMailer(env: NodeJS.ProcessEnv = process.env): Promise<Mailer> {
  const appUrl = (env.APP_URL ?? 'http://127.0.0.1:5180').replace(/\/$/, '');
  const link = (token: string) => `${appUrl}/#/verify/${token}`;
  if (!env.SMTP_URL) {
    return { async sendLoginLink(email, token) { console.log(`Ссылка входа для ${email}: ${link(token)}`); } };
  }
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport(env.SMTP_URL);
  const from = env.MAIL_FROM ?? 'ApexChamp <no-reply@example.com>';
  return {
    async sendLoginLink(email, token) {
      await transport.sendMail({ from, to: email, subject, text: text(link(token)) });
    },
  };
}
