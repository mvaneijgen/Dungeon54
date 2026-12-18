# Game Shelf deployment

## Public hosting at `dungeon54.mvaneijgen.nl`

Run `pnpm build:public` to build the static Game Shelf into `dist-public/`. The public build contains 19 games. Drawful and Knightwise use SQLite and are available through the tailnet deployment below.

In GitHub **Settings → Pages**, choose **GitHub Actions** as the source and set `dungeon54.mvaneijgen.nl` as the custom domain. In Cloudflare, add a DNS-only `CNAME` from `dungeon54` to `mvaneijgen.github.io`.

Run **Deploy public Game Shelf** on `main` from the repository’s **Actions** tab. Enable **Enforce HTTPS** after GitHub provisions the certificate, then open the shelf and test a few games.

## Current tailnet deployment

The Dungeon54 production build lives at `/home/mvaneijgen/docker/dungeon54/site` on `storagebinkie`.
Nginx runs in the `dungeon54` container, bound only to `127.0.0.1:8791`.
The existing `tailscale-services` gateway serves `svc:dungeon54` over HTTPS at
`https://dungeon54.gorgon-luma.ts.net`.

Build with `pnpm build`, copy the contents of `dist/` into the remote `site/`
directory, and copy `compose.yaml` and `nginx.conf` from this directory into
`/home/mvaneijgen/docker/dungeon54/`. Keep old hashed assets during updates so
open browser sessions can finish loading their current version. Upload assets
before replacing `index.html`.

Static file updates do not require a container restart. After changing the
Nginx configuration, run `docker compose up -d --force-recreate web` from
`/home/mvaneijgen/docker/dungeon54/`.

The named service uses the existing gateway's persisted Tailscale state. Its
readable route backup is `/home/mvaneijgen/docker/tailscale-services/config/serve.json`.
Access requires a device connected to the tailnet. No public Funnel is enabled.

## Knightwise Chess Club

The Game Shelf serves Knightwise at `/chess-journey/`. Tailscale Serve supplies
the player's login in `Tailscale-User-Login`. Nginx forwards authenticated
save requests under `/chess-journey/api/` to the `chess` service. Each user has
a separate save in SQLite on the `chess-data` volume. Keep that volume when
updating the service. The Nginx listener stays on loopback and the chess
container uses the Compose network. [Open the game](https://dungeon54.gorgon-luma.ts.net/chess-journey/)

When deploying chess changes, sync `chess-journey/.dockerignore`,
`chess-journey/server/`, and `chess-journey/dist/` to the matching directories
next to the production Compose file. The server image uses the same move
validator and chess rules as the browser. With the current Compose and Nginx
configurations in place, start the service:

```sh
docker compose up -d --build --no-deps --wait chess
curl -fsS http://127.0.0.1:8791/chess-journey/api/health
```

Build the Game Shelf, upload the chess files and any new hashed shelf assets,
then publish the chess entry page followed by the shelf entry page. Verify the saved
progress endpoint over the user's Tailscale connection. An unauthenticated
loopback request to the progress endpoint returns HTTP 401.

## Drawful

Play at [Drawful](https://dungeon54.gorgon-luma.ts.net/drawful/) from a device
on the same tailnet. Nginx forwards `/drawful/` to the Drawful service on the
Compose network. SQLite stores game history in the `drawful-data` named volume.
Keep that volume when rebuilding or replacing the service.

For the initial setup, run from the project root to copy the deployment files
and Drawful source:

```sh
ssh storagebinkie 'mkdir -p /home/mvaneijgen/docker/dungeon54/drawful'
scp deploy/compose.yaml deploy/nginx.conf storagebinkie:/home/mvaneijgen/docker/dungeon54/
rsync -av --exclude node_modules --exclude dist --exclude data \
  --exclude '.env*' --exclude '*.sqlite*' \
  drawful/ storagebinkie:/home/mvaneijgen/docker/dungeon54/drawful/
```

On storagebinkie, start Drawful and load the Nginx route:

```sh
cd /home/mvaneijgen/docker/dungeon54
docker compose up -d --build --wait drawful
docker compose up -d --force-recreate web
curl -fsS http://127.0.0.1:8791/drawful/api/health
```

For subsequent Drawful releases, sync the source again and run
`docker compose up -d --build --wait drawful`.
