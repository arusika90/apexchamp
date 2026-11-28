// Хранилище файлов. Сейчас — папка на диске; на сервере его заменит объектное хранилище (S3-совместимое)
// с тем же интерфейсом, остальной код не изменится.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface Storage {
  put(key: string, bytes: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
}

export function localStorage(dir: string): Storage {
  const path = (key: string) => {
    if (!/^[a-z0-9/_.-]+$/i.test(key) || key.includes('..')) throw new Error('bad storage key');
    return join(dir, key);
  };
  return {
    async put(key, bytes) { await mkdir(dirname(path(key)), { recursive: true }); await writeFile(path(key), bytes); },
    get: (key) => readFile(path(key)),
  };
}

/** Хранилище в памяти — для тестов. */
export function memoryStorage(): Storage & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  return {
    files,
    async put(key, bytes) { files.set(key, bytes); },
    async get(key) { const b = files.get(key); if (!b) throw new Error('not found'); return b; },
  };
}
