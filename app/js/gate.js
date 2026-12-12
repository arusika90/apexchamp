// Простой пароль на вход. Защита от случайных глаз, не от взлома: проверка идёт в браузере.
// Чтобы сменить пароль, положите сюда SHA-256 нового пароля (в терминале: printf 'пароль' | shasum -a 256).
import { esc, I } from './ui.js';
import { langSwitch } from './i18n.js';

export const GATE = {
  enabled: true,
  sha256: 'f4e25a08a258dfb7a56739bc2448439bedd8fe13d534cfe8f6d3e1b3439d78d3',
  storageKey: 'predragovic.gate',
};

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isUnlocked() {
  if (!GATE.enabled) return true;
  try { return localStorage.getItem(GATE.storageKey) === GATE.sha256; } catch (e) { return false; }
}

/** Закрыть полный демо-режим в этом браузере: дальше вход снова по паролю роли. */
export function lock() {
  try { localStorage.removeItem(GATE.storageKey); } catch (e) { /* нечего закрывать */ }
}

// Вход по паролю роли: пароль — само название роли, по-английски или по-русски.
// Гостя здесь нет намеренно: гость — внешний посетитель, он видит лендинг, тарифы и открытую таблицу результатов без входа.
// Это демо-портал, а не защита: настоящий вход с почтой и ссылкой живёт в рабочей версии (web/ + server/).
const ROLE_WORDS = {
  org: ['organizer', 'org', 'организатор'],
  judge: ['judge', 'судья'],
  part: ['participant', 'участник', 'участница'],
  owner: ['owner', 'admin', 'владелец', 'админ'],
  dist: ['distributor', 'дистрибьютор', 'дистрибьютер'],
  researcher: ['researcher', 'исследователь'],
  designer: ['designer', 'дизайнер'],
};

/** Что открывает пароль: { role } — кабинет роли, { demo: true } — полный демо-режим со сменой ролей, null — не подошёл. */
export async function checkPassword(raw) {
  const pass = String(raw || '').trim();
  if ((await sha256(pass)) === GATE.sha256) {
    try { localStorage.setItem(GATE.storageKey, GATE.sha256); } catch (err) { /* приватный режим: пустим на этот раз */ }
    return { demo: true };
  }
  const word = pass.toLowerCase();
  const role = Object.keys(ROLE_WORDS).find((r) => ROLE_WORDS[r].includes(word));
  return role ? { role } : null;
}

export function renderLogin(error = '') {
  return `
  <div class="gate">
    <form class="gate-card" data-form="login-pass" autocomplete="off">
      <a class="row" style="gap:10px" href="#/landing" aria-label="На главную"><span class="logo-mark" style="width:44px;height:44px;border-radius:14px">${I.lash.replace('<svg', '<svg width="26" height="26"')}</span></a>
      <div class="col" style="gap:6px">
        <h1 style="font-size:28px">Вход</h1>
        <p class="muted">Введите пароль, и откроется ваш кабинет.</p>
      </div>
      <div class="field">
        <label for="gate-pass">Пароль</label>
        <input id="gate-pass" class="input" type="password" name="password" required autofocus aria-describedby="gate-err">
        <span id="gate-err" class="small" role="alert" style="color:var(--danger);min-height:18px">${esc(error)}</span>
      </div>
      <button class="btn primary" type="submit">Войти</button>
      <p class="xs muted">Демо-доступ. Пароль совпадает с названием роли: <b data-no-i18n>organizer</b>, <b data-no-i18n>judge</b>, <b data-no-i18n>participant</b>, <b data-no-i18n>distributor</b>, <b data-no-i18n>owner</b>.</p>
      <div class="row-between"><a class="small" href="#/landing">← На главную</a>${langSwitch()}</div>
    </form>
  </div>`;
}
