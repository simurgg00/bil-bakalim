const http = require('http');
const fs = require('fs');
const path = require('path');

const KULLANICI = process.env.TIKTOK_USERNAME || 'ssimurgg'; // yayın açan TikTok hesabı
const istemciler = new Set();
let bagli = false;

const gonder = (veri) => istemciler.forEach((r) => r.write(`data: ${JSON.stringify(veri)}\n\n`));
const durum = (d) => { bagli = d; gonder({ tip: 'durum', bagli }); };

const kimlik = (d) => { const u = d.user || {}; return String(d.uniqueId || u.uniqueId || u.displayId || u.userId || u.id || u.nickname || ''); };
const isim = (d) => { const u = d.user || {}; return d.nickname || u.nickname || kimlik(d); };

async function baglan() {
  const { TikTokLiveConnection } = await import('tiktok-live-connector');
  const tiktok = new TikTokLiveConnection(KULLANICI, { signApiKey: process.env.SIGN_API_KEY });
  let bitti = false;
  const tekrar = () => { if (bitti) return; bitti = true; durum(false); setTimeout(baglan, 15000); };
  tiktok.on('chat', (d) => {
    const metin = d.comment || d.content || '';
    console.log('YORUM:', kimlik(d), '|', isim(d), '|', metin);
    gonder({ tip: 'yorum', id: kimlik(d), ad: isim(d), metin });
  });
  // Hediye = sadece destek tablosu; oyunu etkilemez. Seri hediyelerde yalnızca bitişi say.
  tiktok.on('gift', (d) => {
    if (d.giftType === 1 && !d.repeatEnd) return;
    gonder({ tip: 'hediye', id: kimlik(d), ad: isim(d), elmas: (d.diamondCount || 0) * (d.repeatCount || 1) });
  });
  tiktok.on('disconnected', tekrar);
  tiktok.on('streamEnd', tekrar);
  tiktok.on('error', (e) => console.log('Hata:', e.message || e));
  tiktok.connect().then(() => durum(true)).catch((e) => { console.log('Bağlanamadı:', e.message || e); tekrar(); });
}

// Tam ekran düğmesi: sayfaya sunucu tarafından eklenir
const TAM_EKRAN = '<div id="tamEkran" style="display:none;position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.85);color:#fff;font:700 28px sans-serif;align-items:center;justify-content:center;text-align:center;cursor:pointer">Dokun, tam ekran olsun</div>'
  + '<script>(function(){var k=document.getElementById("tamEkran");'
  + 'var tam=function(){return document.fullscreenElement||document.webkitFullscreenElement;};'
  + 'var goster=function(){if(!tam())k.style.display="flex";};'
  + 'k.addEventListener("click",function(){var e=document.documentElement;var f=e.requestFullscreen||e.webkitRequestFullscreen;if(f)f.call(e);k.style.display="none";});'
  + 'document.addEventListener("fullscreenchange",function(){if(!tam())goster();});'
  + 'var es=new EventSource("/olaylar");'
  + 'es.onmessage=function(m){try{var d=JSON.parse(m.data);if(d.tip==="durum"&&d.bagli)goster();}catch(x){}};'
  + '})();</script>';

let sayfa = null;
function sayfayiHazirla() {
  let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
  const i = html.lastIndexOf('</body>');
  html = i >= 0 ? html.slice(0, i) + TAM_EKRAN + html.slice(i) : html + TAM_EKRAN;
  sayfa = Buffer.from(html, 'utf8');
}

setInterval(() => istemciler.forEach((r) => r.write(': ping\n\n')), 25000); // bağlantı kopmasın

http.createServer((req, res) => {
  if (req.url === '/olaylar') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    });
    istemciler.add(res);
    res.write(`data: ${JSON.stringify({ tip: 'durum', bagli })}\n\n`);
    req.on('close', () => istemciler.delete(res));
    return;
  }
  if (!sayfa) sayfayiHazirla();
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': sayfa.length });
  res.end(sayfa);
}).listen(process.env.PORT || 3000, baglan);
