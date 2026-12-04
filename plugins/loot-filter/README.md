# Loot filter

Edit your loot filter without risk.

## Do this
1. Open **Loot filter** and pick a base filter. {{show:loot-filter-file}}
2. Change the look of a rule, or move bases between tiers.
3. Press **Review and write**. The app writes its own copy. Your filter stays safe.

## Hotkeys
{{hotkeys:loot-filter}}

## More details
Edit the styles and ranges of a loot filter, override single bases, and move bases between tiers from league prices. The tool never changes your own filter files. It writes a separate managed filter next to them, only after you review the line changes and confirm.

- **Folder:** the tool finds the game's folder in Documents. To use another folder, set **Filter folder** in Settings.
- **Base filter and profiles:** pick a base filter. A profile holds your edits and writes its own managed file, such as `<base name> (DivBelt).filter`. **Back to base filter** removes every edit of the profile. Edits follow their rule when the base filter changes, and the page counts edits that no longer find a rule.
- **Rules:** pick a category, then a rule. Edit its ranges and its style: Show, Minimal or Hide, colors, font size, alert sound, minimap icon and beam. The replay button puts the rule back as the base filter has it. The palette button styles the whole category, and a rule's own edit wins.
- **Alert sounds:** the play button plays the sound at the chosen volume. The 16 built-in sounds are read from your own game install, and the tool keeps no copy of the game's audio. The game does not load a filter when a `CustomAlertSound` file is missing, so fix that before you write.
- **Base overrides:** find a base and set Show, Minimal or Hide and a style. The override applies to that base only.
- **Automatic tiers:** pick the currency, type a minimum price for each tier and press **Preview moves**. Each priced base moves to the highest tier whose minimum it reaches. Tick the moves you want to add them to the profile.
- **Review and write:** shows the line changes. **Write filter** writes only a managed file. If the profile or the file changed after the review, review again. In the game, pick the managed filter in Options, Game, Item filter.
- **Filter rule panel:** the hotkey over an item shows which rule catches it. The eye buttons always show or hide that base. The change applies after you write.
- **Settings:** filter folder (the game's folder) and price currency (divine orbs).
