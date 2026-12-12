// Входные страницы сайта: главная и тарифы на трёх языках.
// У каждой свой адрес (/, /pricing/, /en/, /en/pricing/, /es/, /es/pricing/) и готовый HTML внутри —
// его собирает tools/build-site.mjs, чтобы поисковики и предпросмотр ссылок видели текст без запуска скриптов.
// Страница сообщает приложению через <html data-lang data-route data-root>:
// свой язык, какой экран показывать, пока в адресе нет «#/…», и путь до корня сайта.

const ds = () => globalThis.document?.documentElement?.dataset || {};

/** Язык, закреплённый за адресом страницы: ru у корня, en и es — в своих папках. */
export const pageLang = () => ds().lang || 'ru';
/** Экран входной страницы: landing или pricing. */
export const pageRoute = () => (ds().route === 'pricing' ? 'pricing' : 'landing');
const root = () => ds().root || './';

/** Настоящий адрес входной страницы на нужном языке, относительно текущей. */
export function siteHref(route = 'landing', lang = pageLang()) {
  return `${root()}${lang === 'ru' ? '' : lang + '/'}${route === 'pricing' ? 'pricing/' : ''}`;
}

/** Снимок настоящего экрана демо на языке страницы (их делает tools/shots.mjs). */
export const shot = (name) => `${root()}img/shots/${name}-${pageLang()}.webp`;

/** Фотография для главной (app/img/photos/). Сцены созданы нейросетью, людей на них не существует. */
export const photo = (name) => `${root()}img/photos/${name}.webp`;

/** Якоря главной: ссылки вида #features прокручивают страницу, а не ведут на экран приложения. */
export const ANCHORS = ['roles', 'inside', 'features', 'how', 'formats', 'for', 'compare', 'faq', 'contact'];

// Контакты для связи на сайте. Пока пусто — кнопок «Написать» на главной нет.
// email — адрес почты, telegram — имя без «@».
export const CONTACT = { email: '', telegram: '' };
