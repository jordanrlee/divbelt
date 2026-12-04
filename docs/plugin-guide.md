# Writing a tool (plugin)

Every tool in DivBelt is a plugin in `plugins/<id>/`. The app loads bundled plugins; a plugin never imports from the app or from another plugin.

## Folder layout
```
plugins/<id>/
  package.json            name "@divbelt/plugin-<id>", exports "./main" and "./ui"
  README.md               usage, hotkeys, settings (copy of docs/features/<id>.md)
  src/shared/manifest.ts  the PluginManifest (id, name, hotkeys, panels, pages, settings)
  src/shared/*.ts         types and pure logic used by both sides (no Node, no DOM)
  src/main/index.ts       default export definePlugin({ manifest, migrations?, activate(ctx) })
  src/ui/index.tsx        default export defineUi({ id, panels: {...}, pages: {...} })
  test/*.test.ts(x)       Vitest tests
```
Register the plugin in `apps/desktop/src/main/registry.ts` and `apps/desktop/src/renderer/registry.ts`, and add it to `apps/desktop/package.json` devDependencies as `workspace:*`.

## Main side (`ctx`)
- `ctx.store`: key/value data owned by the plugin (JSON). Use it for small records: presets, notes, links.
- `ctx.db` and `migrations`: SQL tables named `<id>_<table>`, migration ids `<id>/001_name`. Use them for lists that grow.
- `ctx.settings.get()` and `onChange`: values for the manifest's settings schema.
- `ctx.hotkeys.on(localId, fn)`: hotkeys declared in the manifest. Users can rebind them.
- `ctx.overlay.open/close/toggle(panelLocalId, props?)`: show a panel over the game.
- `ctx.handle(method, fn)`: a method the UI calls with `usePlugin(id).invoke(method, ...args)`. Arguments and results must be JSON.
- `ctx.tool(def, fn)`: gives Claude a tool through the app's MCP server. `def` has a `name` (lower case with `_`; the host adds the plugin id, such as `pob_edit`), a `title`, a `description` written for the model, an `input` schema (`z` from `@divbelt/plugin-api`) and `access: 'read' | 'change'`. `fn` gets the parsed input and returns JSON, or throws `ToolError` with one plain sentence. Call the same code the page uses. Mark text from other people with `quoted(from, text)`. A tool call can never send input to the game: `captureItem`, `pasteToGame`, the clipboard, the screen, dialogs and the account throw inside it. Test tools with `toolSink()` from `@divbelt/plugin-api/testing`.
- `ctx.emit(name, payload)`: pushes an event to the UI; listen with `usePluginEvent(id, name, fn)` or reload with `usePluginData(id, method, args, [eventNames])`.
- `ctx.services`: `data()` (RePoE game data), `economy` (prices and league), `captureItem()`, `pasteToGame(text)`, `clipboard`, `openExternal(url)`, `currentZone()`, `gameFolder()` (the game install folder, or null), `http`.
- `ctx.bus`: game events: `zone:changed`, `item:captured`, `game:window`, `clientlog:line`.

Everything registered through `ctx` is removed when the user turns the plugin off.

## UI side
- Use the kit in `@divbelt/ui`: `Page`, `CardGrid`, `Card`, `Row`, `Select`, `Toggle`, `NumberSlider`, `TextInput`, `IconAction`, `HotkeyInput`, `Chip`, `Empty`, `Trunc`, `Label`, `ItemName`, `ModLine`, `Price`, `Sparkline`, `MiniTree` (a still picture of the passive tree around one node, from `treeWindow` in `@divbelt/tree`). Use MUI components only through the theme; never a native `<select>`.
- Colors come from theme tokens or `var(--ek-*)` CSS variables. No hex colors outside `packages/ui/src/theme/tokens.ts`.
- `Page` shows a help icon in its header while the Help tool is on. It opens `docs/features/<id>.md` in a side drawer, with `plugins/help/videos/<id>.mp4` or `.webm` above the text when that file exists. A plugin needs no code for it; only the guide file.
- Panels get `PanelProps` (`props`, `openCount`, `close()`, `focusGame()`). Pages get `PageProps`.
- Give each page a sidebar `group` (`PAGE_GROUPS` in `@divbelt/core`: build, crafting, trade, league, stash, utilities). A page without one goes in Utilities. `pinned: true` puts the page in the fixed sidebar footer next to Settings; keep that for app-wide pages such as Help.
- A panel with `bare: true` gets no card behind it; use it for a panel that draws its own shape, such as a wheel.
- A panel with `interactive: false` lets every click through to the game. Mark the few elements that must take clicks (such as checkboxes) with the `data-ek-hit` attribute; only those take the mouse.
- `ctx.services.captureGame(region?)` returns the game window, or a region of it in window units, as BGRA pixels (`GameImage`), without the overlay. `ctx.services.ocr(image, { region, scale })` reads its text with the Windows OCR engine; `scale` 2 helps small text. Both only read the screen. In tests, `DIVBELT_FAKE_SCREEN` points the capture at a PNG.
- `ctx.services.iconPixels(path)` returns the same art as BGRA pixels (`GameImage`), for matching against captures.
- `ctx.services.icon(path)` returns item art as a data URL from a RePoE art path (the `icon` of a base from `services.data()`) or a GGG CDN URL. Pass it to the UI and use it in an `<img>`.
- Import types from `@divbelt/plugin-api/ui`, never from `@divbelt/plugin-api` (that entry is Node-only).

## Design rules
- No colored edge on any side of anything: no top or left bars, no accent borders, no stripes. Show selection with a background fill or text color.
- No boxed callouts, no all-caps or dash labels. Labels are plain, dim, sentence case.
- Nothing moves on click or expand: fixed-height rows, one-line labels with ellipsis and a hover tooltip (`Trunc`), fixed-width value slots, `visibility: hidden` for controls that come and go. Long lists scroll inside a fixed-height box.
- Corners: 16 px controls and cards, 24 px panels and dialogs, 12 px inside them.
- Icons over words where the icon is obvious, always with a tooltip. Everything that opens can be closed with an X, Escape and a click outside.
- Never show internal ids or codes to the user. Game item colors only on game items, on a neutral surface.

## Code rules
- TypeScript strict. Comments are one line (two at most), present tense, and never name another tool.
- Game data comes from RePoE, poe.ninja or the trade API at runtime.
- Fair play: one game action per key press, no memory reading. Add the tool to `docs/policy-checklist.md`.
- No em dash characters anywhere. No temporary debug lines left behind.

## Definition of done
- `docs/features/<id>.md` and the plugin README.
- Unit tests for logic, fixture tests for parsers, and a UI smoke test (Vitest with jsdom or the e2e suite).
- Settings have defaults and a reset.
- Works as an overlay panel and, where it makes sense, as an app page.
- `pnpm typecheck`, `pnpm lint` and `pnpm test` pass.
