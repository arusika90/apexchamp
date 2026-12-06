"""Добавляет переводы в словари демо (app/js/i18n-en.js и app/js/i18n-es.js).

Запуск из корня проекта:  python3 tools/i18n-add.py новые.tsv

Файл — по строке на текст, через табуляцию: русский ключ, английский, испанский.
Числа, даты, номера работ и имена в ключе заменены на «#», как печатает tools/i18n-check.mjs.
Форма с числом: «P:# работа|# работ» — по одному и много.
Уже существующие ключи не меняются. Словари остаются отсортированными по ключу.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {1: ROOT / 'app/js/i18n-en.js', 2: ROOT / 'app/js/i18n-es.js'}
ENTRY = re.compile(r'^  ("(?:[^"\\]|\\.)*"): (.*?),?$')


def value(text):
    if text.startswith('P:'):
        one, many = text[2:].split('|', 1)
        return f'P({json.dumps(one, ensure_ascii=False)}, {json.dumps(many, ensure_ascii=False)})'
    return json.dumps(text, ensure_ascii=False)


def merge(path, rows):
    src = path.read_text(encoding='utf-8')
    head, rest = src.split('export const DICT = {\n', 1)
    body, tail = rest.rsplit('\n};', 1)
    entries = {}
    for line in body.split('\n'):
        m = ENTRY.match(line)
        if m:
            entries[json.loads(m.group(1))] = m.group(2)
    added = 0
    for key, text in rows:
        if key not in entries:
            entries[key] = value(text)
            added += 1
    lines = [f'  {json.dumps(k, ensure_ascii=False)}: {v}' for k, v in sorted(entries.items())]
    path.write_text(head + 'export const DICT = {\n' + ',\n'.join(lines) + '\n};' + tail, encoding='utf-8')
    return added, len(entries)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows = [line.rstrip('\n').split('\t') for line in Path(sys.argv[1]).read_text(encoding='utf-8').splitlines() if line.strip()]
    bad = [r for r in rows if len(r) != 3]
    if bad:
        sys.exit(f'Нужно три колонки через табуляцию, а здесь не так: {bad[0]}')
    for col, path in FILES.items():
        added, total = merge(path, [(r[0], r[col]) for r in rows])
        print(f'{path.name}: добавлено {added}, всего {total}')


main()
