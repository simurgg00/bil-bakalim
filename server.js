const http = require('http');
const fs = require('fs');
const path = require('path');

const KULLANICI = process.env.TIKTOK_USERNAME || 'ssimurgg'; // yayın açan TikTok hesabı
const istemciler = new Set();
let bagli = false;

const gonder = (veri) => istemciler.forEach((r) => r.write(`data: ${JSON.stringify(veri)}\n\n`));
const durum = (d) => { bagli = d; gonder({ tip: 'durum', bagli }); };

async function baglan() {
  const { TikTokLiveConnection } = await import('tiktok-live-connector');
  const tiktok = new TikTokLiveConnection(KULLANICI, { signApiKey: process.env.SIGN_API_KEY });
  let bitti = false;
  const tekrar = () => { if (bitti) return; bitti = true; durum(false); setTimeout(baglan, 15000); };
  const kimlik = (d) => d.uniqueId || (d.user && d.user.uniqueId);
  const isim = (d) => d.nickname || (d.user && d.user.nickname) || kimlik(d);
  tiktok.on('chat', (d) => { console.log('YORUM:', JSON.stringify(d).slice(0, 600)); gonder({ tip: 'yorum', id: kimlik(d), ad: isim(d), metin: d.comment }); });
  // Hediye = sadece destek tablosu; oyunu etkilemez. Seri hediyelerde yalnızca bitişi say.
  tiktok.on('gift', (d) => { if (d.giftType === 1 && !d.repeatEnd) return; gonder({ tip: 'hediye', id: kimlik(d), ad: isim(d), elmas: (d.diamondCount || 0) * (d.repeatCount || 1) }); });
  tiktok.on('disconnected', tekrar);
  tiktok.on('streamEnd', tekrar);
  tiktok.on('error', (e) => console.log('Hata:', e.message || e));
  tiktok.connect().then(() => durum(true)).catch((e) => { console.log('Bağlanamadı:', e.message || e); tekrar(); });
}

setInterval(() => istemciler.forEach((r) => r.write(': ping\n\n')), 25000); // bağlantı kopmasın

http.createServer((req, res) => {
  if (req.url === '/olaylar') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    istemciler.add(res);
    res.write(`data: ${JSON.stringify({ tip: 'durum', bagli })}\n\n`);
    req.on('close', () => istemciler.delete(res));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(res);
}).listen(process.env.PORT || 3000, baglan);
