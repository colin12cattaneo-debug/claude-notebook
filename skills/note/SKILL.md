---
name: note
description: Save a note for later without telling Claude
argument-hint: <text>
disable-model-invocation: true
---

The user wanted to save a note, but the notebook plugin's hook did not run, so
nothing was saved. Do not act on the note. Tell the user it was not saved, and that
the plugin needs Node.js 18 or later on the PATH and hooks enabled. The note was:

$ARGUMENTS
