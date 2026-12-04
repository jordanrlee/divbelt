# @divbelt/crafting

A pure, deterministic crafting rules engine. No Node or DOM use; it runs in the main process, the renderer or a worker.

## Data
- `CraftData.fromGameData(gameData, { overrides })` reads mods and bases from `@divbelt/data`. It keeps prefixes and suffixes of the `item` and `desecrated` domains and craftable equipment bases.
- Spawn weight: an override (`overrides`), else the bundled community table, else RePoE (the first spawn-weight tag the base has decides). A mod RePoE does not let roll on the base stays at 0. Odds that use table or override weights are marked `estimate`; `weights: null` turns the table off.
- Bundled data (`data/`, built by `scripts/build-data.mjs` from poe2db.tw dumps and a RePoE cache): `weights.json` holds a default weight per RePoE mod id and per class (`Item Class` or `Item Class|defence_tag`) the weights that differ and the RePoE mods with no row; `essences.json` maps each essence to its mods per class; `report.json` lists unmapped and ambiguous rows (both empty) and the RePoE mods with no row. `CraftData.weightReport()` lists table ids the loaded game data does not have.
- Essences: `CraftData.essences(base)` gives the essences for a base; the game data spawn tags pick the fitting mod when a class lists several.
- Tiers: mods of one family (side, type and text template) on a base, best mod level first.

## Item state
`ItemState` is plain JSON: base name, item level, rarity, mods (`modId`, side, values per slot, `fractured`, `desecrated`, `hidden` for an unrevealed desecrated mod), corrupted, quality. `newItem`, `fromText` (item text copied from the game) and `viewItem` (rendered lines, tiers, slot counts) build and show it.

## Actions
- `CURRENCIES` and `OMENS` in `catalog.ts` are data: requirements, the action kind, minimum mod level, bone part and tier, and an `uncertain` note where a rule is not game data.
- `resolveEffect` turns an `ActionInput` (action id, omen ids, essence name) into an `Effect` (remove, rarity, fixed mod, adds with forced sides, desecrate, fracture, reroll, reveal) or reasons.
- `actionOdds(data, state, input, targets)` gives exact chances for one use: chance per added mod, per removed and fractured mod, expected new mods per side, reveal offers, and target chances. Adds are drawn in order with weight / total weight, merging branches that share groups, side counts and target bits. A pick can split into parts with shares: a reveal draws its first option from the desecrated pool and each later one from it with 1/6, else from the base pool.
- `applyAction`, `revealOptions` and `chooseReveal` change an item with a seeded `Rng`.
- `simulatePlan` runs a list of actions many times with one seed (Monte Carlo) and reports per step use and target progress.

## Tests
`test/fixtures` holds mods and bases cut from RePoE PoE2 0.5.5.10 and copied item texts. Test names show the arithmetic.
