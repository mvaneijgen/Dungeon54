# Dungeon54 Game Shelf

[![Launch the Game Shelf](https://img.shields.io/badge/Launch-Game%20Shelf-eacb84?style=for-the-badge)](https://dungeon54.mvaneijgen.nl/) · [Open on Tailscale](https://dungeon54.gorgon-luma.ts.net/)

The public Game Shelf collects 19 browser games, including solo card tables and daily logic puzzles. Use **Search games** to find a title or a genre. The Tailscale edition also includes Knightwise chess lessons and Drawful multiplayer.

![The Dungeon54 Game Shelf showing its search field and illustrated game cards](docs/game-shelf.jpg)

Start with **Dungeon 54**, a solo dungeon crawler played with a standard deck and two jokers, or try **Garden Sweeper** for a logic puzzle.

Build the public version with `pnpm build:public`. [Deploy the public Game Shelf](deploy/README.md#public-hosting-at-dungeon54mvaneijgennl)

## More games

[More games](https://dungeon54.mvaneijgen.nl/more) lists games hosted by other creators. Edit [more.html](more.html) to add a game.

- Add a list item with a direct HTTPS link followed by a short gameplay description in a `<p>` under the matching game type. A new section with a heading creates a new type automatically.
- Add a creator link and short description under `#creators`. Set `data-author` on the creator link for a custom byline. Add `data-catalog` to link the creator’s name on each card to their game catalog. The filter matches games to creators by hostname and falls back to the hostname for new sites.
- For titles with a separate PDF collection, add a link with class `pdf` inside `<div class="formats">` after the description. For a PDF book, point the title to its official page and use a `<span class="pdf">` for the availability label. Link to the publisher’s page for the correct edition. [Pen and paper view](https://dungeon54.mvaneijgen.nl/more?format=pdf) opens the PDF links first.
- Optional `data-keywords` provide search aliases. Use `data-styles="Diagonal, Jigsaw"` for games that fit several styles within a type.

## Run locally

Use Node.js 24 LTS (also recorded in `.nvmrc`) and pnpm 9.15.9.

```sh
corepack enable
pnpm install
pnpm dev
```

Open [the Game Shelf on localhost](http://127.0.0.1:3333/). Drawful uses a separate server for multiplayer. [Run Drawful locally](drawful/README.md#run-locally)

```sh
pnpm test       # Game rules and state transitions, using Node's test runner
pnpm typecheck  # Vue and TypeScript checks
pnpm build      # Type checks and production build in dist/
pnpm preview    # Preview the production build
```

Vue and Vite use their latest stable releases checked on 6 November 2026: Vue 3.5.45 and Vite 8.3.6. TypeScript is pinned to the 6.0 series because vue-tsc 3.3.14 cannot load TypeScript 7's compiler API. The pnpm lockfile records exact installed versions.

## Demo rules

- Start with **21 health** and no shield.
- Each room contains **four cards**. Play at least **three**, in any order. Playing the fourth card automatically deals the next room, unless the run has ended. If you leave it unplayed, it returns to the pile when you advance. All remaining cards are shuffled before every draw.
- Click a card to play immediately. Before your first play, you can redraw the whole hand **once**. A redraw commits the new hand.
- Redrawn cards return to the deck, then all remaining cards are **reshuffled**. A returned card can be drawn again immediately. Monsters cannot be permanently skipped by redrawing.
- **Hearts:** heal their value, capped at 21. Consecutive hearts can be played but restore **zero health**. Playing any non-heart enables healing again. Changing rooms or redrawing does not reset this restriction. A heart played at full health still counts as a heart.
- **Diamonds:** equip a fresh shield with **22 durability** and a per-hit block limit equal to the card’s value. Each monster consumes durability equal to its full value. If durability covers that value, damage beyond the block limit costs health. If durability is too low, the shield breaks and the full monster value costs health. A new shield replaces the old shield, even if its block limit is lower.
- **Spades and clubs:** both are monsters, attacking with the card’s value. The two jokers are also monsters, each attacking for 21. There are no weapons or spears.
- **Aces are 20** in every suit. Jacks, queens and kings are 11, 12 and 13. Jokers are worth 21.
- **Defeat all 28 monsters to win immediately**, even if other cards remain. Reaching zero health ends the run immediately; a lethal monster does not count as defeated.
- Shield durability and block limit persist between rooms. A final room with fewer than three cards requires playing its remaining cards, unless the last monster is defeated first. If the draw pile is empty, the returned card is drawn again and must be played.

For example, a 4♦ equips 22 durability and blocks up to 4 per hit. Against a 10♣, it blocks 4 damage, leaves 12 durability, and costs 6 health. With only 2 durability left against a 3♣, the shield breaks and all 3 damage costs health.

Upcoming cards form one deck at the top of the board, with a remaining-card count and a prominent counter for monsters left to defeat. Each card back represents one card left to draw. Cards spread across the available width with at most 20px between their starting positions; smaller piles shrink while retaining overlap. GSAP Flip animates cards from the deck into your hand on the initial deal, redraw and room refill; an unplayed fourth card moves back into the pile. The current room sits in the middle, with health, shield durability and block-per-hit below. Hovering or keyboard-focusing a card previews health, shield durability and block changes in the YOU bar without changing your stats. Detailed instructions are available through Rules. The board fits the viewport, including mobile browser controls. Counters animate between values and health damage controls screen-shake strength. Controls support touch and keyboard; reduced-motion preferences skip animations and shake.

The return-to-pile and redraw rules preserve every monster for the victory condition. Victory shows a trophy, a brief suit-confetti celebration, run totals and a replay button. Combat balance remains provisional. The rules live in `src/game.ts`.

## Project structure

- `src/game.ts`: framework-independent rules and state transitions.
- `src/game.test.ts`: shield limits, optional fourth plays, consecutive healing, aces, return-to-pile, redraw, victory and card-conservation tests.
- `src/App.vue`: the playable interface and dialogs.
- `src/components/SuitIcon.vue`: suit paths adapted from the supplied SVG.
- `src/styles/main.css`: responsive layout, palette and card styling.
- `design/`: original SVG references.

The old Vitesse starter routes, stores, localisation, Windi CSS, generated imports and PWA setup have been removed. The app uses explicit Vue imports and plain CSS. Netlify configuration builds the static app on Node 24.

## Prototype limits

Runs live in memory and reset on refresh. No saved runs, audio, accounts or multiplayer. Combat balance is provisional. Google Fonts are optional; local serif and sans-serif fallbacks are provided. The production game is deployed on storagebinkie at https://dungeon54.gorgon-luma.ts.net/dungeon54 and is accessible through Tailscale. See `deploy/README.md` for deployment and update instructions.

## Drawful

[Drawful](drawful/README.md) is a separate drawing and guessing game with timed replays and saved rounds for two friends.

## Flipflop Solitaire

Build up or down across five columns, move runs of one suit together, and fill the foundations from ace to king. Start the development server and open [Flipflop Solitaire](http://127.0.0.1:3333/flipflop/).

## Numsol

Stack cards one rank lower across five face-up columns, such as 64 on 128. Move a run together when each card halves in value. Empty columns accept any card or valid run. Adjacent cards with the same number and color merge automatically, including at the start of a deal. Build a 2048 in each color to win. [Play Numsol on the Game Shelf](https://dungeon54.gorgon-luma.ts.net/numsol/), or run `pnpm dev` and [play locally](http://127.0.0.1:3333/numsol/).

This browser adaptation uses the five-column layout pictured in [Martin Knopf’s iOS game](https://apps.apple.com/us/app/numsol/id1516677757). Each stock draw deals one card to each column and includes every suit in the deal. Easy starts with 15 stock cards, Medium with 20, and Hard with 25. Choose one, two, or three suits from **New deal**. Tap or drag to play, or use Tab and Enter.

## Knightwise Chess Club

The club opens on a 108-lesson path. Start with a normal game against Rowan, then play through opening development, middlegame defense, and king-and-pawn endings. Rowan sets the next board. After five moves you can keep playing or revisit one decision and try a different move. Your lesson and game position resume on your Tailscale account. The path adds 25 opening lessons, 25 middlegame plans, 25 endgames and 25 tactics from real games in the CC0 Lichess puzzle database. Some lessons adapt ideas from Capablanca’s *Chess Fundamentals* (1921). [Open the lesson path](https://dungeon54.gorgon-luma.ts.net/chess-journey/#coached)

Lesson mode pairs two guided setups with a game against Rowan. Practice knight forks, loose pieces, or castling. Each game starts on a different board. Play any legal move, then open the review to see where the idea was available and what Rowan actually played. If a skill from an earlier lesson appeared, you can revisit that move too. Dungeon54 keeps the active lesson and your completed courses under your Tailscale account. [Open Lesson mode](https://dungeon54.gorgon-luma.ts.net/chess-journey/#lessons)

Choose a three-move quick session or a long game in Journey mode. Long games continue until the game ends or you choose **Review now**. Rowan revisits up to three moments, with the original move, the reply, and a board where you can test another idea. Nine chapters include a three-knight army, a rook rescue, and a pawn-bait challenge. [Play Journey mode](https://dungeon54.gorgon-luma.ts.net/chess-journey/#journey)

The notebook keeps completed games under your Tailscale account. Open any recorded exchange, compare the reply you expected with the one Rowan played, or try a new move while your current game stays saved. A missed chance can become a personal rematch. Solve the original and complete two later Journey sessions to unlock a different position that exercises the same skill.

My progress keeps your move reviews and personal rematches. Today’s practice combines a rematch or warm-up, a related drill, and a mixed-army board. For local development, run `pnpm dev`. [My progress](https://dungeon54.gorgon-luma.ts.net/chess-journey/#progress) · [Today’s practice](https://dungeon54.gorgon-luma.ts.net/chess-journey/#daily) · [Local game](http://127.0.0.1:3333/chess-journey/)

The library includes 44 authored lessons and 96 real-game positions. To add an authored lesson or edit pack order, use [the curriculum](chess-journey/dist/curriculum.mjs). The [Lichess credits](chess-journey/dist/LICHESS-CREDITS.txt) document the CC0 source, selection rules, and import command. Run `pnpm test` to verify lesson lines, server saves, and daily progress.

## Garden Sweeper

Open [Garden Sweeper locally](http://127.0.0.1:3333/garden-sweeper/) with the development server running. Choose a difficulty from Easy (8 × 8) to Legend (64 × 64). Each clue counts weeds in the eight surrounding tiles. Plant flowers on safe soil to carry water through shared edges from the can to every bed. Hold a tile to place or remove a flag. Swipe to explore larger plots, or choose Overview and tap a spot to jump there. The game saves your current garden in this browser.

The standalone game lives in `garden-sweeper/dist/` and is served at `/garden-sweeper/` in the portfolio build. Run its rules and puzzle-solvability checks with `node --test garden-sweeper/tests/game.test.mjs`.

## Dungeon Zoning Board

Place six rooms on a 5×5 dungeon floor and satisfy the zoning rules. Everyone gets the same puzzle each UTC day. Select **New puzzle** to generate a harder board with exactly one solution. Challenge treasuries sit four steps from the exit, and guards and treasuries must form one-to-one pairs. Share either kind of board by link, including your current room placements.

Run `pnpm dev` and open [Dungeon Zoning Board](http://127.0.0.1:3333/dungeon-zoning-board/). The production build serves the game at `/dungeon-zoning-board/`. Run `pnpm test` to check its rules alongside the other games.
