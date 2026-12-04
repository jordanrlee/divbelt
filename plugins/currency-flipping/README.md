# Currency flipping

Find currency that trades at different rates.

## Do this
1. Open **Currency flipping** and wait for the rates.
2. Read the list. A high spread with high volume is the best.
3. Click a row to see the trade and its price history.

## More details
The tool finds exchange items that trade at different rates in different markets. It shows the spread after costs, the daily volume, the trend and a liquidity rating. It has an app page and a watchlist panel over the game.

- **Data:** all data comes from poe.ninja's public exchange API for your league. The rates are hourly snapshots, so they lag the live exchange. Requests go one at a time, at least 1.5 seconds apart. A manual refresh within 5 minutes of the last fetch uses the cache.
- **Net spread:** the gap between the highest and the lowest market value of an item, after the cost per trade. A flip has three trades: buy the item, sell it and change the proceeds back.
- **Liquidity:** a rating from the daily volume of the thinner market. High is about 250 divine orbs a day or more. The default filter hides thin rows.
- **Check chip:** a gross spread above 50% shows a "Check" chip instead of the spread. The two markets were probably sampled at different times, so the spread is likely not real.
- **Page:** filter and sort the opportunities. Open an item to see its markets, a rate and volume chart for 7, 30 or 90 days, and a round trip that follows a typed amount through the three trades. The check button loads the markets of the first 20 unchecked rows.
- **Watchlist:** the star adds an item, up to 30. It shows the price change, the net spread and the change since added.
- **Panel:** shows the watchlist. It has no default hotkey, so set one in Settings, Hotkeys.
- **Settings:** update the rates (every hour), hide items traded less than (1 divine a day), cost per trade (1%) and categories.
