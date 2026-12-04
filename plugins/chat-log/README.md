# Chat log

Read whispers and reply with one click.

## Do this
1. Play. Whispers, party and guild chat show on the **Chat log** page. {{show:chat-convo-list}}
2. Click a reply button. The text goes to the clipboard.
3. In the game, press Enter, then Ctrl+V, then Enter. Or press {{key:chat-log/toggle}} to show the panel.

## Hotkeys
{{hotkeys:chat-log}}

## More details
Keep track of whispers, party chat and guild chat, and reply with one click. The tool reads chat lines from the game's `Client.txt`. Every button and hotkey only puts text on the clipboard. You send it in the game yourself: Enter, Ctrl+V, Enter. The tool never types in the game.

- **Chat log page:** conversations on the left (whisper partners one by one, party and guild as one each), the lines on the right. Point at a line for its actions: copy the message, **Reply** (copies `@Name ` for a whisper, `%` for party, `&` for guild), copy the name, **Invite**, **Kick** and **Trade with**.
- **Quick replies:** under the reply box, they copy at once with the conversation's prefix. You can keep up to 12 and **Reset** brings back the defaults.
- **Custom messages:** lines you send often, with a channel (Party, Guild, Local or Last whisper) and an optional hotkey. You can keep up to 12. A hotkey works while the game has focus and shows a short note.
- **Panel:** {{key:chat-log/toggle}} shows the 12 newest conversations over the game. Each copy closes the panel and gives focus back to the game. {{key:chat-log/reply-last}} copies a reply to the last whisper.
- **Reading:** the tool reads only new `Client.txt` lines while the app runs, in the English client format. Whispers are always kept.
- **Settings:** which channels to keep (party and guild on, local, global and trade off), messages to keep (2000) and show a note over the game (on). Local chat also catches lines that game characters say.
