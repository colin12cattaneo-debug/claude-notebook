# Claude Notebook

[English](README.md)

Un blocco note accanto alle tue chat di Claude Code. Scrivi un'idea appena ti viene,
senza interrompere la conversazione, e decidi dopo quando aggiornare la chat.
Nessun documento da allegare o incollare.

È un progetto indipendente, non realizzato da Anthropic.

## Installazione

Servono Claude Code e Node.js 18 o successivo.

```
/plugin marketplace add colin12cattaneo-debug/claude-notebook
/plugin install notebook@notebook
```

## Uso

```
/note Idea: esportare il report anche in CSV
/note Chiedere del timeout del login
/notebook send
```

Nel terminale Claude non vede un appunto finché non lo invii, e solo `/notebook send`
invia una richiesta a Claude.

Le app di Claude nascondono le risposte dei plugin, quindi lì le ripete Claude. Ogni
comando invia allora una piccola richiesta, e Claude vede l'appunto ma riceve
l'istruzione di non usarlo finché non lo invii.

| Comando | Cosa fa |
| :- | :- |
| `/note <testo>` | Salva un appunto collegato a questa chat, anche su più righe |
| `/notebook` | Mostra gli appunti di questa chat e quelli senza chat |
| `/notebook all` | Mostra gli appunti di tutte le chat |
| `/notebook send` | Aggiorna questa chat con i suoi nuovi appunti |
| `/notebook send <istruzione>` | Come sopra, dicendo anche cosa farne |
| `/notebook send 2 5 [istruzione]` | Invia solo questi appunti, di qualsiasi chat |
| `/notebook link <n>` / `unlink <n>` | Collega un appunto a questa chat, o a nessuna |
| `/notebook remove <n>` | Elimina un appunto |
| `/notebook clear` | Elimina gli appunti già inviati di questa chat |

Senza istruzioni, a Claude viene chiesto di dire cosa ha capito e aspettarti.

## Da sapere

- Nel terminale Claude Code mostra le risposte del plugin sotto la scritta "blocked by hook".
  È normale: è il modo in cui l'appunto non arriva a Claude.
- Un appunto scritto mentre Claude lavora viene salvato alla fine del turno.
- `/clear` apre una nuova chat. Gli appunti precedenti restano in `/notebook all`.
- Gli appunti sono file in `~/.claude/notebook` sul tuo computer, comuni a tutti i
  progetti. Per cambiare cartella imposta `CLAUDE_NOTEBOOK_DIR`. Non sono cifrati:
  non scriverci password.
- Nelle sessioni cloud i file durano quanto la macchina della sessione.
- Un appunto può avere fino a 8.000 caratteri. Quelli che non entrano in un invio
  restano nuovi.

Licenza MIT.
