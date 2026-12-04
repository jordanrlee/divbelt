# Guide videos

Put a how-to video here as `<guide id>.mp4` or `<guide id>.webm`, such as `regex.mp4`. The guide id is the file name of the guide in `docs/features` without `.md`; the Claude tool uses `claude-access`.

The app bundles every video at build time. The help icon of the tool's page shows the video above the guide text. A tool without a video shows the text only.

Keep a video short and small: it ships inside the installer.

Record a video with `RECORD_VIDEOS=1 pnpm exec playwright test e2e/record-videos.spec.ts`. The spec drives the built app, so run `pnpm build` first. Captions name the key to press, and the clip never shows a key press on screen. Set `CLIP=<id>,<id>` to record some clips (each is `e2e/clips/<id>.ts`) and `FFMPEG=<path to ffmpeg>` to cut the launch lead-in. It shows the page in use and what it gives the player; a tool panel in the overlay is drawn into the clip by `mirror`, because a recording of the app window cannot see the overlay window.

Keep the set under the budget in `test/video-size.test.ts`: 5 MB a clip and 64 MB in all.
