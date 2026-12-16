const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../src/game');
const c = s => s.split(' ').map(g.parseCard);

test('deck sizes and mode card ranks',()=>{assert.equal(g.makeDeck(13).length,52);assert.equal(g.makeDeck(9).length,36);assert.ok(!g.makeDeck(9).some(x=>['10','J','Q','K'].includes(x.rank)));});
test('five-card hierarchy',()=>{
  const straight=c('3D 4C 5H 6S 7D');
  const flush=c('3C 5C 7C 9C AC');
  const full=c('4D 4C 4H 8S 8D');
  const four=c('5D 5C 5H 5S 8D');
  const sf=c('6H 7H 8H 9H 10H');
  assert.equal(g.comparePlays(flush,straight,13),true);
  assert.equal(g.comparePlays(full,flush,13),true);
  assert.equal(g.comparePlays(four,full,13),true);
  assert.equal(g.comparePlays(sf,four,13),true);
});
test('flush compares suit before ranks',()=>{
  const clubLow=c('3C 5C 7C 9C KC');
  const diamondHigh=c('4D 6D 8D 10D QD');
  assert.equal(g.comparePlays(clubLow,diamondHigh,13),true);
});
test('A2345 is a legal low straight in both modes',()=>{
  assert.ok(g.classify(c('AD 2C 3H 4S 5D'),13));
  assert.ok(g.classify(c('AD 2C 3H 4S 5D'),9));
});
test('9-card mode straight range includes 34567 through 56789',()=>{
  for(const cards of ['3D 4C 5H 6S 7D','4D 5C 6H 7S 8D','5D 6C 7H 8S 9D']) assert.equal(g.classify(c(cards),9).type,'straight');
});
test('penalty schedules',()=>{
  assert.deepEqual([1,2,7,8,9,10,12,13].map(n=>g.basePenalty(n,13)),[0,1,1,2,2,3,3,4]);
  assert.deepEqual([1,2,5,6,8,9].map(n=>g.basePenalty(n,9)),[0,1,1,2,2,3]);
});
test('unplayed twos use suit multipliers',()=>{assert.equal(g.twosPenalty(c('2D 2C 2H 2S 3D')),10);});
test('two-winner settlement matches the confirmed example exactly',()=>{
  const players=[
    {id:'A',hand:[]},
    {id:'B',hand:c('2C 3D')},
    {id:'C',hand:c('2D 3C 4C 5C 6C 7C 8C 9C')},
    {id:'D',hand:c('2S 3H 4H 5H 6H 7H 8H 9H 10H JH')}
  ];
  const r=g.settleGame(players,13);
  assert.equal(r.type,'twoWinners');
  assert.equal(r.smallWinner,'B');
  assert.deepEqual(r.deltas,{A:10,B:0,C:-3,D:-7});
  assert.equal(Object.values(r.deltas).reduce((a,b)=>a+b,0),0);
});
test('three-to-one when all remaining players have one card',()=>{
  const players=[{id:'A',hand:[]},{id:'B',hand:c('2C')},{id:'C',hand:c('3D')},{id:'D',hand:c('4D')}];
  const r=g.settleGame(players,13);assert.equal(r.type,'threeToOne');assert.equal(r.deltas.A,2);
});


test('first round starts with the holder of diamond three',()=>{
  const room={players:[
    {id:'A',name:'A'},{id:'B',name:'B'},{id:'C',name:'C'},{id:'D',name:'D'}
  ]};
  const game=g.createGame(room,13,()=>0.25);
  const holder=game.players.find(p=>p.hand.some(card=>card.rank==='3'&&card.suit==='D'));
  assert.equal(game.turn,holder.id);
  assert.equal(game.openingPending,true);
});

test('later round can start with previous big winner without requiring diamond three',()=>{
  const room={players:[
    {id:'A',name:'A'},{id:'B',name:'B'},{id:'C',name:'C'},{id:'D',name:'D'}
  ]};
  const game=g.createGame(room,13,()=>0.25,'C');
  assert.equal(game.turn,'C');
  assert.equal(game.openingPending,false);
});
