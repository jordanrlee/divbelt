# Fair-play checklist

Every tool is checked against Grinding Gear Games' third-party tool rules before it ships. The rules in short:

- One game action per key press. No macros, no repeated or timed input.
- No reading or changing game memory. No injection. No packet inspection.
- Allowed: the clipboard, `Client.txt`, screen capture, and public websites and APIs.

## Per tool

| Tool | Input it sends to the game | Decision |
|---|---|---|
| Price check | One Ctrl+C (or Ctrl+Alt+C) per hotkey press, to copy the hovered item | Allowed |
| Item info | One Ctrl+Alt+C per hotkey press, to copy the hovered item | Allowed |
| Trade links (save from item) | One Ctrl+C per hotkey press, to copy the hovered item | Allowed |
| Inventory value | One Ctrl+C per press of the add hotkey, to copy the hovered item. A press while a copy runs is ignored. No mouse movement and no automatic scanning. Stash tabs are read through GGG's OAuth API, read-only, only when the user presses Add tabs | Allowed |
| Stash overlay | None. Draws a grid the user fits by hand and never reads the screen | Allowed |
| Instilling | None. Counts and recipes are entered by hand; reads public game data and economy prices | Allowed |
| Regex presets | One paste per press of a slot hotkey or the panel Apply button: Ctrl+F to focus the search box, then Ctrl+V. Both are client-side UI keys that make one search. A press while a paste runs is ignored | Allowed |
| Loot filter | One Ctrl+C per press of the lookup hotkey, to copy the hovered item. Writes only its own managed .filter file, after the user reviews the changes | Allowed |
| Augments | One Ctrl+C per press of the capture hotkey, to copy the hovered item. The paste button reads only the clipboard | Allowed |
| Crafting (hover odds) | One Ctrl+Alt+C per hotkey press, to copy the hovered item. The simulator and the calculator send nothing | Allowed |
| Compare item | One Ctrl+C per press of the compare or the save hotkey, to copy the hovered item. Reads the active build and saved items only | Allowed |
| Quick upgrade | One Ctrl+C per hotkey press, to copy the hovered item. One browser link per press of Open search, never repeated by itself; the trade site runs the search with the user's login. No trade API request | Allowed |
| Community crafts | None. The replay panel only shows text; each press of the next or back hotkey changes the shown step by one. Crafts are local files; no server is called | Allowed |
| Notes, whiteboard, campaign, timer, keyboard layout, selection wheel, economy | None | Allowed |
| Help | None. Shows bundled guides and the app's hotkey list, and opens https links in the browser | Allowed |
| Ascendancy picker | None. Reads public poe.ninja character data and opens poe.ninja links in the browser | Allowed |
| Path of Building | None. Reads pasted codes, the clipboard and public build links. The optional local calculation runs the installed Path of Building on a build file and never touches the game | Allowed |
| Build import | None. Reads the signed-in account's characters from the Path of Exile API (read-only), pasted JSON and public poe.ninja character lists, and opens poe.ninja links in the browser | Allowed |
| Heatmap | None. Reads the public poe.ninja league list and opens poe.ninja builds pages in the browser | Allowed |
| Passive tree | None. Reads GGG's public passive tree export; plans stay in the app | Allowed |
| Currency flipping | None. Reads public poe.ninja exchange data; results are shown only | Allowed |
| Appearance | None. Changes only how the app window and overlay panels look; reads no game data and calls no server | Allowed |
| Screen reading (Well of Souls, ritual, rune rewards) | None. Results are shown only and never turned into input | Allowed |
| Chat log | None. Reads chat lines from `Client.txt`. Each button press or hotkey press writes one line of text to the clipboard (a reply, a custom message, or a `/invite`, `/kick` or `/tradewith` command). The player sends it with Enter, Ctrl+V, Enter. The app never pastes, types or presses Enter in the game, and never acts when a message arrives | Allowed |
| Claude | None. No Claude tool sends input to the game; the app refuses game input, the screen, dialogs and the account inside a tool call. With "Let Claude copy chat replies" on (off by default), the chat reply tool writes one line to the clipboard per call; the player sends it with Enter, Ctrl+V, Enter, as with the chat log buttons. Claude never reads the clipboard | Allowed |
| Chat macros | Would send chat commands | Not built |
| Scroll click, Ctrl+scroll clicking | Turns scroll events into repeated clicks | Not built |
| Stash base-search macro | Sends a sequence of inputs | Not built |
| Automatic whispers or hideout travel | Would act in the game without a press each | Not built |

## How the app enforces it

- Each hotkey press triggers at most one copy or paste. A second press while a copy runs reuses the running copy (`ItemCapture`), so one press never sends two.
- The app never reads the game's memory. The only game files it reads are `Client.txt` and the clipboard text the game writes.
- Overlay windows never take input on the game's behalf. Clicks on a panel go to the panel only.
