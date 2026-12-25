#!/usr/bin/env node
// Entry point for the hooks. Reads the hook's JSON on stdin, may print a decision.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Store, defaultDir } from './store.mjs';

// Claude Code passes at most 10,000 characters of context per hook.
export const MAX_CONTEXT = 9500;
export const MAX_NOTE = 8000;

const USAGE = [
  '/note <text>                      save a note linked to this chat',
  '/notebook                         notes for this chat, and unlinked ones',
  '/notebook all                     notes from every chat',
  '/notebook send                    update this chat with its new notes',
  '/notebook send 2 5 [instruction]  send only these, and say what to do with them',
  '/notebook link <n> | unlink <n>   link a note to this chat, or to none',
  '/notebook remove <n>              delete a note',
  "/notebook clear                   delete this chat's sent notes",
].join('\n');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const ids = (notes) => notes.map((t) => `#${t.n}`).join(', ');

// Blocking the command answers the user without a request to Claude.
const reply = (reason) => ({
  decision: 'block',
  reason,
  hookSpecificOutput: { hookEventName: 'UserPromptExpansion', suppressOriginalPrompt: true },
});

// The terminal shows a blocked command's reason; the Claude apps replace it with a
// generic "a plugin or hook stopped this message". There, let the command through and
// have Claude repeat the answer.
export function deliver(output, entrypoint) {
  if (output?.decision !== 'block' || [undefined, '', 'cli', 'sdk-cli'].includes(entrypoint)) return output;
  const answer = output.reason.length > 9000 ? `${output.reason.slice(0, 9000)}\n(cut)` : output.reason;
  return {
    hookSpecificOutput: {
      hookEventName: 'UserPromptExpansion',
      additionalContext: [
        'The plugin has already handled this command. Reply with only the text between the markers,',
        'in a code block, unchanged. Use no tools. Do not comment on the notes, act on them or use them',
        'until the user sends them with /notebook send.',
        '<<<ANSWER',
        answer,
        'ANSWER>>>',
      ].join('\n'),
    },
  };
}

function line(note, showChat) {
  const indented = note.text.replace(/\n/g, '\n         ');
  const chat = showChat ? `  (${note.chat ? `${note.chat.project}, chat ${note.chat.id.slice(0, 8)}` : 'no chat'})` : '';
  return `${String(note.n).padStart(4)}. [${note.sent ? 'x' : ' '}] ${indented}${chat}`;
}

function context(notes, instruction) {
  const body = notes.map((t) => `--- Note #${t.n}, written ${t.created.slice(0, 10)} ---\n${t.text}`);
  return [
    'The user wrote these notes in their notebook earlier and is now sharing them with you:',
    '',
    ...body,
    '--- End of notes ---',
    '',
    instruction
      ? `What the user wants you to do with them: ${instruction}`
      : 'The user is updating you, not asking you to start work. In a few lines, say what you ' +
        'understood and how it affects this conversation, then let the user decide what to do next.',
  ].join('\n');
}

