// Run with a decompressed Lichess puzzle CSV (the beginning of the dump is enough).
// Outputs the human-readable subset used by Knightwise to stdout.
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { Chess } from '../dist/rules.mjs'

if (!process.argv[2]) throw Error('Usage: node import-lichess.mjs puzzles.csv')
const read = createInterface({ input: createReadStream(process.argv[2]), crlfDelay: Infinity })
const names = { p:'pawn', b:'bishop', n:'knight', r:'rook', q:'queen', k:'king' }
const values = { p:1, n:3, b:3, r:5, q:9, k:100 }
const label = piece => names[piece.type] + ' on ' + piece.square
const uci = move => move.from + move.to + (move.promotion || '')
const format = code => ({ from:code.slice(0,2), to:code.slice(2,4), promotion:code[4] })
function forkTargets(board, move) {
  return board.board().flat().filter(target => target && target.color !== move.color && target.type !== 'p'
    && board.attackers(target.square, move.color).includes(move.to)).sort((a,b) => values[b.type]-values[a.type])
}

function describeStep(move, fork) {
  const piece = names[move.piece], subject = 'Your ' + piece + ' on ' + move.to
  if (move.san.endsWith('#')) {
    return {
      goal:'Deliver checkmate before the king can escape.',
      hint:'Trace the checking squares available to your ' + piece + ' on ' + move.from + '. Which one covers the last escape?',
      feedback:'Checkmate. The king has no safe square, and no legal capture or block can answer the check.'
    }
  }
  if (fork.length >= 2) {
    const targets = label(fork[0]) + ' and ' + label(fork[1])
    return {
      goal:'Threaten two pieces with a single move.',
      hint:'Follow the ' + piece + ' from ' + move.from + '. Can it reach a square that threatens the ' + targets + '?',
      feedback:subject + ' attacks the ' + targets + ' together.' + (move.san.endsWith('+') ? ' The check demands a reply.' : '')
    }
  }
  if (move.captured) {
    const capturedSquare = move.isEnPassant() ? move.to[0] + move.from[1] : move.to
    return {
      goal:'Find the capture that makes the tactic pay.',
      hint:'Compare the pieces your ' + piece + ' on ' + move.from + ' can take. Which capture leaves the most after the reply?',
      feedback:subject + ' takes their ' + names[move.captured] + ' on ' + capturedSquare + '.' + (move.san.endsWith('+') ? ' It gives check on the same move.' : '')
    }
  }
  if (move.san.endsWith('+')) {
    return {
      goal:'Make a check that forces the next reply.',
      hint:'Look along the path of the ' + piece + ' on ' + move.from + '. Find a square where the king has to answer it.',
      feedback:subject + ' puts the king in check. Your opponent must spend a turn answering it.'
    }
  }
  if (move.promotion) return {
    goal:'Use the last rank to gain a new piece.',
    hint:'Find the pawn one step from promotion on ' + move.from + '.',
    feedback:'The pawn reaches ' + move.to + ' and becomes a ' + names[move.promotion] + '.'
  }
  const targets = fork.map(label)
  return {
    goal:'Set up the next threat before your opponent can escape.',
    hint:'Explore the destinations for your ' + piece + ' on ' + move.from + '. Look for a forcing follow-up.',
    feedback:subject + (targets.length ? ' attacks their ' + targets[0] + '.' : ' takes up a new position for the continuation.')
  }
}

// Only call a move a trap when a concrete legal reply shows the material loss,
// or when a failed checking attempt visibly gives the king a way out.
function temptingMove(board, expected, category) {
  const worth = move => values[move.captured] || 0
  const alternatives = board.moves({verbose:true}).filter(m => uci(m) !== expected && !m.san.endsWith('#'))
  alternatives.sort((a,b) => worth(b)-worth(a))
  for (const attempt of alternatives) {
    if (!attempt.captured && !attempt.san.endsWith('+')) continue
    const other = new Chess(attempt.after)
    const answers = other.moves({verbose:true})
    const capture = answers.find(m => m.to === attempt.to && m.captured && worth(m)>worth(attempt) && !other.isAttacked(m.to, attempt.color))
    if (capture) return { [uci(attempt)]:attempt.san + ' allows ' + capture.san + '. Their ' + names[capture.piece] + ' on ' + capture.from
      + ' can take your ' + names[attempt.piece] + ' on ' + attempt.to + '.' }
    const escape = category==='Checkmates' && attempt.san.endsWith('+') && answers.find(m => m.piece==='k')
    if (escape) return { [uci(attempt)]:attempt.san + ' gives check, but the king can answer with ' + escape.san + '. Check the escape square ' + escape.to + '.' }
  }
  return {}
}

