# Claude Notebook

[Italiano](README.it.md)

A notebook beside your Claude Code chats. Write down an idea the moment you have it,
without interrupting the conversation. Later, decide when to update the chat with it.
No documents to attach or paste.

This is an independent project, not made by Anthropic.

## Install

You need Claude Code and Node.js 18 or later.

```
/plugin marketplace add colin12cattaneo-debug/claude-notebook
/plugin install notebook@notebook
```

## Use

```
/note Idea: export the report as CSV too
/note Ask about the login timeout
/notebook send
```

In the terminal, Claude does not see a note until you send it, and only
`/notebook send` makes a request to Claude.

The Claude apps hide a plugin's own answers, so there Claude repeats them. Each command
then makes a small request, and Claude sees the note but is told not to use it until
you send it.

| Command | What it does |
| :- | :- |
| `/note <text>` | Save a note linked to this chat; it can span several lines |
| `/notebook` | Show this chat's notes, and those linked to no chat |
| `/notebook all` | Show the notes of every chat |
| `/notebook send` | Update this chat with its new notes |
| `/notebook send <instruction>` | The same, and say what to do with them |
| `/notebook send 2 5 [instruction]` | Send only these notes, from any chat |
| `/notebook link <n>` / `unlink <n>` | Link a note to this chat, or to none |
| `/notebook remove <n>` | Delete a note |
| `/notebook clear` | Delete the notes this chat has already sent |

Without an instruction, Claude is asked to say what it understood and wait for you.

## Good to know

- In the terminal, Claude Code shows the plugin's answers under a line saying the operation was
  "blocked by hook". That is expected: it is how a note is kept from Claude.
- A note written while Claude is working is saved when that turn ends.
- `/clear` starts a new chat. Earlier notes stay in `/notebook all`.
- Notes are plain files in `~/.claude/notebook` on your computer, shared by all your
  projects. Set `CLAUDE_NOTEBOOK_DIR` to keep them elsewhere. They are not encrypted,
  so do not store passwords in them.
- In cloud sessions the files last only as long as the session's machine.
- A note can have up to 8,000 characters. Notes that do not fit in one send stay new.

## Development

```
npm test
claude plugin validate .
claude --plugin-dir .
```

MIT license.
