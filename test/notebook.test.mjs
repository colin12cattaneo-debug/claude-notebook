import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deliver, handle, MAX_CONTEXT, MAX_NOTE } from '../scripts/hook.mjs';
import { Store } from '../scripts/store.mjs';

const script = fileURLToPath(new URL('../scripts/hook.mjs', import.meta.url));
let dir;
beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notebook-'))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const run = (name, command_args, session_id = 'chat-A') =>
  handle({ hook_event_name: 'UserPromptExpansion', command_name: `notebook:${name}`, command_args, session_id, cwd: '/work/app' }, dir);
const note = (text, s) => run('note', text, s);
const book = (args, s) => run('notebook', args, s);
const shared = (out) => out.hookSpecificOutput.additionalContext;

test('a note is saved and kept from Claude until it is sent, once', () => {
  const text = 'idea "$(x)" `y`\n\nsecond line, perché no';
  const out = note(text);
  assert.equal(out.decision, 'block');
  assert.equal(shared(out), undefined);
  const sent = book('send');
  assert.equal(sent.decision, undefined);
  assert.ok(shared(sent).includes(text));
  assert.match(shared(sent), /not asking you to start work/);
  assert.match(book('send').reason, /no new notes/);
});

test('each chat sends its own notes; any note can be sent by number', () => {
  note('for A');
  note('for B', 'chat-B');
  const a = shared(book('send'));
  assert.ok(a.includes('for A') && !a.includes('for B'));
  const both = book('send 1, #2 build the first', 'chat-A');
  assert.ok(shared(both).includes('for A') && shared(both).includes('for B'));
  assert.match(shared(both), /do with them: build the first/);
});

test('an unknown number sends nothing', () => {
  note('one');
  assert.match(book('send 1 9').reason, /#9\. Nothing was sent/);
  assert.match(book('').reason, /1 new note, 0 sent/);
});

test('an instruction without numbers applies to the new notes', () => {
  note('one');
  assert.match(shared(book('send compare 2 options')), /do with them: compare 2 options/);
});

test('notes over the context limit are left for the next send', () => {
  assert.match(note('x'.repeat(MAX_NOTE + 1)).reason, /Not saved/);
  note('a'.repeat(MAX_NOTE));
  note('b'.repeat(MAX_NOTE));
  const first = book('send');
  assert.ok(shared(first).length <= MAX_CONTEXT);
  assert.match(first.systemMessage, /still to send: #2/);
  assert.ok(shared(book('send')).includes('bbb'));
  note('c');
  assert.match(book(`send 3 ${'z'.repeat(MAX_CONTEXT)}`).reason, /too long/);
});

test('link, unlink, list, all', () => {
  note('one');
  book('send');
  assert.match(book('', 'chat-B').reason, /1 note in other chats/);
  book('link 1', 'chat-B');
  assert.match(book('', 'chat-B').reason, /1 new note/);
  book('unlink 1');
  assert.match(book('').reason, /Not linked to a chat:\n {3}1\. \[ \] one/);
  assert.match(book('all').reason, /no chat/);
  assert.match(book('link').reason, /No such note/);
});

test('clear deletes only sent notes of this chat', () => {
  note('sent');
  note('other', 'chat-B');
  book('send');
  book('send', 'chat-B');
  note('new');
  assert.match(book('clear').reason, /1 sent note /);
  assert.deepEqual(new Store(dir).list().map((t) => t.text), ['other', 'new']);
  assert.match(book('remove 2').reason, /Deleted note #2: other/);
});

test('reopening a chat mentions its new notes', () => {
  const start = (session_id) => handle({ hook_event_name: 'SessionStart', session_id }, dir);
  assert.equal(start('chat-A'), undefined);
  note('one');
  assert.match(start('chat-A').systemMessage, /1 new note for this chat/);
  assert.equal(start('chat-B'), undefined);
});

test('a damaged file does not hide the other notes', () => {
  note('one');
  fs.writeFileSync(path.join(dir, '2.json'), '{');
  assert.match(note('two').reason, /#3/);
  assert.equal(new Store(dir).list().length, 2);
});

const input = (text) =>
  JSON.stringify({ hook_event_name: 'UserPromptExpansion', command_name: 'notebook:note', command_args: text, session_id: 'A', cwd: '/w' });

test('notes written at the same time by many processes are all kept', async () => {
  await Promise.all(
    Array.from({ length: 12 }, (_, i) => new Promise((resolve) => {
      const p = spawn(process.execPath, [script], { env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_NOTEBOOK_DIR: dir } });
      p.on('close', resolve);
      p.stdin.end(input(`n${i}`));
    })),
  );
  assert.equal(new Set(new Store(dir).list().map((t) => t.text)).size, 12);
});

test('a write error is reported and the note does not reach Claude', () => {
  const blocked = path.join(dir, 'file');
  fs.writeFileSync(blocked, '');
  const p = spawnSync(process.execPath, [script], { input: input('x'), env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_NOTEBOOK_DIR: blocked }, encoding: 'utf8' });
  const out = JSON.parse(p.stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /nothing was done/);
});

test('in the Claude apps the answer goes through Claude, in the terminal it does not', () => {
  const out = note('one');
  for (const e of [undefined, 'cli', 'sdk-cli']) assert.equal(deliver(out, e), out);
  const relayed = deliver(out, 'claude-desktop');
  assert.equal(relayed.decision, undefined);
  assert.match(shared(relayed), /Saved as note #1/);
  assert.equal(deliver(undefined, 'claude-desktop'), undefined);
});
