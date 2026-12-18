import tideglass from './tideglass.js'
import crownfall from './crownfall.js'
import silk from './silk-and-spindle.js'
import lantern from './lantern-patience.js'
import foxglove from './foxglove-express.js'
import velvet from './velvet-ledger.js'
import pearl from './pearl-parade.js'
import orchard from './orchard-press.js'
import rookery from './rookery-relay.js'
import moonwake from './moonwake.js'
import belfry from './belfry-brass.js'
import mothkeeper from './mothkeeper.js'
import wrecklight from './wrecklight-salvage.js'

export const tables = [
  { game: belfry, genre: 'Sequence puzzle',
    reason: 'How hard could it be to put seven bells in order? I wanted to see what happens when every pull reverses four of them at once.' },
  { game: mothkeeper, genre: 'Memory pairs',
    reason: 'I wanted a memory game where the cards could move. Moths seemed like the perfect excuse for two cards to trade places when I got a pair wrong.' },
  { game: wrecklight, genre: 'Push your luck',
    reason: 'I wanted to capture that moment when I know I should turn back but still want to open one more hold. A leaking wreck gave me a good reason to hesitate.' },
  { game: orchard, genre: 'Sum puzzle',
    reason: 'I liked the idea of picking apples from either end of a row. The trick was making me think about the next cask while I was still filling this one.' },
  { game: rookery, genre: 'Route puzzle',
    reason: 'I wondered what a chess rook would do on a delivery round. Letting each card decide how far it flies turned four short trips into a route puzzle.' },
  { game: moonwake, genre: 'Trick-taking puzzle',
    reason: 'I wanted to play a trick-taking game on my own. Having an exact score to hit gave me a reason to find clever ways to lose a trick, too.' },
  { game: tideglass, genre: 'Golf solitaire',
    reason: 'My favorite part of golf solitaire is spotting a long run that can go up or down. I wanted to build a table where I could plan that run across six stacks.' },
  { game: crownfall, genre: 'Pyramid solitaire',
    reason: 'I like how a single pair can bring down a whole section of a pyramid. I wanted to make it easy to see which cards each move would uncover.' },
  { game: silk, genre: 'Accordion solitaire',
    reason: 'I wanted to see a long ribbon of cards fold in on itself. Accordion solitaire gave me two simple moves to play with and a lot of ways to get tangled up.' },
  { game: lantern, genre: 'Aces Up',
    reason: 'I wanted a quick game I could play with just four piles. I liked the idea of each ace lighting a lantern as the table cleared.' },
  { game: foxglove, genre: 'Route planning',
    reason: 'I wondered if I could turn a hand of cards into a train timetable. Each letter tells me how far I can travel, but I still have to choose the route.' },
  { game: velvet, genre: 'Poker squares',
    reason: 'I love the awkward choice in poker squares. A card that finishes a straight across the table might ruin a flush going down it. I wanted to play with that tension.' },
  { game: pearl, genre: 'Monte Carlo solitaire',
    reason: 'I wanted to make the gaps between cards part of the puzzle. In Monte Carlo solitaire, choosing when to close those gaps can change every pair on the table.' },
]
