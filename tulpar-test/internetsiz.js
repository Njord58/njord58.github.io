// İnternetsiz oynama. Tarayıcı bu dosyayı sayfadan ayrı çalıştırır ve sayfanın dosya isteklerini buraya sorar.
// Oyunun dosyaları inerken bir kopyası cihazda saklanır.
//   İnternet yoksa ya da çok yavaşsa: oyun cihazdaki kopyadan açılır.
//   İnternet varsa ve sürüm aynıysa: yine cihazdaki kopya kullanılır, boşuna indirilmez.
//   Sitede yeni sürüm varsa: yenisi iner. Tamamı inmeden eski kopya silinmez, sürümler birbirine karışmaz.
var DOSYALAR = ["./", "tulpar.webmanifest", "gonder.js", "ikon-192.png", "ikon-512.png", "ikon-dolu-512.png", "ikon-iphone.png",
  "Build/Tulpar-web.loader.js", "Build/Tulpar-web.data.unityweb", "Build/Tulpar-web.framework.js.unityweb", "Build/Tulpar-web.wasm.unityweb"
].map(function (d) { return new URL(d, self.registration.scope).href; });
// Aynı sitede oyunun başka bir kopyası da durabilir (test sürümü): kopyalar klasör adıyla ayrılır, birbirini silmez.
var DEFTER = "tulpar-defter", ON = "tulpar-" + new URL(self.registration.scope).pathname + "-", BEKLEME = 4000;
var acilis = null; // Bu açılışta dosyaların nereden verileceği

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (o) { o.waitUntil(self.clients.claim()); });

// Dosyanın kimliği. Site güncellenince değişir.
function kimlik(yanit) {
  var b = yanit.headers;
  return (b.get("etag") || b.get("last-modified") + " " + b.get("content-length")).replace(/^W\//, "").replace("-gzip", "");
}

// Cihazda tamamı duran sürüm: { ad, kimlikler }. Yoksa null.
async function cihazdaki() {
  var y = await (await caches.open(DEFTER)).match(self.registration.scope);
  var d = y ? await y.json() : null;
  return d && await caches.has(d.ad) ? d : null;
}

// Sitedeki sürüm: her dosyanın kimliği sorulur, dosyanın kendisi inmez. Ulaşılamazsa null.
async function sitedeki(sure) {
  var kes = new AbortController(), saat = sure ? setTimeout(function () { kes.abort(); }, sure) : 0;
  try {
    var k = await Promise.all(DOSYALAR.map(async function (d) {
      var y = await fetch(d, { method: "HEAD", cache: "no-cache", signal: kes.signal });
      if (!y.ok) throw new Error(d);
      return kimlik(y);
    }));
    var ozet = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k.join())));
    return { ad: ON + Array.from(ozet.slice(0, 8)).join("-"), kimlikler: k };
  } catch (e) { return null; } finally { clearTimeout(saat); }
}

async function sec() {
  var eski = await cihazdaki(), yeni = await sitedeki(eski ? BEKLEME : 0);
  return { eski: eski, yeni: yeni && (!eski || yeni.ad !== eski.ad) ? yeni : null };
}

// Dosyayı bu açılışın sürümünden verir. Yeni sürümse inerken saklar.
async function ver(istek, olay) {
  var a = await (acilis = acilis || sec()), url = adres(istek.url);
  if (!a.yeni) {
    var kopya = a.eski && await (await caches.open(a.eski.ad)).match(url);
    return kopya || fetch(istek);
  }
  var depo = await caches.open(a.yeni.ad), hazir = await depo.match(url);
  if (hazir) return hazir;
  var y = await fetch(url, { cache: "no-cache" });
  // İnerken site yine güncellendiyse saklanmaz.
  if (y.ok && kimlik(y) === a.yeni.kimlikler[DOSYALAR.indexOf(url)]) {
    // Cihazda yer yoksa oyun yine açılır, yalnız saklanmaz.
    olay.waitUntil(depo.put(url, y.clone()).catch(function () { }));
  }
  return y;
}

// Oyun açıldıktan sonra: eksik kalan küçük dosyalar iner, sürüm tamamsa deftere yazılır, eskisi silinir.
async function tamamla() {
  var a = await (acilis = acilis || sec());
  if (!a.yeni) return;
  var depo = await caches.open(a.yeni.ad);
  for (var i = 0; i < DOSYALAR.length; i++) {
    if (await depo.match(DOSYALAR[i])) continue;
    var y = await fetch(DOSYALAR[i], { cache: "no-cache" });
    if (!y.ok || kimlik(y) !== a.yeni.kimlikler[i]) return;
    await depo.put(DOSYALAR[i], y);
  }
  await (await caches.open(DEFTER)).put(self.registration.scope, new Response(JSON.stringify(a.yeni)));
  acilis = Promise.resolve({ eski: a.yeni, yeni: null });
  // Defterde yazılı kopyalar kullanımdadır. Bu klasörün öteki kopyaları ve klasör adı taşımayan ilk sürümün artıkları silinir.
  var defter = await caches.open(DEFTER), dolu = await Promise.all((await defter.keys()).map(async function (k) { return (await (await defter.match(k)).json()).ad; }));
  await Promise.all((await caches.keys()).filter(function (c) { return (c.indexOf(ON) === 0 || /^tulpar-\d/.test(c)) && dolu.indexOf(c) < 0; }).map(function (c) { return caches.delete(c); }));
}

function adres(url) { return url.split(/[?#]/)[0].replace(/\/index\.html$/, "/"); }

self.addEventListener("fetch", function (o) {
  if (o.request.method !== "GET" || DOSYALAR.indexOf(adres(o.request.url)) < 0) return;
  if (o.request.mode === "navigate") acilis = null; // Her açılışta sürüme yeniden bakılır.
  o.respondWith(ver(o.request, o));
});

self.addEventListener("message", function (o) {
  if (o.data === "tamamla") o.waitUntil(tamamla().catch(function () { }));
});
