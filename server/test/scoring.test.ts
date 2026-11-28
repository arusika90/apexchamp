// Правила подсчёта на данных прошлого чемпионата.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignPlaces, DEFAULT_THRESHOLDS, entryFraction, grandPrix, spread, toPercent } from '../src/domain/scoring.ts';

test('процент: работа ВК-303, четыре судьи, максимум 100 → 71,38 %', () => {
  // итоги ведомостей четырёх судей из формы прошлого чемпионата, сумма 285,5
  const totals = [58.5, 71, 77, 79];
  assert.equal(totals.reduce((a, b) => a + b, 0), 285.5);
  const fraction = entryFraction(totals, 100);
  assert.equal(fraction, 0.71375);
  assert.equal(toPercent(fraction!), 71.38);
});

test('процент: без отправленных ведомостей результата нет', () => {
  assert.equal(entryFraction([], 100), null);
});

test('разброс оценок считается в долях максимума', () => {
  assert.equal(spread([58.5, 80], 100), 0.215);
});

test('места: порог эксперта 90/80/70, работы сдвигаются ниже', () => {
  // ламинирование ресниц, эксперты
  const entries = [
    { id: 'LM-108', percent: 87.25 }, { id: 'LM-104', percent: 86.12 }, { id: 'LM-106', percent: 84.5 },
    { id: 'LM-101', percent: 75.37 }, { id: 'LM-109', percent: 75 },
  ];
  const places = assignPlaces(entries, DEFAULT_THRESHOLDS.expert, 'shift');
  assert.deepEqual(Object.fromEntries(places), { 'LM-108': 2, 'LM-104': 3, 'LM-106': 0, 'LM-101': 0, 'LM-109': 0 });
});

test('места: правило «делить место» даёт место всем, кто прошёл порог', () => {
  const entries = [{ id: 'a', percent: 87.25 }, { id: 'b', percent: 86.12 }, { id: 'c', percent: 75 }];
  const places = assignPlaces(entries, DEFAULT_THRESHOLDS.expert, 'share');
  assert.deepEqual(Object.fromEntries(places), { a: 2, b: 2, c: 3 });
});

test('места: равные проценты делят место, ниже порога — без места', () => {
  const entries = [{ id: 'a', percent: 91 }, { id: 'b', percent: 91 }, { id: 'c', percent: 85 }, { id: 'd', percent: 60 }, { id: 'e', percent: null }];
  const places = assignPlaces(entries, DEFAULT_THRESHOLDS.expert, 'shift');
  assert.deepEqual(Object.fromEntries(places), { a: 1, b: 1, c: 2, d: 0 });
});

test('Гран-при: сумма процентов призовых работ, нужен минимум претендентов', () => {
  const prize = [
    { participantId: 'p1', percent: 87.25, place: 1 }, { participantId: 'p1', percent: 81.37, place: 2 },
    { participantId: 'p2', percent: 84.37, place: 1 },
    { participantId: 'p3', percent: 80.25, place: 2 }, { participantId: 'p3', percent: 60, place: 0 },
  ];
  const three = grandPrix(prize, 3);
  assert.equal(three.awarded, true);
  assert.deepEqual(three.rows.map((r) => [r.participantId, r.sum, r.winner]), [['p1', 168.62, true], ['p2', 84.37, false], ['p3', 80.25, false]]);
  assert.equal(grandPrix(prize, 4).awarded, false);
});
