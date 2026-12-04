# Campaign

See where you are in the campaign and what to do next.

## Do this
1. Open the **Campaign** page and pick your character.
2. Play. The app reads the game log, so it knows your zone.
3. Press {{key:campaign/toggle}} to show the steps of your zone over the game.

## Hotkeys
{{hotkeys:campaign}}

## More details
Shows where you are in the campaign, what the zone holds, the extras worth a detour and where to go next. The tool follows zone changes and level-ups in `Client.txt` and keeps progress for each character.

- **Route:** Acts 1 to 4 and Interludes 1 to 3, in order. Zone names, area levels, towns, waypoints and boss fights come from game data. Areas whose place is uncertain show "Not a campaign zone".
- **Extras:** things the story does not lead you to: every +Spirit source, passive point sources, permanent resistances, side bosses, Ascendancy trials and secrets. Each says what it gives, how to get it and whether it is optional. The list matches game version 0.5. Mark an extra done in the panel or on the page. You mark it yourself, because the tool does not see rewards.
- **Progress:** each zone you enter counts as visited. The first level-up line in `Client.txt` names your character. Each character keeps its own progress. **Reset** clears the picked progress.
- **Panel:** shows the act, zone, area level and your level. A warning shows when the area is above your level by the warning gap or more (not in towns). Then come the zone's extras, its steps and the next zone to go to. Only the close button and the done marks take clicks.
- **Campaign page:** the route, the extras by kind and the steps of a picked zone. **Yours** holds your own steps, up to 30 per zone.
- **Known limit:** in a party, the game may write level-up lines for other players, and these switch the progress to that name.
- **Settings:** language (English) and warn when the area is this many levels above you (5).
