# DivBelt

A free, open-source toolkit for Path of Exile 2 on Windows. It runs as an overlay on top of the game and as a regular app window. Every tool is a plugin.

DivBelt is a fan project. It is not affiliated with or endorsed by Grinding Gear Games.

## What it does
| Area | Tools |
|---|---|
| Items | Price check, item info, compare item, quick upgrade, augments, trade links |
| Crafting | Crafting simulator and calculator, Well of Souls, community crafts |
| Screen reading | Ritual loot, rune rewards, Well of Souls reveals |
| Economy | Economy prices, currency flipping, inventory value with stash tabs, instilling |
| Builds | Path of Building import, build import, passive tree, heatmap links, ascendancy picker |
| Play | Campaign guide with extras and secrets, chat log with one-click replies, speedrun timer, notes, whiteboard, regex builder, loot filter editor, stash overlay, keyboard layout, selection wheel |

Each tool has a page in [docs/features](docs/features) and a README in its plugin folder.

## Fair play
DivBelt follows GGG's rules for third-party tools:
- One game action per key press. No macros and no automation.
- It never reads or changes the game's memory.
- It reads the clipboard, `Client.txt`, the screen and public websites. It reads your account only through GGG's official sign-in, and only when you ask.

The full list is in [docs/policy-checklist.md](docs/policy-checklist.md).

## Install
Download `divbelt-setup-<version>.exe` from the [releases page](https://github.com/jordanrlee/divbelt/releases). To build it yourself, see [Build](#build).

The installed app checks the releases page when it starts and every four hours, and downloads a new version in the background. When the download is done, the sidebar shows **Update ready** with a **Restart now** button. If you do not restart, the update installs when you quit. Turn the checks off in Settings with **Check for updates**.

## Build
You need Windows 10 or 11, Node 24 and pnpm 10.

```
pnpm install
pnpm gate
pnpm --filter @divbelt/desktop dist
```

`pnpm gate` runs typecheck, lint, all unit tests and the end-to-end tests. The installer lands in `apps/desktop/release`.

To run the app from source, use `pnpm dev`.

## Release
1. Set the new version in `apps/desktop/package.json` and merge it to `main`.
2. Push a tag with the same version: `git tag v0.2.0` then `git push origin v0.2.0`.

The Release workflow runs the full gate, builds the installer and publishes it as a GitHub release with `latest.yml`. Installed apps find it there. The workflow stops if the tag does not match the version in `package.json`.

## Data sources
- Game data (items, mods, stats): [RePoE](https://repoe-fork.github.io/poe2/), read from the game files.
- Passive tree: [GGG's skill tree export](https://github.com/grindinggear/poe2-skilltree-export).
- Prices: [poe.ninja](https://poe.ninja) and the official trade site.
- Well of Souls weights and tiers: [PoE2DB](https://poe2db.tw), community data under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). `plugins/well-of-souls/data/well-of-souls.json` holds them, so that file is under the same license. `plugins/well-of-souls/scripts/build-data.mjs` rebuilds it from both sources.

## Project layout
| Folder | Holds |
|---|---|
| `apps/desktop` | The Electron app: main process, preload, app window and overlay |
| `packages/*` | Shared code: item parser, game data, economy, trade, crafting, builds, passive tree, UI kit |
| `plugins/*` | One folder per tool |
| `e2e` | End-to-end tests against a fake game window |
| `docs` | Feature specs, the plugin guide and the fair play checklist |

## Contributing
Read [CONTRIBUTING.md](CONTRIBUTING.md). To write a new tool, read [docs/plugin-guide.md](docs/plugin-guide.md).

## Security
Read [SECURITY.md](SECURITY.md) to report a problem.

## License
DivBelt is free and open source under the [MIT License](LICENSE).

One exception: `plugins/well-of-souls/data/well-of-souls.json` holds PoE2DB data and is under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). See [Data sources](#data-sources).

Path of Exile is a trademark of Grinding Gear Games.
