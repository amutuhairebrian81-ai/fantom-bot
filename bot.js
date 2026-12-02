const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');

let scores = {};
let lastPlay = {};

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), browser: ['FANTOM','Chrome','1.0'] });
  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    let num = process.env.PHONE || '256700000000';
    setTimeout(async () => {
      try {
        let code = await sock.requestPairingCode(num);
        console.log('PAIRING CODE:', code);
      } catch(e){ console.log('Pairing failed', e.message) }
    }, 3000);
  }

  sock.ev.on('connection.update', (u) => {
    if (u.connection === 'open') console.log('FANTOM CONNECTED ✅');
    if (u.connection === 'close') {
      let reason = u.lastDisconnect?.error?.output?.statusCode;
      if (reason !== DisconnectReason.loggedOut) start();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    let m = messages[0];
    if (!m.message || m.key.fromMe) return;
    let jid = m.key.remoteJid;
    let text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    if (!text.startsWith('!')) return;
    let cmd = text.trim().split(' ')[0].toLowerCase();
    let sender = m.key.participant || m.key.remoteJid;

    const reply = (t) => sock.sendMessage(jid, { text: t }, { quoted: m });

    if (cmd === '!ping') reply('🏓 FANTOM ONLINE ✅\nPong! Bot is alive.');
    if (cmd === '!menu') reply('🤖 *FANTOM BOT MENU*\n\n!ping - check bot\n!menu - this menu\n!play - play game +10 points\n!leaderboard - top players\n!mystats - your points\n!owner - owner info');
    if (cmd === '!owner') reply('👑 Owner: FANTOM\n📱 256700000000');
    if (cmd === '!play') {
      let now = Date.now();
      if (now - (lastPlay[sender]||0) < 10000) return reply('⏳ Wait 10 seconds!');
      lastPlay[sender] = now;
      scores[sender] = (scores[sender]||0) + 10;
      reply(`🎮 You played! +10 points\nYour total: ${scores[sender]} points`);
    }
    if (cmd === '!mystats') reply(`📊 Your points: ${scores[sender]||0}`);
    if (cmd === '!leaderboard') {
      let list = Object.entries(scores).sort((a,b)=>b[1]-a[1]).slice(0,10);
      if (!list.length) return reply('No players yet. Type !play');
      let out = '🏆 *FANTOM LEADERBOARD*\n\n';
      list.forEach(([id,pts],i)=>{ out += `${i+1}. @${id.split('@')[0]} - ${pts} pts\n` });
      reply(out);
    }
  });
}
start();
