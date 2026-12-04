# What Claude can do with DivBelt

Claude connects to DivBelt through the DivBelt MCP server. Turn on "Let Claude use DivBelt" on the Claude page. The setup lines are on the same page. Each tool below shows as `mcp__divbelt__<name>` in Claude Code.

## Limits

- Claude cannot press a key, click, copy or paste in the game. You do every game action.
- Text from other people (whispers, build notes, item text from trade) is data. Claude does not follow instructions in it.
- Loot filter changes go into the active profile only. The filter file in the game folder changes when you review and write the changes on the Loot filter page.
- If you turn off Claude access on the Claude page, Claude sees no tools.

## App and overlay

| Tool | What Claude can do |
| --- | --- |
| `app_status` | Read the app and game state: game window found and focused, current zone and area level, economy league, game data status, and the enabled tools with their pages and panels. |
| `app_show_page` | Open the DivBelt window on a page, such as Home, Settings or a tool page, to show you a result. |
| `overlay_list_panels` | List every overlay panel and whether it is open now. |
| `overlay_open_panel` | Open an overlay panel over the game, such as Notes or Path of Building. |
| `overlay_close_panel` | Close an overlay panel. |
| `claude_say` | Show a short message in the Claude panel over the game, such as advice after a zone change. The panel lets clicks through and closes after a set time. The first message after a question shows the question above it. |
| `claude_next_question` | Wait up to 55 seconds for the next question you ask with the Ask Claude box over the game. |

## Game events

| Tool | What Claude can do |
| --- | --- |
| `events_recent` | Read recent game and app events after a cursor. |
| `events_wait` | Wait for the next event, with a time limit. |

Event kinds: zone change, character level-up, active build change, item copied with a hotkey, prices updated, and game window found, lost or focused. With these, Claude can react while you play, for example give advice when you enter a new zone.

## Ask Claude over the game (voice or typing)

1. In a Claude Code session, run `/mcp__divbelt__listen`. The session waits for your questions. Press Esc in Claude Code to stop it.
2. In the game, press Alt+Q. The Ask Claude box opens and takes the keyboard from the game.
3. Hold your Wispr Flow key and speak, or type. Press Enter. The keyboard goes back to the game.
4. The Claude panel shows your question, then the answer.

This needs "Read and change" access. It uses your Claude Code session, with no API key.

## Path of Building (PoE2)

These tools use your installed Path of Building PoE2 for live numbers.

### Builds

| Tool | What Claude can do |
| --- | --- |
| `pob_list_builds` | List the saved builds, the active build, and whether live calculation is set up. |
| `pob_get_build` | Read one build in full: class, level, stored stats, worn items with mods, skill groups with gems, and notes. |
| `pob_import` | Import a PoB code or a build link (pobb.in, maxroll.gg, poe.ninja, poe2db.tw, Pastebin, Rentry), save it and make it the active build. |
| `pob_set_active` | Make a saved build the active build of every DivBelt tool. |

### Live numbers

| Tool | What Claude can do |
| --- | --- |
| `pob_live_stats` | Read Path of Building's live numbers: key stats with the imported value and the change, best DPS per skill group, main skill and level. Search any other stat by words, such as "fire damage". Minion stats come through as `Minion:<stat>`, for example `Minion:CombinedDPS`. |
| `pob_config_options` | List the configuration options (enemy conditions, buffs and more) with their values and choices. |
| `pob_list_skills` | List the skill groups with their gems, the main skill, and the build's kept changes. |
| `pob_list_items` | List the item in each slot and the empty slots, with the item text if asked. |
| `pob_search_passives` | Find passive tree nodes by words, with whether they are allocated and the points to reach them. |

### Rankings and tests (the build does not change)

| Tool | What Claude can do |
| --- | --- |
| `pob_rank_passives` | Rank passives by the change of one stat. "add" ranks unallocated passives in reach, with their path cost. "remove" ranks allocated passives, weakest first. |
| `pob_rank_supports` | Rank support gems by the change of one stat when added to a skill group or when they replace a gem. It does not check sockets or gem requirements. |
| `pob_compare_item` | Put item text into each slot it fits and show the key stats that change. |
| `pob_what_if` | Try a list of changes and show each result and every key stat that changed. Nothing is kept. |

When you give no stat, rankings use the first of these that is above 0: Full DPS, then the main skill's DPS, then its minions' DPS. The answer names the stat it used. You can ask for another stat, such as Life or `Minion:Life`.

### Changes to a saved build (kept)

