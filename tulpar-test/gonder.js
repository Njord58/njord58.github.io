// Test demosunun kaydını Google tablosuna gönderir. Yalnız test sitesinde bulunur, ana oyunda yoktur.
// Satırlar önce tarayıcıda saklanır, alındığı doğrulanınca silinir. İnternet kesilirse bekler, gelince sürer.
// Aynı satır iki kez giderse tablo ikincisini almaz (Kod.gs, "sira").
window.TulparTest = (function () {
  var ADRES = "https://script.google.com/macros/s/AKfycbyCcHLqqSdMUSXwxON9iEY7HCC6bSzkzJwGbtmtAoc2XVEIY6UG1O7qDiRtMLZDEFlQ/exec", YER = "tulpar.demo.kuyruk", SATIR = 150, HARF = 45000;
  var k = { satirlar: [], ozetler: {}, basliklar: {} }; // satirlar: [kod, tablo, satır]
  var sahip = false; // Kuyruğu yalnız bir sekme yönetir
  var yolda = false, hata = 0, saat = 0, sakSaat = 0;

  function sakla() {
    clearTimeout(sakSaat); sakSaat = 0;
    if (!sahip) return;
    try { localStorage.setItem(YER, JSON.stringify(k)); } catch (e) { }
  }
  function sonraSakla() { if (!sakSaat) sakSaat = setTimeout(sakla, 1000); }

  // Sıradaki paket: tek kişinin satırları, sırası bozulmadan.
  function paket() {
    var kod = k.satirlar.length ? k.satirlar[0][0] : Object.keys(k.ozetler)[0];
    if (!kod) return null;
    var l = [], boy = 0;
    for (var i = 0; i < k.satirlar.length && l.length < SATIR; i++) {
      var s = k.satirlar[i];
      if (s[0] !== kod || l.length && boy + s[2].length > HARF) break;
      boy += s[2].length; l.push([s[1], s[2]]);
    }
    return { kod: kod, basliklar: k.basliklar, satirlar: l, ozet: k.ozetler[kod] || null };
  }

  function kur(sn) { clearTimeout(saat); saat = setTimeout(gonder, sn * 1000); }
  // Bir sınıf aynı anda oynarsa istekler üst üste binmesin diye aralık kişiden kişiye değişir.
  function ara() { return 35 + Math.random() * 20; }

  function gonder() {
    clearTimeout(saat);
    if (yolda || !sahip || !ADRES) return;
    var p = paket();
    if (!p) return kur(ara());
    yolda = true;
    var kes = new AbortController(), sure = setTimeout(function () { kes.abort(); }, 30000);
    // text/plain: Google betiği başka türde isteğin ön sorusuna cevap veremez.
    fetch(ADRES, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(p), signal: kes.signal })
      .then(function (y) { return y.json(); })
      .then(function (y) {
        if (!y.tamam) throw new Error(y.hata || "alınmadı");
        k.satirlar.splice(0, p.satirlar.length);
        // Beklerken yeni özet geldiyse o kalır.
        if (k.ozetler[p.kod] === p.ozet) delete k.ozetler[p.kod];
        hata = 0; sakla();
      })
      .catch(function (e) { hata++; console.log("Kayıt gönderilemedi: " + e.message); })
      .then(function () {
        clearTimeout(sure); yolda = false;
        kur(hata ? Math.min(60, 8 * hata) : k.satirlar.length >= SATIR || acele && kalan() ? 0.5 : ara());
        if (!kalan()) acele = false;
      });
  }
  var acele = false;
  // kod verilirse yalnız o kişinin kalanı
  function kalan(kod) {
    if (!ADRES || !sahip) return 1;
    if (kod) return k.satirlar.filter(function (s) { return s[0] === kod; }).length + (k.ozetler[kod] ? 1 : 0);
    return k.satirlar.length + Object.keys(k.ozetler).length;
  }

  // Sayfa kapanırken ya da arkaya geçerken son satırlar cevap beklenmeden yollanır. Kuyruktan silinmez, dönülürse yeniden gider.
  document.addEventListener("visibilitychange", function () {
    if (!sahip) return;
    if (document.visibilityState !== "hidden") { if (kalan()) kur(1); return; }
    sakla();
    var p = ADRES && !yolda && paket();
    if (p) try { navigator.sendBeacon(ADRES, JSON.stringify(p)); } catch (e) { }
  });
  window.addEventListener("online", function () { hata = 0; kur(1); });

  function basla() {
    sahip = true;
    try { k = JSON.parse(localStorage.getItem(YER)) || k; } catch (e) { }
    kur(kalan() ? 3 : ara());
  }
  // İki sekme aynı kayda yazarsa satırlar karışır: ikincisi bekler, birincisi kapanınca kendiliğinden açılır.
  if (navigator.locks) navigator.locks.request("tulpar-test", { ifAvailable: true }, function (kilit) {
    if (kilit) { basla(); return new Promise(function () { }); }
    var d = document.createElement("div");
    d.id = "ikinciSekme";
    d.style.cssText = "position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:#101F27;color:#EEE8DA;font:20px system-ui,sans-serif;text-align:center";
    d.textContent = "Oyun başka bir sekmede zaten açık. O sekmeden devam et ya da onu kapat, oyun burada açılır.";
    (document.body || document.documentElement).appendChild(d);
    navigator.locks.request("tulpar-test", function () { location.reload(); });
  }); else basla();

  return {
    satir: function (kod, tablo, basliklar, satir) { k.basliklar[tablo] = basliklar; k.satirlar.push([kod, tablo, satir]); sonraSakla(); },
    ozet: function (kod, basliklar, degerler) { k.ozetler[kod] = [basliklar, degerler]; sonraSakla(); },
    kalan: kalan,
    hemen: function () { acele = true; sakla(); kur(0); }
  };
})();
