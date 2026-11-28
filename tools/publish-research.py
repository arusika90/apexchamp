#!/usr/bin/env python3
"""Публикует исследования из notes/ на сайт: копирует файлы в app/research/ и собирает список.

Запуск из корня проекта после правки заметок:  python3 tools/publish-research.py
Чтобы опубликовать новую заметку, допишите её в список DOCS ниже.
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'app' / 'research'

# id — адрес страницы, src — файл в notes/, tag — раздел на странице исследований
DOCS = [
    {'id': 'market', 'src': '08-рынок-и-лендинг.md', 'tag': 'Рынок',
     'title': 'Рынок: кто ещё делает судейство бьюти-чемпионатов',
     'lead': 'Специализированные продукты, как судят крупные чемпионаты, общие платформы и их цены, как продают похожие сервисы.'},
    {'id': 'forums', 'src': '09-форумы-и-боли.md', 'tag': 'Рынок',
     'title': 'Форумы и сообщества: на что жалуются участники и организаторы',
     'lead': 'Что мастера и организаторы пишут о чемпионатах: предвзятость, обратная связь, критерии, взносы, инструменты.'},
    {'id': 'competitors', 'src': '06-конкуренты.md', 'tag': 'Рынок',
     'title': 'Конкуренты: общие платформы для конкурсов',
     'lead': 'Первый обзор сервисов для премий и конкурсов и чем мы от них отличаемся.'},
    {'id': 'championships', 'src': '04-практика-других-чемпионатов.md', 'tag': 'Чемпионаты',
     'title': 'Как судят другие чемпионаты',
     'lead': 'Правила подсчёта, пороги мест, штрафы и Гран-при у Star World, «Звёздного стиля» и других — по открытым регламентам.'},
    {'id': 'pricing', 'src': '07-тарифы.md', 'tag': 'Деньги',
     'title': 'Тарифы: ресерч и предложение',
     'lead': 'Экономика типового чемпионата, сколько берут другие сервисы и откуда взялись наши цены.'},
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    for d in DOCS:
        text = (ROOT / 'notes' / d['src']).read_text(encoding='utf-8')
        (OUT / f"{d['id']}.md").write_text(text, encoding='utf-8')
        m = re.search(r'(?:Собрано|Обновлено)\s+(\d{2}\.\d{2}\.\d{4})', text)
        sources = len(set(re.findall(r'https?://[^\s)>\]]+', text)))
        index.append({'id': d['id'], 'tag': d['tag'], 'title': d['title'], 'lead': d['lead'],
                      'date': m.group(1) if m else '', 'sources': sources, 'words': len(text.split())})
    js = ('// Список опубликованных исследований. Файл собирает tools/publish-research.py — руками не править.\n'
          'export const DOCS = ' + json.dumps(index, ensure_ascii=False, indent=2) + ';\n')
    (ROOT / 'app' / 'js' / 'research-index.js').write_text(js, encoding='utf-8')
    print('опубликовано:', ', '.join(f"{x['id']} ({x['sources']} источников)" for x in index))


if __name__ == '__main__':
    main()
