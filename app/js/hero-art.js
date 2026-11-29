// Готовые картинки для шапки страницы чемпионата. Нарисованы светлым по прозрачному, поэтому ложатся на любой цвет чемпионата.
// Организатор выбирает одну из них или загружает своё фото (views/org.js, вкладка «Страница»).
// Чтобы добавить картинку: ещё одна запись { id, name, svg } — и она появится в выборе.

const defs = (id) => `
  <defs>
    <linearGradient id="${id}-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".98"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
    <linearGradient id="${id}-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity=".22"/></linearGradient>
    <radialGradient id="${id}-g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <filter id="${id}-s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#1f1f1f" flood-opacity=".28"/></filter>
  </defs>`;

const star = (cx, cy, r, fill, rot = 0) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const k = i % 2 ? r * 0.46 : r;
    return `${(cx + Math.cos(a) * k).toFixed(1)},${(cy + Math.sin(a) * k).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke-linejoin="round" transform="rotate(${rot} ${cx} ${cy})"/>`;
};
const spark = (x, y, r, o = 0.9) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="#fff" opacity="${o}"/>`;

const wrap = (id, body) => `<svg class="ev-art" viewBox="0 0 400 360" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${defs(id)}<circle cx="210" cy="180" r="170" fill="url(#${id}-g)"/>${body}</svg>`;

export const HERO_ART = [
  {
    id: 'trophy', name: 'Кубок',
    svg: (id = 'ha-trophy') => wrap(id, `
      <g filter="url(#${id}-s)" transform="rotate(8 210 180)">
        <path d="M112 96c-34 0-44 22-40 46 5 30 30 50 66 54" fill="none" stroke="url(#${id}-b)" stroke-width="18" stroke-linecap="round"/>
        <path d="M308 96c34 0 44 22 40 46-5 30-30 50-66 54" fill="none" stroke="url(#${id}-b)" stroke-width="18" stroke-linecap="round"/>
        <path d="M118 62h184c8 0 12 5 12 12 0 78-34 150-104 150S106 152 106 74c0-7 4-12 12-12Z" fill="url(#${id}-a)"/>
        <path d="M150 78c-2 52 10 96 34 122" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".7"/>
        <rect x="190" y="218" width="40" height="52" rx="8" fill="url(#${id}-b)"/>
        <rect x="140" y="262" width="140" height="34" rx="14" fill="url(#${id}-a)"/>
        ${star(210, 132, 34, 'rgba(31,31,31,.2)')}
      </g>
      ${spark(70, 70, 16)}${spark(350, 250, 12, 0.7)}${spark(330, 52, 9, 0.8)}`),
  },
  {
    id: 'lashes', name: 'Ресницы',
    svg: (id = 'ha-lashes') => wrap(id, `
      <g filter="url(#${id}-s)" transform="rotate(-8 200 190)">
        <path d="M52 200c44-62 104-92 150-92s106 30 150 92c-44 34-98 52-150 52S96 234 52 200Z" fill="url(#${id}-b)"/>
        <circle cx="202" cy="190" r="50" fill="url(#${id}-a)"/>
        <circle cx="202" cy="190" r="22" fill="rgba(31,31,31,.28)"/>
        <circle cx="186" cy="174" r="9" fill="#fff"/>
        <g fill="none" stroke="url(#${id}-a)" stroke-width="13" stroke-linecap="round">
          <path d="M92 152Q72 118 76 86"/><path d="M130 126Q118 86 128 52"/><path d="M172 110Q170 66 186 32"/>
          <path d="M216 108Q226 64 250 34"/><path d="M258 118Q280 82 310 60"/><path d="M298 142Q326 116 356 104"/>
        </g>
      </g>
      ${spark(60, 290, 14, 0.8)}${spark(346, 284, 10, 0.7)}`),
  },
  {
    id: 'stars', name: 'Звёзды',
    svg: (id = 'ha-stars') => wrap(id, `
      <g filter="url(#${id}-s)">
        ${star(232, 150, 104, `url(#${id}-a)`, 10)}
        ${star(110, 248, 54, `url(#${id}-b)`, -14)}
        ${star(330, 286, 38, `url(#${id}-b)`, 20)}
      </g>
      ${spark(92, 94, 18)}${spark(344, 80, 11, 0.8)}${spark(214, 318, 9, 0.7)}`),
  },
  {
    id: 'medal', name: 'Медаль',
    svg: (id = 'ha-medal') => wrap(id, `
      <g filter="url(#${id}-s)" transform="rotate(-7 200 180)">
        <path d="M128 20h62l40 122h-62Z" fill="url(#${id}-b)"/>
        <path d="M272 20h-62l-40 122h62Z" fill="url(#${id}-a)" opacity=".85"/>
        <circle cx="200" cy="222" r="104" fill="url(#${id}-a)"/>
        <circle cx="200" cy="222" r="78" fill="none" stroke="rgba(31,31,31,.16)" stroke-width="8"/>
        <path d="M184 190l26-16v102" fill="none" stroke="rgba(31,31,31,.3)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M150 168c12-18 28-28 46-32" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/>
      </g>
      ${spark(62, 150, 15)}${spark(346, 120, 11, 0.8)}${spark(330, 316, 9, 0.7)}`),
  },
];

export const artById = (id) => HERO_ART.find((a) => a.id === id) || null;
