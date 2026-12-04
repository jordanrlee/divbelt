# Quick upgrade

Find better items on the trade site in one press.

## Do this
1. Open **Quick upgrade** and pick a profile of the stats you want. {{show:profiles-card}}
2. In the game, point at an item and press {{key:quick-upgrade/find}}.
3. Press **Open search**. The trade site shows better items.

## Hotkeys
{{hotkeys:quick-upgrade}}

## More details
Hover an item in the game and press the hotkey. The tool builds one weighted trade search for better items in the same slot. You see the search first, and one confirm opens it on the trade site in your browser.

- **Flow:** the hotkey reads the hovered item. The panel lists the profiles on the left and the search on the right: the weighted stats, the item's score, the minimum score and the filters. **Open search** opens it once. A new search needs a new hotkey press.
- **Why the browser runs it:** the trade API refuses a weighted search from a client that is not logged in, and the app has no trade login. The trade site runs the search with your own login.
- **Weighted search:** the score is the sum of each stat value times its weight. The minimum is the item's own score times the minimum score setting (105% by default). Results sort by price, cheapest first. At most 35 stat filters fit in one search, and the summary says how many lighter stats were left out.
- **Items:** weapons, armour, jewellery and jewels work. Other items get a plain message.
- **Profiles:** ten ship with the app, such as Balanced, Caster, Physical attack and Defence and tank. **Auto** picks one from the active build's main skill. **From build** reads the item the build wears in the same slot and weighs each stat so the worn item scores 100 per stat.
- **Quick upgrade page:** edit a profile's weights, add or remove stats, duplicate, reset or remove a profile. **Restore default profiles** brings back the shipped ones and keeps yours. The last search shows with **Open on trade site**.
