// Письма: ссылка входа и приглашение в чемпионат. На сервере — через SMTP почтового сервиса, локально — в консоль.
// Настройки: SMTP_URL (smtps://логин:пароль@smtp.example.ru:465), MAIL_FROM, APP_URL (адрес сайта).
import type { Invite, Mailer } from './app.ts';

const loginText = (link: string) => `Здравствуйте!\n\nСсылка для входа в ApexChamp:\n${link}\n\nОна действует 30 минут и срабатывает один раз. Если вы не запрашивали вход, просто не открывайте её.`;

const ROLE = { organizer: 'организатор', judge: 'судья', participant: 'участник' };
export const inviteSubject = (i: Invite) => `Приглашение: ${i.championship}`;
export const inviteText = (i: Invite, link: string, site: string) =>
  `Здравствуйте, ${i.name}!\n\nВас добавили в чемпионат «${i.championship}». Ваша роль: ${ROLE[i.role]}.\n\nОткрыть кабинет:\n${link}\n\n`
  + `Ссылка действует 7 дней и срабатывает один раз. Позже можно войти на ${site}: введите эту почту, и мы пришлём новую ссылку. Пароль не нужен.`;

export async function createMailer(env: NodeJS.ProcessEnv = process.env): Promise<Mailer> {
  const appUrl = (env.APP_URL ?? 'http://127.0.0.1:5180').replace(/\/$/, '');
  const link = (token: string) => `${appUrl}/#/verify/${token}`;
  if (!env.SMTP_URL) {
    return {
      async sendLoginLink(email, token) { console.log(`Ссылка входа для ${email}: ${link(token)}`); },
      async sendInvite(email, invite) { console.log(`Приглашение для ${email} (${invite.championship}, ${ROLE[invite.role]}): ${link(invite.token)}`); },
    };
  }
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport(env.SMTP_URL);
  const from = env.MAIL_FROM ?? 'ApexChamp <no-reply@example.com>';
  return {
    async sendLoginLink(email, token) {
      await transport.sendMail({ from, to: email, subject: 'Вход в ApexChamp', text: loginText(link(token)) });
    },
    async sendInvite(email, invite) {
      await transport.sendMail({ from, to: email, subject: inviteSubject(invite), text: inviteText(invite, link(invite.token), appUrl) });
    },
  };
}
