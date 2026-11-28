// Примерка фирменного цвета платформы. Временный инструмент: выбираем цвет и тёмный акцент к нему.
// Выбор хранится в браузере и красит только страницы платформы — темы чемпионатов не трогает.
// Когда цвет будет выбран, его значения переедут в css/tokens.css, а этот файл удалится.

const KEY = 'predragovic.palette';

// dark — тёмный акцент: кнопка, активная вкладка, тёмные карточки, подвал.
// «в тон» — тёмный того же оттенка, что и бренд: по теории цвета он ближе к розовому, чем нейтральный чёрный.
const ROSES = {
  warm: { name: '3 · Тёплая роза', brand: '#D6587A', brand2: '#DF7391', ink: '#9C3556', tint: '#FDEAEF', tint2: '#F5C6D3', mid: '#EDA5B8', toned: '#3A1E2A', tonedName: 'баклажан' },
  berry: { name: '4 · Ягодная', brand: '#C4476E', brand2: '#D0668A', ink: '#8E2C4D', tint: '#FBE8EE', tint2: '#F0C2D0', mid: '#E29DB3', toned: '#33141F', tonedName: 'тёмное вино' },
  coral: { name: '6 · Коралловая роза', brand: '#CF5F6C', brand2: '#D97A85', ink: '#983844', tint: '#FDECEE', tint2: '#F5C9CD', mid: '#EBA7AE', toned: '#3A1F22', tonedName: 'горький шоколад' },
};

export const PALETTES = [{ id: 'orange', name: 'Апельсин — как сейчас' }];
for (const [id, r] of Object.entries(ROSES)) {
  PALETTES.push({ id: `${id}-black`, name: `${r.name} + чёрный`, ...r, dark: '#1F1F1F' });
  PALETTES.push({ id: `${id}-toned`, name: `${r.name} + ${r.tonedName}`, ...r, dark: r.toned });
}

export function getPalette() {
  try { const v = localStorage.getItem(KEY); if (PALETTES.some((p) => p.id === v)) return v; } catch (e) { /* приватный режим */ }
  return 'orange';
}

function css(p) {
  if (!p.brand) return '';
  // осветлённый тёмный для наведения
  const hover = p.dark === '#1F1F1F' ? '#3A3A3A' : `color-mix(in srgb, ${p.dark} 82%, #fff)`;
  return `
html.platform { --platform-brand: ${p.brand}; --brand: ${p.brand}; --brand-2: ${p.brand2}; --brand-ink: ${p.ink};
  --peach: ${p.tint}; --peach-2: ${p.tint2}; --cloudberry: ${p.mid};
  --cta: ${p.dark}; --cta-hover: ${hover}; --cta-ink: #fff; --dark: ${p.dark}; }
html.platform .card.dark .btn.primary, html.platform .price-card.top .btn.primary { background: #fff; color: ${p.dark}; }
html.platform .price-card.top .chip { background: ${p.tint2} !important; color: ${p.ink} !important; }
html.platform .price-card.top .feats svg, html.platform .footer-in nav a:hover { color: ${p.tint2}; }
html.platform .tab.active .dot-now { background: ${p.tint2}; }
html.platform .logo-mark { background: ${p.brand}; }`;
}

export function applyPalette(id = getPalette()) {
  let el = document.getElementById('palette-preview');
  if (!el) { el = document.createElement('style'); el.id = 'palette-preview'; document.head.appendChild(el); }
  el.textContent = css(PALETTES.find((p) => p.id === id) || PALETTES[0]);
}

export function initPalette() {
  applyPalette();
  document.addEventListener('change', (e) => {
    const sel = e.target.closest?.('[data-palette-select]');
    if (!sel) return;
    try { localStorage.setItem(KEY, sel.value); } catch (err) { /* приватный режим */ }
    applyPalette(sel.value);
  });
}

// Выбор цвета для подвала.
export function paletteSwitch() {
  const cur = getPalette();
  return `<label class="palette-pick" data-no-i18n><span>Примерка цвета</span><select data-palette-select aria-label="Примерка цвета">${PALETTES.map((p) => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>`;
}