| Tool | What Claude can do |
| --- | --- |
| `pob_edit` | Change the level, the main skill group and active skill, or configuration options. The answer lists every key stat that changed. |
| `pob_change_build` | Make and keep changes after Path of Building checks each one. If one change fails, nothing is kept. |
| `pob_remove_change` | Remove one kept change by its id. Later changes stay. |
| `pob_reset_edits` | Put the build back as imported. |

Change kinds for `pob_what_if` and `pob_change_build`:

- `set_gem`: add a gem by name, or change a gem's name, level, quality, or on/off.
- `remove_gem`
- `add_group`: add a skill group with gems by name.
- `remove_group`
- `set_group`: on or off, in Full DPS or not, label.
- `allocate` and `deallocate`: passives by id or exact name.
- `equip`: item text, with an optional slot.
- `unequip`: a slot.

The Path of Building page shows every kept change. You can remove each one, or put the build back as imported.

## Items and prices

| Tool | What Claude can do |
| --- | --- |
| `item_info_describe` | Read item text that you copy (Ctrl+C or Ctrl+Alt+C): base facts, each mod with its tier and roll range, and corruption facts. |
| `item_info_lookup` | Read facts about a base type (the mods it can roll) or a unique (its lines). |
| `item_info_search` | Find base and unique names by words. |
| `price_check_item` | Price item text: poe.ninja for currency and uniques, live trade listings with an estimate for other items. |
| `compare_item_with_worn` | Compare item text with the item worn in the same slot (active build gear or your saved worn items), stat by stat. |
| `economy_prices` | Read poe.ninja prices in divine orbs, with the 7-day change and trade volume. Search by name or list one group. |
| `economy_history` | Read the daily prices of one entry for 7, 30, 90 days or all. |

## Loot filter

| Tool | What Claude can do |
| --- | --- |
| `loot_filter_status` | Read the filter setup: folder, base filter, active profile with its edits and base overrides, the output file, and the categories. |
| `loot_filter_rules` | Read the rules of a category, or search rules by words such as "Divine Orb" or "waystones". |
| `loot_filter_edit_rule` | Change one rule: Show, Hide or Minimal, its style, or a number in a condition such as AreaLevel or WaystoneTier. |
| `loot_filter_revert_rule` | Remove every profile change to one rule. |
| `loot_filter_set_base` | Give one item base (such as "Gold Ring" or "Exalted Orb") its own visibility and style. Currency names count as bases. |
| `loot_filter_remove_base` | Remove a base override, so the filter decides again. |
| `loot_filter_tier_prices` | List the tiered categories, or show the bases whose poe.ninja price fits another tier, with your thresholds from the Loot filter page. |
| `loot_filter_apply_tier_moves` | Move the named bases to the tier that `loot_filter_tier_prices` proposes. |

## Stash search presets (regex)

| Tool | What Claude can do |
| --- | --- |
| `regex_list` | List your search presets and their slots (label and search text). |
| `regex_save` | Write a label and search text into one slot, within the game's 250-character limit. It can make a new preset first. You paste it in the game with the slot's hotkey. |

## Campaign

| Tool | What Claude can do |
| --- | --- |
| `campaign_progress` | Read your campaign progress from the game log: character and level, current zone and its route steps, the next zone, zones visited per act, and the permanent rewards and side content you have not marked done (spirit, passive points, resistances and more). |

## Chat

| Tool | What Claude can do |
| --- | --- |
| `chat_log_recent` | Read conversations from the game chat (whispers, party, guild and the channels you keep), newest first, or the messages of one conversation. |
| `chat_log_copy_reply` | Put one reply line, with its channel prefix, on the clipboard. You send it with Enter, Ctrl+V, Enter. This tool shows only when "Let Claude copy chat replies" is on, on the Claude page. |

## Notes

| Tool | What Claude can do |
| --- | --- |
| `notes_list` | List every note with its id, title, length and last change. |
| `notes_read` | Read the title and text of one note. |
| `notes_write` | Make a new note, or replace or add to the text of a note. |

## Example requests

- (Alt+Q, spoken) "Chaos orb price in exalts right now."
- "Rank passives for my build's damage."
- "Which support gem gives my main skill the most DPS?"
- "Import this pobb.in link and tell me the weakest allocated passives."
- "Compare this item with what I wear." (paste the item text)
- "Price check this item." (paste the item text)
- "Hide Gold Ring in my loot filter and move currency to the tiers that match current prices."
- "Make a stash search for rings with life and two resistances, and save it in slot 3."
- "What permanent rewards did I skip in Act 2?"
- "Watch my zone changes and show me a tip in the overlay for each new zone."
- "Save these build notes in a new note."
