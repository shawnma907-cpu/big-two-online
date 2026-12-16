'use strict';

const SUITS = ['D', 'C', 'H', 'S']; // ♦ < ♣ < ♥ < ♠
const RANKS_13 = ['3','4','5','6','7','8','9','10','J','Q','K','A','2'];
const RANKS_9 = ['3','4','5','6','7','8','9','A','2'];
const SUIT_VALUE = Object.fromEntries(SUITS.map((s, i) => [s, i]));

function rankOrder(mode) { return mode === 9 ? RANKS_9 : RANKS_13; }
function rankValue(rank, mode) { return rankOrder(mode).indexOf(rank); }
function cardId(card) { return `${card.rank}${card.suit}`; }
function parseCard(id) {
  const suit = id.slice(-1);
  const rank = id.slice(0, -1);
  if (!SUITS.includes(suit) || !RANKS_13.includes(rank)) throw new Error(`Invalid card: ${id}`);
  return { rank, suit };
}
function compareCards(a, b, mode) {
  return rankValue(a.rank, mode) - rankValue(b.rank, mode) || SUIT_VALUE[a.suit] - SUIT_VALUE[b.suit];
}
function makeDeck(mode) {
  const ranks = rankOrder(mode);
  return SUITS.flatMap(suit => ranks.map(rank => ({ rank, suit })));
}
function shuffle(array, rng = Math.random) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function sortCards(cards, mode) { return [...cards].sort((a, b) => compareCards(a, b, mode)); }

