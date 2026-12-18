# Drawful

Two players take turns drawing and guessing words through asynchronous challenges.

## Language

- **Drawer** — the player who chooses a prompt and makes the drawing.
- **Guesser** — the player who watches the replay and tries to identify the answer.
- **Player seat** — one of two places in a game. The same player holds that seat as drawing and guessing roles swap.
- **Game** — the ongoing exchange of challenges between the same two players. It has one active challenge at a time and a single link across rounds.
- **Challenge** — a finished drawing and its guessing puzzle. The guesser can draw the next challenge after the result.
- **Prompt** — a familiar, drawable English word of 3–8 letters. The drawer chooses one of five prompts.
- **Answer** — the word the guesser needs to spell.
- **Drawing replay** — playback that starts at the first stroke and keeps the original pace of strokes, pauses, erasing, and undo.
- **Letter bank** — the 12 letter tiles available to the guesser. Each occurrence of a letter in the answer has its own tile.
- **Guess** — a word built by filling one blank per answer letter, using each tile at most once. The guesser can submit during replay.
- **Result** — the outcome of a challenge. Both players see whether the guesser solved it or gave up, along with the answer.
- **Game history** — the completed challenges in a game. Each entry contains the drawing replay, answer, result, and all submitted guesses in order.
