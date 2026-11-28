// Тексты экранов. Экраны обращаются к тексту по ключу: t('judge.submit').
// Новый язык — ещё один словарь с теми же ключами (английский и испанский уже переведены в демо, их нужно перенести сюда).

const ru = {
  'app.loading': 'Загружаем…',
  'app.logout': 'Выйти',
  'app.back': 'Назад',
  'app.save': 'Сохранить',
  'app.add': 'Добавить',
  'app.cancel': 'Отмена',
  'app.empty': 'Здесь пока пусто.',
  'app.optional': 'необязательно',

  'login.title': 'Вход',
  'login.lead': 'Введите почту — пришлём ссылку для входа. Пароль не нужен.',
  'login.email': 'Почта',
  'login.send': 'Получить ссылку',
  'login.sent': 'Если такая почта есть в системе, письмо со ссылкой уже отправлено. Ссылка действует 30 минут.',
  'login.verifying': 'Проверяем ссылку…',

  'home.title': 'Мои чемпионаты',
  'home.none': 'Вас пока не пригласили ни в один чемпионат.',
  'home.open': 'Открыть',

  'role.organizer': 'Организатор',
  'role.judge': 'Судья',
  'role.participant': 'Участник',

  'stage.setup': 'Настройка',
  'stage.submission': 'Приём работ',
  'stage.judging': 'Судейство',
  'stage.published': 'Итоги опубликованы',

  'division.junior': 'юниор',
  'division.master': 'мастер',
  'division.expert': 'эксперт',

  'invite.pending': 'ожидает',
  'invite.confirmed': 'подтверждено',

  'org.tab.overview': 'Обзор',
  'org.tab.judges': 'Судьи',
  'org.tab.participants': 'Участники',
  'org.tab.nominations': 'Номинации',
  'org.tab.entries': 'Работы и итоги',
  'org.stage.title': 'Этап чемпионата',
  'org.stage.toSubmission': 'Открыть приём работ',
  'org.stage.toJudging': 'Закрыть приём и открыть судейство',
  'org.stage.toPublished': 'Опубликовать итоги',
  'org.stage.unpublish': 'Снять итоги с публикации',
  'org.stage.reopen': 'Вернуться к приёму работ',
  'org.people.name': 'Имя и фамилия',
  'org.people.email': 'Почта',
  'org.people.country': 'Страна',
  'org.people.division': 'Категория',
  'org.people.invite': 'Приглашение',
  'org.people.paid': 'Оплата',
  'org.people.markPaid': 'Отметить оплату',
  'org.people.unmarkPaid': 'Снять отметку',
  'org.people.addJudge': 'Новый судья',
  'org.people.addParticipant': 'Новый участник',
  'org.nom.criteria': 'критериев',
  'org.nom.max': 'максимум',
  'org.nom.angles': 'Ракурсы',
  'org.nom.judges': 'Судьи номинации',
  'org.entries.code': 'Работа',
  'org.entries.participant': 'Участник',
  'org.entries.nomination': 'Номинация',
  'org.entries.percent': 'Процент',
  'org.entries.place': 'Место',
  'org.entries.sheets': 'Ведомостей',
  'org.entries.noPlace': 'без места',
  'org.entries.manual': 'вручную',
  'org.entries.auto': 'по правилу',
  'org.entries.notScored': 'нет оценок',
  'org.gp.title': 'Гран-при',
  'org.gp.none': 'Не определяется: мало претендентов',

  'judge.title': 'Мои работы',
  'judge.closed': 'Судейство ещё не открыто. Работы появятся здесь, когда организатор закроет приём.',
  'judge.sheet.none': 'не оценена',
  'judge.sheet.draft': 'черновик',
  'judge.sheet.submitted': 'отправлена',
  'judge.sheet.recused': 'отвод',
  'judge.entry': 'Работа',
  'judge.penalty': 'Штраф',
  'judge.comment': 'Комментарий участнику',
  'judge.commentHint': 'Обязательно. Участник увидит его без вашего имени.',
  'judge.total': 'Итого',
  'judge.saveDraft': 'Сохранить черновик',
  'judge.submit': 'Отправить оценку',
  'judge.saveChanges': 'Сохранить изменения',
  'judge.recuse': 'Не могу судить эту работу',
  'judge.unrecuse': 'Вернуть работу',
  'judge.locked': 'Итоги опубликованы — оценка закрыта.',
  'judge.saved': 'Сохранено',
  'judge.noPhoto': 'Фото не загружено',

  'part.title': 'Мои работы',
  'part.new': 'Подать работу',
  'part.nomination': 'Номинация',
  'part.create': 'Создать работу',
  'part.closed': 'Приём работ сейчас закрыт.',
  'part.status.draft': 'черновик',
  'part.status.submitted': 'подана',
  'part.status.withdrawn': 'отозвана',
  'part.upload': 'Загрузить',
  'part.replace': 'Заменить',
  'part.consent': 'Модель согласна на публикацию фото',
  'part.submit': 'Подать на судейство',
  'part.withdraw': 'Вернуть в черновик',
  'part.feedback': 'Оценки и комментарии судей',
  'part.noFeedback': 'Судьи ещё не отправили оценки.',
  'part.result': 'Результат',
  'part.resultLater': 'Процент и место появятся после оглашения итогов.',

  'results.title': 'Результаты',
  'results.notYet': 'Итоги ещё не опубликованы.',
} as const;

export type Key = keyof typeof ru;
const dictionaries: Record<string, Record<Key, string>> = { ru };
let current = 'ru';

export const setLocale = (locale: string) => { if (dictionaries[locale]) current = locale; };
export const t = (key: Key): string => dictionaries[current][key] ?? dictionaries.ru[key] ?? key;

/** Число в привычном виде: 71.38 → «71,38». */
export const num = (n: number | null | undefined, digits = 2) =>
  n == null ? '—' : n.toLocaleString(current, { minimumFractionDigits: 0, maximumFractionDigits: digits });
