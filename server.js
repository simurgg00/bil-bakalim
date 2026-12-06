const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebcastPushConnection, signatureProvider } = require('tiktok-live-connector');

const SIGN_KEY = process.env.SIGN_API_KEY;
// Euler Stream imza anahtarı (sürüme göre farklı yollarla verilir, çökmesin diye korumalı)
try {
  if (signatureProvider && signatureProvider.config) {
    signatureProvider.config.extraParams = { ...(signatureProvider.config.extraParams || {}), apiKey: SIGN_KEY };
  }
} catch (e) { console.log('İmza ayarı atlandı:', e.message); }

const KULLANICI = process.env.TIKTOK_USERNAME || 'ssimurgg'; // yayın açan TikTok hesabı
const istemciler = new Set();
let bagli = false;

const gonder = (veri) => istemciler.forEach((r) => r.write(`data: ${JSON.stringify(veri)}\n\n`));
const durum = (d) => { bagli = d; gonder({ tip: 'durum', bagli }); };

function baglan() {
  const tiktok = new WebcastPushConnection(KULLANICI, { signProviderOptions: { params: { apiKey: SIGN_KEY } } });
  let bitti = false;
  const tekrar = () => { if (bitti) return; bitti = true; durum(false); setTimeout(baglan, 15000); };
  tiktok.on('chat', (d) => gonder({ tip: 'yorum', id: d.uniqueId, ad: d.nickname || d.uniqueId, metin: d.comment }));
  // Hediye = sadece destek tablosu; oyunu etkilemez. Seri hediyelerde yalnızca bitişi say.
  tiktok.on('gift', (d) => { if (d.giftType === 1 && !d.repeatEnd) return; gonder({ tip: 'hediye', id: d.uniqueId, ad: d.nickname || d.uniqueId, elmas: (d.diamondCount || 0) * (d.repeatCount || 1) }); });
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
