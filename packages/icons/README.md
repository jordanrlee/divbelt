# Icons

Icon packs for every tool. A tool shows an icon by its key: `star` names an icon in the default pack (Material), `custom/boss` names an icon in another pack.

## Packs
| Pack | Key | Source | License |
|---|---|---|---|
| Material | `star` | Google Material Icons, Rounded style, from `@mui/icons-material`. 53 picked icons load with the app and carry game search words; the other 2,000 or more load the first time they show. | Apache License 2.0 |
| Custom | `custom/name` | The user's uploads: SVG, PNG or WebP, up to 64 KB each, stored in the app database. | The user's own |

## Use
- `IconPicker` is a popover with a tab per pack, a search, and upload and delete on the Custom tab. `onPick` gets the key.
- `useIcon(key)` gives the icon or null; `IconView` draws it at the size of the text around it. SVG icons take a color; images keep their own colors.
- Uploaded icons show through `<img>`, so an uploaded SVG cannot run script.

## Add a pack
1. Make a file in `src/` that exports an `IconPack`: an `id` (lowercase letters, digits and `-`), a `name`, its `license` and `url`, and its `icons`. An icon has a `name` (lowercase letters, digits and `_`), search `words`, and either `Svg` (a component), `load` (a function that resolves to one, for large packs) or `src` (an image URL).
2. Add the pack to `BUILTIN_PACKS` in `src/packs.ts`. Its icons get keys such as `your-pack/name`, and the picker shows a tab for it.
3. Only add icons whose license allows use and redistribution in this app, and name the license in the pack.
