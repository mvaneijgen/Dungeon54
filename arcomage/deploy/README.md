# Storagebinkie deployment

Play at https://dungeon54.gorgon-luma.ts.net/arcomage/ from a device connected
to the Tailscale network. This is private tailnet access, matching Dungeon54.

The app lives in `/home/mvaneijgen/docker/dungeon54/site/arcomage/` on
`storagebinkie`. It shares Dungeon54's existing static Nginx container and HTTPS
route. No new port, public endpoint, or container is needed.

## Update

From the `arcomage` directory, with Node 24, pnpm, and SSH access configured:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build --base=/arcomage/
ssh storagebinkie 'mkdir -p /home/mvaneijgen/docker/dungeon54/site/arcomage/assets'
rsync -av dist/assets/ storagebinkie:/home/mvaneijgen/docker/dungeon54/site/arcomage/assets/
scp dist/favicon.svg LICENSE.upstream.md storagebinkie:/home/mvaneijgen/docker/dungeon54/site/arcomage/
scp dist/index.html storagebinkie:/home/mvaneijgen/docker/dungeon54/site/arcomage/index.html.next
ssh storagebinkie 'mv /home/mvaneijgen/docker/dungeon54/site/arcomage/index.html.next /home/mvaneijgen/docker/dungeon54/site/arcomage/index.html'
```

Keep old hashed assets so existing browser sessions can finish loading. Upload
assets before replacing the HTML. No container restart is needed. Only write
inside `site/arcomage/`; Dungeon54's root page and assets remain separate.

Check the live page and its referenced JS/CSS after deployment. The trailing
slash is required for relative navigation; Nginx redirects `/arcomage` to it.
The ordinary `pnpm dev` and `pnpm build` commands still serve at the root locally.
