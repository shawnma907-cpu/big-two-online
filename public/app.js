const socket = io();
const $ = id => document.getElementById(id);
let roomCode = null, playerId = null, state = null, selected = new Set();
const suitGlyph = {D:'♦',C:'♣',H:'♥',S:'♠'};
const redSuits = new Set(['D','H']);
function cardLabel(id){const suit=id.slice(-1),rank=id.slice(0,-1);return `${rank}${suitGlyph[suit]}`;}
function cardNode(id, selectable=false){const suit=id.slice(-1),el=document.createElement('div');el.className='card'+(redSuits.has(suit)?' red':'');el.textContent=cardLabel(id);if(selectable){if(selected.has(id))el.classList.add('selected');el.onclick=()=>{selected.has(id)?selected.delete(id):selected.add(id);renderHand();};}return el;}
function showNotice(msg){$('notice').textContent=msg||'';}
socket.on('connect',()=>$('connection').textContent='已连接');
socket.on('disconnect',()=>$('connection').textContent='连接断开');
socket.on('notice',n=>showNotice(n.message));
socket.on('joined',d=>{roomCode=d.roomCode;playerId=d.playerId;$('lobby').classList.add('hidden');$('table').classList.remove('hidden');$('roomCode').textContent=roomCode;showNotice('已进入房间，等待其他玩家加入');});
socket.on('state',d=>{roomCode=d.roomCode;state=d;$('lobby').classList.add('hidden');$('table').classList.remove('hidden');$('roomCode').textContent=roomCode;$('modeLabel').textContent=d.mode+'张模式';render();});
$('create').onclick=()=>socket.emit('createRoom',{name:$('name').value,mode:Number($('mode').value)});
$('join').onclick=()=>socket.emit('joinRoom',{name:$('name').value,roomCode:$('roomInput').value});
$('copy').onclick=()=>navigator.clipboard?.writeText(roomCode).then(()=>showNotice('房间号已复制'));
$('start').onclick=()=>socket.emit('startGame');
$('pass').onclick=()=>{socket.emit('pass');selected.clear();};
$('play').onclick=()=>{if(!selected.size)return showNotice('请先选择要出的牌');socket.emit('play',{cards:[...selected]});selected.clear();};
function render(){if(!state)return;const players=state.players||[];const game=state.game;$('players').innerHTML='';players.forEach((p,i)=>{const div=document.createElement('div');const isTurn=!!game&&!game.finished&&game.turn===p.id;div.className='player'+(p.id===playerId?' me':'')+(isTurn?' active-turn':'');const count=game?game.players.find(x=>x.id===p.id)?.cardCount:null;div.innerHTML=`<strong>${escapeHtml(p.name)}${p.id===playerId?'（我）':''}${isTurn?'　🟢 正在出牌':''}</strong><div class="muted">${p.connected?'在线':'断线'}${count===null?'':' · '+count+'张牌'} · 积分：${Number(p.score||0)}</div>`;$('players').appendChild(div);});
$('start').disabled=players.length!==4||!!(game&&!game.finished);$('start').textContent=game&&game.finished?'再开一局':'开始游戏';
if(!game){$('turnText').textContent=players.length+'/4 位玩家已加入';$('trick').textContent='等待房主开始游戏';$('hand').innerHTML='';$('pass').disabled=true;$('play').disabled=true;$('result').innerHTML='';return;}
const me=game.players.find(p=>p.id===playerId);$('turnText').textContent=game.finished?'本局结束':(game.turn===playerId?'轮到你出牌':'等待 '+(game.players.find(p=>p.id===game.turn)?.name||'玩家')+' 出牌');
$('trick').innerHTML='';if(game.trick){game.trick.cards.forEach(id=>$('trick').appendChild(cardNode(id)));}else $('trick').textContent='新一轮，请领出';
$('pass').disabled=game.finished||game.turn!==playerId||!game.trick;$('play').disabled=game.finished||game.turn!==playerId;
renderHand();renderResult(game);
}
function renderHand(){if(!state?.game)return;const me=state.game.players.find(p=>p.id===playerId);$('hand').innerHTML='';(me?.hand||[]).forEach(id=>$('hand').appendChild(cardNode(id,true)));}
function renderResult(game){if(!game.finished||!game.result){$('result').innerHTML='';return;}const r=game.result;let html=`<h3>结算：${r.type==='threeToOne'?'3归1':'大赢家 + 小赢家'}</h3><p>大赢家：${escapeHtml(game.players.find(p=>p.id===r.bigWinner)?.name||'')}</p>`;if(r.smallWinner)html+=`<p>小赢家：${escapeHtml(game.players.find(p=>p.id===r.smallWinner)?.name||'')}</p>`;html+='<table><tr><th>玩家</th><th>剩余牌</th><th>基础罚倍</th><th>未出2罚倍</th><th>本局积分</th></tr>';r.stats.forEach(s=>{const p=game.players.find(x=>x.id===s.id);html+=`<tr><td>${escapeHtml(p?.name||'')}</td><td>${s.remaining}</td><td>${s.base}</td><td>${s.twos}</td><td>${r.deltas[s.id]>0?'+':''}${r.deltas[s.id]}</td></tr>`;});html+='</table>';$('result').innerHTML=html;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
