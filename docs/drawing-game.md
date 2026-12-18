# Drawful

## Starting a game

- Both players play as guests. The player who starts a game draws first, then shares the link with one friend. The friend can open it on another device whenever they're ready. Hosted game links are accessible through Tailscale.
- The shared link includes a turn-to-guess preview. The first friend to submit a guess or give up claims the second player seat. Opening the link or loading its preview leaves the seat available. Both players can return on their original browsers using the same game link across rounds.
- The game link opens the latest finished round. **Guess new drawing** opens the next drawing when it is your turn. The first drawing opens directly before there are any results.
- The home screen lists games started or joined on that browser and shows whose turn it is. Its gallery shows all sent drawings from those games. The guesser opens a pending challenge to see its drawing.

## Drawing

- The drawer picks one of five familiar, drawable English words of 3–8 letters.
- The drawer gets four brush sizes, a preset palette, a custom color picker, an eraser, and undo. A new palette starts with 12 favorite colors. Favorites stay available in the same browser and can be edited under **Settings**, including during play. The recording starts at the first stroke. Drawing has no time limit.
- The drawing and guessing screens hide the site header and size the canvas to the available space above the controls. Drawings keep their original proportions when replayed on another screen.
- **Send** shares the drawing immediately. **Redraw** clears the recording and keeps the same prompt.

## Guessing

- Playback starts when the guesser opens the drawing and can be restarted. It keeps the original timing of strokes, pauses, erasing, and undo. The finished drawing stays visible after playback ends.
- The guesser sees 12 tiles and one blank per answer letter. Each occurrence of a repeated letter has its own tile. Each tile can be used once per guess.
- The guesser can submit while the drawing plays and can try as many times as needed. Wrong guesses show **Try again** and leave the letters in place for editing. **Give up** ends the round.

## Results and history

- Both players can see the outcome, answer, submitted guesses, and where the correct guess fell on the replay bar. A correct guess celebrates with confetti when motion is enabled, and the replay continues from the current stroke. The guesser can then draw back for the same friend. Only one challenge can be active at a time.
- The server saves each drawing on **Send** and each guess on **Submit**. It preserves the order of submissions, including wrong guesses and repeated guesses, and records the result when the round ends.
- Both players can reopen any completed round to replay the drawing and see the answer, result, and guesses in order. The replay starts automatically. Saved rounds stay available indefinitely.

## Hosting

Drawful runs as a separate browser app with persistent server storage on storagebinkie. See the [hosting decision](adr/0001-host-drawing-game-on-storagebinkie.md).
