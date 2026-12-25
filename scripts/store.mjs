// Notes on disk: one JSON file per note, so two sessions can write at once.
//
//   { n, text, created, chat: { id, project } | null, sent: <ISO date> | null }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function defaultDir(env = process.env) {
  return (
    env.CLAUDE_NOTEBOOK_DIR ||
    path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'notebook')
  );
}

export class Store {
  constructor(dir) {
    this.dir = dir;
  }

  #file(n) {
    return path.join(this.dir, `${n}.json`);
  }

  #numbers() {
    let names;
    try {
      names = fs.readdirSync(this.dir);
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    return names
      .map((name) => /^(\d+)\.json$/.exec(name)?.[1])
      .filter(Boolean)
      .map(Number)
      .sort((a, b) => a - b);
  }

  list() {
    return this.#numbers().flatMap((n) => {
      try {
        const note = JSON.parse(fs.readFileSync(this.#file(n), 'utf8'));
        return typeof note.text === 'string' ? [{ ...note, n }] : [];
      } catch {
        return []; // Removed by another session meanwhile, or damaged by hand.
      }
    });
  }

  add(text, chat) {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    for (let n = (this.#numbers().at(-1) ?? 0) + 1; ; n++) {
      const note = { n, text, created: new Date().toISOString(), chat, sent: null };
      try {
        // "wx" fails if another session has just taken this number.
        fs.writeFileSync(this.#file(n), JSON.stringify(note, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        return note;
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    }
  }

  save(note) {
    const tmp = `${this.#file(note.n)}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(note, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, this.#file(note.n));
  }

  remove(n) {
    fs.rmSync(this.#file(n), { force: true });
  }
}
