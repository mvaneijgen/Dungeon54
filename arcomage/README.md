# Spire & Stone

A mobile-first Vue card duel based on [ArcoMage HD](https://github.com/arcomage/arcomage-hd),
inspired by Arcomage in Might and Magic VII and VIII. Separate from Dungeon54.

## Play

https://dungeon54.gorgon-luma.ts.net/arcomage/ — connect your device to Tailscale.

Choose the tavern name above the board, or the new-match button, to select a
scenario. The dialog previews starting stats, production, hand size and victory
targets before replacing the current match.

- All **102 cards**, including their costs, weighted draw probabilities and special effects.
- **13 MMVII taverns** and **11 MMVIII taverns**.
- **6 additional castle scenarios from ArcoMage HD**, separately labelled as extras.
  These are not original Might and Magic VI taverns.
- Dark/light mode, readable portrait cards, keyboard controls and sticky play/discard actions.
- Tap **Learn** for an eight-step animated walkthrough. Replay, move back/forward,
  or open the full rules. The practice board uses real game rules in isolation.
  Your match and rival pause while help is open. Reduced-motion mode shows
  the outcomes without animation.

## Run locally

Node 24 LTS and pnpm 9.15.9, matching Dungeon54.

```sh
cd arcomage
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:3334. No backend or account required.
Dungeon54 keeps its original app and port 3333.

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm preview
```

For a phone on your trusted local Wi-Fi, use `pnpm dev --host 0.0.0.0`.
For storagebinkie updates, follow [deployment instructions](deploy/README.md);
the production build needs `--base=/arcomage/`.

## Rules and upstream compatibility

The fidelity target is ArcoMage HD revision
`efa3ea4120ce2aef4625c50d492a733cf3afbbf7`, rather than an unsupported claim
of exact compatibility with every historical Arcomage release.

- Each tavern defines both kingdoms' starting tower, wall, resources, generators,
  base hand size, tower target and resource target.
- The starting side is randomly chosen. Both sides receive their base hand;
  the active side then receives production and one extra card.
- An ordinary play pays its resource cost, resolves the complete effect and removes
  the card. A normal discard removes a card without paying or applying its effect.
  The turn then passes to the rival, who receives production and draws one card.
- Thus the usual base hand is five cards, with six during the active turn. An
  ordinary replacement arrives at the start of the player's next turn, not immediately.
- Cards are independently drawn with replacement using upstream weights of 1, 2
  or 3. There is no finite deck and no custom deck-building.
- Ordinary damage uses the wall first and spills into the tower. Direct tower
  changes bypass the wall. Resources, walls and towers cannot fall below zero;
  generators cannot fall below one.
- Bonus-play cards replace themselves immediately and retain the turn, without
  another production payout. Discarding one normally ends the turn.
- Prism and Elven Scout replace themselves, enter a forced-discard phase, then
  replace that discarded card and return to the play phase. Neither draw gives
  additional production.
- Lodestone cannot be discarded, including during a forced discard. If a side has
  no legal play or discard, it loses instead of leaving the match stuck.
- Win by destroying the opposing tower, reaching the tavern's tower target, or
  reaching its resource target in any one resource. Simultaneous victory is a draw.
  Card effects finish before victory is evaluated; production can also end a match.

This follows HD's resource-victory rule. It does not claim to resolve differences
between the historical standalone manual and the remake.

## Validation

The test suite compares every card's metadata and effect against unmodified,
pinned upstream source fixtures. It checks 120 boundary/randomized states per
card (12,240 comparisons), every weighted draw slot, all preset values,
turn/draw timing, special-card phases, illegal actions, ties and victory targets.
It also runs three seeded AI-versus-AI matches in every tavern (90 matches).

The fixtures and their source hashes are documented in
[tests/upstream/README.md](tests/upstream/README.md). They are test inputs only,
not part of the production bundle.

## Source layout

- `src/cards.ts`: all 102 card definitions and effects, adapted from upstream.
- `src/taverns.ts`: all 30 presets, including the separately labelled HD extras.
- `src/game.ts`: immutable match transitions, weighted draws, victory and AI.
- `src/game.test.ts`: upstream comparisons and game regression tests.
- `src/App.vue`: mobile UI, tavern selection, special-card controls and AI scheduling.
- `src/tutorial.ts` and `src/components/HowToPlay.vue`: isolated practice examples and the animated guide.
- `src/tutorial.test.ts`: tutorial outcomes, rule accuracy and isolation checks.
- `src/components/`: original SVG artwork.
- `src/style.css`: responsive layout and themes.

Vue 3, Vite 8, TypeScript 6, vue-tsc, pnpm and Node's test runner match Dungeon54.
No React, Redux, server or additional package is needed.

## Provenance and remaining differences

Card effects and helper mechanics derive from ArcoMage HD by Tom Chen (MIT).
Names and descriptions use its English card translations. Tavern values and
labels also come from that pinned source. See [LICENSE.upstream.md](LICENSE.upstream.md)
and [upstream credits](https://github.com/arcomage/arcomage-hd/blob/main/CREDIT.md)
for the distinction between source code and original game content.
No upstream artwork, fonts or audio are copied.

Our UI and one-move AI are original. Upstream's AI difficulty levels, multiplayer,
audio, localization, gamepad controls and offline PWA are not ported. Matches
still reset on refresh; only the theme preference is saved. This completes the
card/rules/preset scope, not every feature of ArcoMage HD.