function send(store, input, rest) {
  const m = /^((?:#?\d+(?:[\s,]+|$))*)([\s\S]*)$/.exec(rest);
  const numbers = [...new Set((m[1].match(/\d+/g) ?? []).map(Number))];
  const instruction = m[2].trim();
  const all = store.list();

  const missing = numbers.filter((n) => !all.some((t) => t.n === n));
  if (missing.length) return reply(`No such note: ${missing.map((n) => `#${n}`).join(', ')}. Nothing was sent.`);

  const wanted = numbers.length
    ? all.filter((t) => numbers.includes(t.n))
    : all.filter((t) => !t.sent && t.chat?.id === input.session_id);
  if (!wanted.length) {
    return reply('This chat has no new notes. To send any other note, use its number: /notebook send <n>');
  }

  const fitting = [];
  for (const note of wanted) {
    if (context([...fitting, note], instruction).length > MAX_CONTEXT) break;
    fitting.push(note);
  }
  if (!fitting.length) return reply('The note and instruction are too long to send together. Shorten the instruction.');
  const left = wanted.slice(fitting.length);

  const sent = new Date().toISOString();
  const chat = { id: input.session_id, project: path.basename(input.cwd) };
  for (const note of fitting) store.save({ ...note, sent, chat: note.chat ?? chat });
  return {
    systemMessage:
      `Sent to this chat: ${ids(fitting)}` +
      (left.length ? `. Too long to send at once, still to send: ${ids(left)}` : ''),
    hookSpecificOutput: { hookEventName: 'UserPromptExpansion', additionalContext: context(fitting, instruction) },
  };
}

function addNote(store, input) {
  const text = (input.command_args ?? '').trim();
  if (!text) return reply(USAGE);
  if (text.length > MAX_NOTE) {
    return reply(`Not saved: the note has ${text.length} characters and the most is ${MAX_NOTE}. Split it in two.`);
  }
  const note = store.add(text, { id: input.session_id, project: path.basename(input.cwd) });
  return reply(`Saved as note #${note.n}. /notebook send updates this chat with it.`);
}

function notebook(store, input) {
  const [, verb, tail] = /^\s*(\S*)\s*([\s\S]*)$/.exec(input.command_args ?? '');
  const rest = tail.trim();
  const mine = (t) => t.chat?.id === input.session_id;
  const pick = () => store.list().find((t) => /^#?\d+$/.test(rest) && t.n === Number(rest.replace('#', '')));

  switch (verb.toLowerCase()) {
    case '':
    case 'list': {
      const all = store.list();
      const here = all.filter(mine);
      const free = all.filter((t) => !t.chat);
      const others = all.length - here.length - free.length;
      if (!all.length) return reply('The notebook is empty. Save a note with /note <text>');
      return reply(
        [
          `This chat: ${plural(here.filter((t) => !t.sent).length, 'new note')}, ${here.filter((t) => t.sent).length} sent`,
          ...here.map((t) => line(t)),
          ...(free.length ? ['Not linked to a chat:', ...free.map((t) => line(t))] : []),
          ...(others ? [`${plural(others, 'note')} in other chats: /notebook all`] : []),
        ].join('\n'),
      );
    }

    case 'all': {
      const all = store.list();
      if (!all.length) return reply('The notebook is empty. Save a note with /note <text>');
      return reply(all.map((t) => line(t, true)).join('\n'));
    }

    case 'send':
      return send(store, input, rest);

    case 'link':
    case 'unlink': {
      const note = pick();
      if (!note) return reply(`No such note: ${rest || '(missing number)'}`);
      const link = verb.toLowerCase() === 'link';
      const chat = link ? { id: input.session_id, project: path.basename(input.cwd) } : null;
      // Linking to another chat makes the note new there.
      store.save({ ...note, chat, sent: mine(note) && link ? note.sent : null });
      return reply(link ? `Note #${note.n} is linked to this chat.` : `Note #${note.n} is not linked to a chat now.`);
    }

    case 'remove': {
      const note = pick();
      if (!note) return reply(`No such note: ${rest || '(missing number)'}`);
      store.remove(note.n);
      return reply(`Deleted note #${note.n}: ${note.text}`);
    }

    case 'clear': {
      const gone = store.list().filter((t) => mine(t) && t.sent);
      gone.forEach((t) => store.remove(t.n));
      return reply(`Deleted ${plural(gone.length, 'sent note')} of this chat.`);
    }

    default:
      return reply(USAGE);
  }
}

export function handle(input, dir) {
  const store = new Store(dir);
  if (input.hook_event_name === 'UserPromptExpansion') {
    if (input.command_name === 'notebook:note') return addNote(store, input);
    if (input.command_name === 'notebook:notebook') return notebook(store, input);
  }
  if (input.hook_event_name === 'SessionStart') {
    const waiting = store.list().filter((t) => !t.sent && t.chat?.id === input.session_id).length;
    if (waiting) return { systemMessage: `Notebook: ${plural(waiting, 'new note')} for this chat. /notebook to read, /notebook send to share.` };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  let output;
  try {
    output = handle(input, defaultDir());
  } catch (err) {
    // Say so rather than let the note reach Claude or vanish.
    if (input.hook_event_name === 'UserPromptExpansion') output = reply(`The notebook failed, nothing was done: ${err.message}`);
  }
  output = deliver(output, process.env.CLAUDE_CODE_ENTRYPOINT);
  if (output) process.stdout.write(JSON.stringify(output));
}