function lesson(row, category) {
  const [setup, ...line] = row.Moves.split(' ')
  const board = new Chess(row.FEN)
  const last = board.move(format(setup))
  const fen = board.fen(), side = board.turn()
  const steps = []
  let firstFork, lastTake, checkmate, chapter
  for (let index=0; index<line.length; index++) {
    const code = line[index]
    const move = board.move(format(code))
    if (index%2===1) continue
    const targets = forkTargets(board,move)
    const clue = describeStep(move,targets)
    const before = new Chess(move.before)
    if (index===line.length-1 && !move.captured && !move.promotion && !move.san.includes('+') && !move.san.endsWith('#')) {
      if (before.isCheck()) {
        clue.goal = 'Answer the check and hold on to your gain.'
        clue.hint = 'Your king is in check. Trace the squares your opponent covers before choosing an escape.'
        clue.feedback = move.piece==='k' ? 'Your king escapes the check on ' + move.to + '.' : 'Your ' + names[move.piece] + ' cuts off the check on ' + move.to + '.'
        if (lastTake) clue.feedback += ' Their ' + names[lastTake.captured] + ' is still off the board.'
      } else if (!targets.length) {
        return null
      }
    }
    const solutions = [code]
    if (board.isCheckmate()) {
      for (const candidate of before.moves({verbose:true})) {
        if (candidate.san.endsWith('#') && uci(candidate)!==code) solutions.push(uci(candidate))
      }
    }
    if (targets.length>=2 && !firstFork) firstFork = {move,targets}
    if (move.captured) lastTake = move
    if (move.san.endsWith('#')) checkmate = move
    steps.push({ solutions, ...(line[index+1] ? {reply:line[index+1]} : {}), ...clue,
      mistakes:temptingMove(before,code,category) })
  }
  if (category==='Forks') {
    if (!firstFork || !lastTake || !firstFork.targets.some(p=>p.type===lastTake.captured)) return null
    chapter = names[firstFork.move.piece] + '/' + firstFork.move.to
  } else if (category==='Captures') {
    if (!lastTake || lastTake.captured==='p') return null
    chapter = names[lastTake.captured] + '/' + lastTake.to
  } else {
    if (!checkmate) return null
    chapter = names[checkmate.piece] + '/' + checkmate.to
  }
  return {
    id:'lichess-' + row.PuzzleId.toLowerCase(), lichessId:row.PuzzleId, chapter, category,
    difficulty:Number(row.Rating)<1300?'Easy':'Tricky', rating:Number(row.Rating), source:'Lichess',
    sourceUrl:'https://lichess.org/training/' + row.PuzzleId, gameUrl:row.GameUrl, themes:row.Themes.split(' '),
    fen, sourceFen:row.FEN, setup, line, side, 
    goal:category==='Checkmates'?'Find mate in two moves.':category==='Forks'?'Find the double attack and collect the payoff.':'Find the loose piece and finish the exchange.',
    intro:(side==='w'?'Black':'White') + ' just played ' + last.san + '.',
    hint:steps[0].hint, explanation:steps.at(-1).feedback, solutions:steps[0].solutions, steps
  }
}

let fields
const selected = [], used = new Set(), scenes = new Set(), groups = new Map()
const counts = { Forks:0, Checkmates:0, Captures:0 }
const titles = { Forks:'Double attack', Checkmates:'King hunt', Captures:'Loose pieces' }
for await (const raw of read) {
  if (!fields) { fields=raw.split(','); continue }
  const values=raw.split(',')
  if (fields.length!==values.length) continue
  const row=Object.fromEntries(fields.map((field,i)=>[field,values[i]]))
  const rating=Number(row.Rating), themes=row.Themes.split(' '), plies=row.Moves.split(' ').length-1
  if (rating<650 || rating>1800 || Number(row.RatingDeviation)>100 || Number(row.Popularity)<90 || Number(row.NbPlays)<80) continue
  if (plies!==3 && plies!==5) continue
  const category=themes.includes('mateIn2')?'Checkmates':themes.includes('fork')?'Forks':themes.includes('hangingPiece')?'Captures':null
  if (!category) continue
  const group=[category,rating<1300?'Easy':'Tricky',row.FEN.split(' ')[1]].join('/')
  if ((groups.get(group)||0)>=8 || used.has(row.PuzzleId.toLowerCase())) continue
  const item=lesson(row,category)
  if (!item) continue
  const scene = category + '/' + item.chapter
  if (scenes.has(scene)) continue
  scenes.add(scene)
  delete item.chapter
  item.title = titles[category] + ' · ' + String(++counts[category]).padStart(2,'0')
  selected.push(item)
  used.add(item.lichessId.toLowerCase())
  groups.set(group,(groups.get(group)||0)+1)
  if (selected.length===96) break
}
if (selected.length!==96) throw Error('Read more rows to fill the selection.')
process.stdout.write('// Derived from the CC0 Lichess puzzle database. See LICHESS-CREDITS.txt.\nexport const lichessPuzzles = [\n')
for (const item of selected) process.stdout.write('  ' + JSON.stringify(item) + ',\n')
process.stdout.write(']\n')
