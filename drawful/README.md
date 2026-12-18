# Drawful

Two friends take turns drawing and guessing. The drawer picks one of five words and sends a recording. The guesser watches the strokes replay in order and spells their answer from 12 tiles. The result keeps the drawing on screen for replay. Home shows a gallery of drawings from your games, and both players can revisit completed rounds, including every guess.

## Run locally

Use Node.js 24 and pnpm 9.15.9. From this directory, run:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open [Drawful on localhost](http://127.0.0.1:3336/drawful/). Use a second browser profile or a private window to test the friend’s seat. The browser remembers its seat with a guest cookie. The server saves games in `data/drawful.sqlite`.

For hot reload, run `pnpm dev:server` and `pnpm dev` in separate terminals. The Vite URL is `http://127.0.0.1:3335/drawful/`. Run `pnpm test` for replay timing and the two-player server flow.

See the [game design](../docs/drawing-game.md) and [Tailscale deployment instructions](../deploy/README.md#drawful).