function straightHigh(cards, mode) {
  const vals = cards.map(c => rankValue(c.rank, mode)).sort((a,b) => a-b);
  if (new Set(vals).size !== 5) return null;
  // A-2-3-4-5 is the special low straight in both modes.
  const ranks = rankOrder(mode);
  const lowAce = ['A','2','3','4','5'];
  if (lowAce.every(r => ranks.includes(r)) && lowAce.every(r => cards.some(c => c.rank === r))) return rankValue('2', mode);
  if (vals.every((v, i) => i === 0 || v === vals[i-1] + 1)) return vals[4];
  return null;
}
function classify(cards, mode) {
  if (!Array.isArray(cards) || ![1,2,3,5].includes(cards.length)) return null;
  const sorted = sortCards(cards, mode);
  if (cards.length === 1) return { type: 'single', length: 1, key: [rankValue(sorted[0].rank, mode), SUIT_VALUE[sorted[0].suit]] };
  const counts = new Map();
  for (const c of cards) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  const groups = [...counts.entries()].sort((a,b) => b[1]-a[1] || rankValue(b[0], mode)-rankValue(a[0], mode));
  if (cards.length === 2 && groups.length === 1) {
    const pair = cards.slice().sort((a,b) => compareCards(b,a,mode));
    return { type: 'pair', length: 2, key: [rankValue(pair[0].rank, mode), SUIT_VALUE[pair[0].suit]] };
  }
  if (cards.length === 3 && groups.length === 1) {
    return { type: 'triple', length: 3, key: [rankValue(groups[0][0], mode)] };
  }
  if (cards.length !== 5) return null;
  const flush = cards.every(c => c.suit === cards[0].suit);
  const high = straightHigh(cards, mode);
  if (flush && high !== null) {\n    const top = cards.reduce((best, c) => compareCards(c, best, mode) > 0 ? c : best);\n    return { type: 'straightFlush', length: 5, key: [high, SUIT_VALUE[top.suit]] };\n  }
  if (groups[0][1] === 4) return { type: 'fourKind', length: 5, key: [rankValue(groups[0][0], mode), rankValue(groups[1][0], mode)] };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { type: 'fullHouse', length: 5, key: [rankValue(groups[0][0], mode), rankValue(groups[1][0], mode)] };
  if (flush) {
    const descending = sortCards(cards, mode).reverse();
    return { type: 'flush', length: 5, key: [SUIT_VALUE[cards[0].suit], ...descending.map(c => rankValue(c.rank, mode)), ...descending.map(c => SUIT_VALUE[c.suit])] };
  }
  if (high !== null) {\n    const top = cards.reduce((best, c) => compareCards(c, best, mode) > 0 ? c : best);\n    return { type: 'straight', length: 5, key: [high, SUIT_VALUE[top.suit]] };\n  }
  return null;
}
const FIVE_ORDER = { straight: 1, flush: 2, fullHouse: 3, fourKind: 4, straightFlush: 5 };
function compareKey(a, b) {
  for (let i = 0; i < Math.max(a.length,b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}
function comparePlays(aCards, bCards, mode) {
  const a = classify(aCards, mode), b = classify(bCards, mode);
  if (!a || !b || a.length !== b.length) return false;
  if (a.length === 5 && FIVE_ORDER[a.type] !== FIVE_ORDER[b.type]) return FIVE_ORDER[a.type] > FIVE_ORDER[b.type];
  if (a.type !== b.type) return false;
  return compareKey(a.key, b.key) > 0;
}
function validatePlay(cards, mode, player, isOpeningLead) {
  if (!Array.isArray(cards) || !classify(cards, mode)) return '牌型不合法';
  if (mode === 9 && !player.hasPlayed && cards.some(c => c.rank === '2')) return '9张模式：每位玩家第一次出牌不能包含2';
  if (isOpeningLead && !cards.some(c => c.rank === '3' && c.suit === 'D')) return '首手必须包含方块3';
  return null;
}
function basePenalty(remaining, mode) {
  // 一张牌不在基础罚倍区间内，按0倍处理；未出2仍单独计罚。
  if (remaining <= 1) return 0;
  if (mode === 13) {
    if (remaining <= 7) return 1;
    if (remaining <= 9) return 2;
    if (remaining <= 12) return 3;
    return 4;
  }
  if (remaining <= 5) return 1;
  if (remaining <= 8) return 2;
  return 3;
}
function twosPenalty(hand) {
  const values = { D: 1, C: 2, H: 3, S: 4 };
  return hand.filter(c => c.rank === '2').reduce((sum,c) => sum + values[c.suit], 0);
}
function settleGame(players, mode) {
  // players: [{id, hand:[card,...]}], in original seat order; winner is hand-empty.
  const winner = players.find(p => p.hand.length === 0);
  if (!winner) throw new Error('Cannot settle before a player has finished');
  const others = players.filter(p => p.id !== winner.id);
  const stats = others.map(p => ({ id: p.id, remaining: p.hand.length, base: basePenalty(p.hand.length, mode), twos: twosPenalty(p.hand) }));
  const threeToOne = stats.every(s => s.remaining === 1) || stats.every(s => s.base >= 2);
  const deltas = Object.fromEntries(players.map(p => [p.id, 0]));
  if (threeToOne) {
    const total = stats.reduce((n,s) => n + s.base + s.twos, 0);
    deltas[winner.id] += total;
    for (const s of stats) deltas[s.id] -= s.base + s.twos;
    return { type: 'threeToOne', bigWinner: winner.id, smallWinner: null, stats, deltas };
  }
  // Small winner is selected from the remaining three. If exactly one has base < 2, they qualify.
  // If all three have base 1, fewest cards wins; ties go to the lower remaining hand by card order.
  const underTwo = stats.filter(s => s.base < 2);
  let small;
  if (underTwo.length === 1) small = underTwo[0];
  else {
    const candidates = underTwo.length ? underTwo : stats;
    small = [...candidates].sort((a,b) => a.remaining - b.remaining || compareHandsByLowest(players.find(p=>p.id===a.id).hand, players.find(p=>p.id===b.id).hand, mode))[0];
  }
  const losers = stats.filter(s => s.id !== small.id);
  const lowBase = Math.min(...losers.map(s => s.base));
  const highBase = Math.max(...losers.map(s => s.base));
  const allTwos = stats.reduce((n,s) => n + s.twos, 0);
  deltas[winner.id] += highBase + allTwos;
  deltas[small.id] += lowBase;
  for (const s of stats) deltas[s.id] -= s.twos + (s.id === small.id ? 0 : s.base);
  const balance = Object.values(deltas).reduce((a,b)=>a+b,0);
  if (balance !== 0) throw new Error(`Settlement is not zero-sum: ${balance}`);
  return { type: 'twoWinners', bigWinner: winner.id, smallWinner: small.id, stats, deltas };
}
function compareHandsByLowest(a,b,mode) {
  const aa = sortCards(a,mode), bb = sortCards(b,mode);
  for (let i=0;i<Math.min(aa.length,bb.length);i++) {
    const d = compareCards(aa[i],bb[i],mode);
    if (d) return d; // lower hand sorts first
  }
  return aa.length-bb.length;
}

function createGame(room, mode, rng = Math.random, starterId = null) {
  const deck = shuffle(makeDeck(mode), rng);
  const count = mode === 13 ? 13 : 9;
  const players = room.players.map((p, i) => ({ id: p.id, name: p.name, hand: sortCards(deck.slice(i*count,(i+1)*count),mode), hasPlayed: false, connected: p.connected !== false }));
  const diamondThreeHolder = players.find(p => p.hand.some(c => c.rank === '3' && c.suit === 'D'));
  const starter = starterId ? players.find(p => p.id === starterId) : diamondThreeHolder;
  if (!starter) throw new Error('无法确定本局首出玩家');
  // 只有房间的第一盘必须由方块3开局；之后由上一盘大赢家先出，不再要求带方块3。
  return { mode, players, turn: starter.id, trick: null, passes: 0, lastPlayer: null, openingPending: !starterId, finished: false, result: null, history: [] };
}
function playTurn(game, playerId, cardIds) {
  if (game.finished) throw new Error('本局已经结束');
  if (game.turn !== playerId) throw new Error('还没轮到你');
  const player = game.players.find(p=>p.id===playerId);
  if (!player) throw new Error('玩家不存在');
  const cards = cardIds.map(parseCard);
  const handMap = new Map(player.hand.map(c=>[cardId(c),c]));
  if (new Set(cardIds).size !== cardIds.length || cards.some(c=>!handMap.has(cardId(c)))) throw new Error('所选牌不在你的手牌中');
  const opening = game.openingPending;
  const validation = validatePlay(cards, game.mode, player, opening);
  if (validation) throw new Error(validation);
  if (game.trick && !comparePlays(cards, game.trick.cards, game.mode)) throw new Error('出的牌必须同牌型且大于上一手');
  player.hand = sortCards(player.hand.filter(c=>!cardIds.includes(cardId(c))),game.mode);
  player.hasPlayed = true;
  game.openingPending = false;
  game.trick = { cards, playerId };
  game.lastPlayer = playerId;
  game.passes = 0;
  game.history.push({ playerId, action:'play', cards: cardIds });
  if (player.hand.length === 0) {
    game.finished = true;
    game.result = settleGame(game.players, game.mode);
    return game;
  }
  game.turn = nextPlayerId(game, playerId);
  return game;
}
function passTurn(game, playerId) {
  if (game.finished) throw new Error('本局已经结束');
  if (game.turn !== playerId) throw new Error('还没轮到你');
  if (!game.trick) throw new Error('当前没有可PASS的牌');
  game.history.push({ playerId, action:'pass' });
  game.passes++;
  if (game.passes === game.players.filter(p=>p.hand.length>0).length - 1) {
    game.turn = game.lastPlayer;
    game.trick = null;
    game.passes = 0;
    return game;
  }
  game.turn = nextPlayerId(game, playerId);
  return game;
}
function nextPlayerId(game, fromId) {
  const idx = game.players.findIndex(p=>p.id===fromId);
  for (let step=1;step<=game.players.length;step++) {
    const p = game.players[(idx+step)%game.players.length];
    if (p.hand.length > 0) return p.id;
  }
  return fromId;
}
function publicGame(game, viewerId) {
  return {
    mode: game.mode, turn: game.turn, trick: game.trick ? { cards: game.trick.cards.map(cardId), playerId: game.trick.playerId } : null,
    passes: game.passes, finished: game.finished, result: game.result,
    players: game.players.map(p=>({ id:p.id, name:p.name, cardCount:p.hand.length, connected:p.connected, isMe:p.id===viewerId, hand:p.id===viewerId?p.hand.map(cardId):undefined })),
    history: game.history.slice(-30)
  };
}
module.exports = { SUITS, RANKS_13, RANKS_9, makeDeck, shuffle, classify, comparePlays, basePenalty, twosPenalty, settleGame, createGame, playTurn, passTurn, publicGame, cardId, parseCard, sortCards };
