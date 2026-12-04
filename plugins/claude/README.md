# Claude

Let Claude work with your builds, prices and game.

## Do this
1. Open the **Claude** page and turn on **Claude access**. {{show:claude-enabled}}
2. Copy the setup line and run it in your terminal. {{show:claude-setup}}
3. In the game, press {{key:claude/ask}}, ask a question and read the answer in the panel.

## Hotkeys
{{hotkeys:claude}}

## More details
Let Claude Desktop or Claude Code work with DivBelt. Claude can read your builds, run Path of Building numbers, price items you paste, look up prices, write notes and follow what happens in the game. Claude never acts in the game.

- **Turn it on:** open **Claude** in the tool list. **Let Claude use DivBelt** is off at first, and Claude sees no DivBelt tools while it is off. **Read only** access lets Claude read your data. **Read and change** also lets it edit builds, import builds, write notes and show pages or panels.
- **Set up:** do one of these once. For Claude Code, run the `claude mcp add` line from the **Set up** card. For Claude Desktop, press **Add to Claude Desktop** and press **Install** in its window. Or edit the Claude Desktop config by hand. When Claude needs DivBelt and it is not running, DivBelt starts in the tray.
- **Ask Claude over the game:** press **Alt+Q** in the game, type the question or speak it with a dictation app, and press Enter. The answer shows in the Claude panel after about 5 seconds.
- **Who answers:** by default DivBelt starts Claude Code in the background for each question, with the DivBelt tools only. It uses your Claude Code sign-in, so no API key is needed. To watch Claude work instead, run `/mcp__divbelt__listen` in a Claude Code session. **Model** picks Claude Code's default, Haiku, Sonnet or Opus. Haiku is the fastest and costs the least.
- **Follow-up questions:** the next question continues the last conversation. **Ctrl+N** starts a new one. A conversation ends after 5 minutes without a question or after 10 questions.
- **Without the game:** turn on **Debug mode** in Settings, General, then press **Alt+Q** in any window.
- **What Claude can do:** each tool has a switch on the page, so turn off any tool Claude should not use. A tool marked **Change** needs **Read and change**. Tools cover app status, overlay panels, Path of Building, prices, notes, the chat log, search presets, campaign progress and the loot filter. A loot filter file changes only when you write it on the Loot filter page. Path of Building numbers need live calculation set up.
- **Activity:** lists every call Claude made since DivBelt started, with its arguments and answer. Search it by text.
- **Safety:** no Claude tool can press a key, click, copy or paste in the game. Claude cannot read the clipboard, the screen or your Path of Exile account. It can write one chat reply to the clipboard, and only while **Let Claude copy chat replies** is on. Text from other people comes to Claude marked as data. The connection works on this computer only, with a token that changes each time DivBelt starts.
- **Settings:** let Claude use DivBelt (off), access (read only), start Claude Code for each question (on), even while a session listens (off), model (Claude Code default) and let Claude copy chat replies (off).
