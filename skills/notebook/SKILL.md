---
name: notebook
description: Show your notes, or update this chat with them
argument-hint: list | all | send [numbers] [instruction] | link <n> | unlink <n> | remove <n> | clear
disable-model-invocation: true
---

The user ran `/notebook $ARGUMENTS`.

The notebook plugin's hook supplies either the user's notes or a finished answer in
context, with what to do. If it did, follow that. If not, the hook did not run:
tell the user that the plugin needs Node.js 18 or later on the PATH and hooks enabled.
