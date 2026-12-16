'use strict';
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const { createGame, playTurn, passTurn, publicGame } = require('./game');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const rooms = new Map();
const socketToPlayer = new Map();
app.use(express.static('public'));
app.get('/health', (_req,res)=>res.json({ok:true,rooms:rooms.size}));

function roomCode() {
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code=Array.from({length:5},()=>chars[Math.floor(Math.random()*chars.length)]).join(''); } while(rooms.has(code));
  return code;
}
function emitRoom(room) {
  for (const p of room.players) {
    const socket = io.sockets.sockets.get(p.socketId);
    if (socket) socket.emit('state', { roomCode: room.code, game: room.game ? publicGame(room.game,p.id) : null, players: room.players.map(x=>({id:x.id,name:x.name,connected:x.connected,score:room.scores?.[x.id]||0})), mode:room.mode, started:!!room.game });
  }
}
function error(socket, message) { socket.emit('notice', {type:'error',message}); }
function findPlayer(socket) {
  const ref=socketToPlayer.get(socket.id); if(!ref) return null;
  const room=rooms.get(ref.roomCode); if(!room) return null;
  const player=room.players.find(p=>p.id===ref.playerId);
  return player ? {room,player}:null;
}

io.on('connection', socket => {
  socket.on('createRoom', ({name,mode}) => {
    name=String(name||'玩家').trim().slice(0,16)||'玩家';
    mode=Number(mode);
    if (![9,13].includes(mode)) return error(socket,'请选择9张或13张模式');
    const code=roomCode(), id=crypto.randomUUID();
    const room={code,mode,players:[{id,name,socketId:socket.id,connected:true}],game:null,previousBigWinnerId:null,scores:{[id]:0},settledGame:null};
    rooms.set(code,room); socketToPlayer.set(socket.id,{roomCode:code,playerId:id});
    socket.emit('joined',{roomCode:code,playerId:id}); emitRoom(room);
  });
  socket.on('joinRoom', ({name,roomCode:code}) => {
    code=String(code||'').trim().toUpperCase();
    const room=rooms.get(code);
    if(!room) return error(socket,'房间不存在，请检查房间号');
    if(room.game) return error(socket,'游戏已经开始，暂时不能加入');
    if(room.players.length>=4) return error(socket,'房间已满');
    name=String(name||'玩家').trim().slice(0,16)||'玩家';
    const id=crypto.randomUUID(); room.players.push({id,name,socketId:socket.id,connected:true}); room.scores[id]=0;
    socketToPlayer.set(socket.id,{roomCode:code,playerId:id});
    socket.emit('joined',{roomCode:code,playerId:id}); emitRoom(room);
  });
  socket.on('startGame', () => {
    const ref=findPlayer(socket); if(!ref) return error(socket,'请先加入房间');
    const {room}=ref;
    if(room.players.length!==4) return error(socket,'需要4位玩家全部到齐才能开始');
    if(room.game && !room.game.finished) return error(socket,'本局尚未结束');
    room.game=createGame(room,room.mode,Math.random,room.previousBigWinnerId); emitRoom(room);
  });
  socket.on('play', ({cards}) => {
    const ref=findPlayer(socket); if(!ref) return error(socket,'请先加入房间');
    try { if(!ref.room.game) throw new Error('游戏尚未开始'); playTurn(ref.room.game,ref.player.id,cards||[]); if(ref.room.game.finished && ref.room.game.result && ref.room.settledGame!==ref.room.game) { const result=ref.room.game.result; ref.room.previousBigWinnerId=result.bigWinner; for (const [id,delta] of Object.entries(result.deltas)) ref.room.scores[id]=(ref.room.scores[id]||0)+delta; ref.room.settledGame=ref.room.game; } emitRoom(ref.room); }
    catch(e){ error(socket,e.message); }
  });
  socket.on('pass', () => {
    const ref=findPlayer(socket); if(!ref) return error(socket,'请先加入房间');
    try { if(!ref.room.game) throw new Error('游戏尚未开始'); passTurn(ref.room.game,ref.player.id); emitRoom(ref.room); }
    catch(e){ error(socket,e.message); }
  });
  socket.on('disconnect', () => {
    const ref=socketToPlayer.get(socket.id); socketToPlayer.delete(socket.id); if(!ref) return;
    const room=rooms.get(ref.roomCode); if(!room) return;
    const player=room.players.find(p=>p.id===ref.playerId); if(player){player.connected=false; player.socketId=null;}
    emitRoom(room);
    if(room.players.every(p=>!p.connected) && (!room.game || room.game.finished)) rooms.delete(room.code);
  });
});
server.listen(PORT,()=>console.log(`Big Two server listening on http://localhost:${PORT}`));
