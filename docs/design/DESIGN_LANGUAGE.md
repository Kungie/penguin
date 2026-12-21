> **Eski belge.** 2026-12-21'de 01 Arch seçildi. Geçerli tasarım dili: [ARCH.md](ARCH.md). Bu dosya yalnızca geçmiş için duruyor.

# Penguin Design Language — *Polar Night* v0.6

> v0.1 *Polar Cinema* (poster dili) poster ve markada yaşıyor. v0.2 zemini **siyah · gri · beyaz** yaptı ve dokulu gradientleri ekledi ([§11](#11-polar-night-v02-karanlık-zemin-ve-dokular)). v0.3 uygulamayı **sade bir masaüstü istemcisi** yaptı ([§12](#12-istemci-v03)). v0.4 onu **minimal bir harness**e indiriyor ([§13](#13-harness-v04-minimal)). **v0.6 yönü değiştirdi: yalnızca siyah, beyaz ve gri; beş marka adayı ([§14](#14-beş-marka-adayı-v06)).** Önceki prototipler bırakıldı. Çelişkide en yeni sürüm kazanır.

> **Flies swarm. Penguins huddle.**

Penguin'in görsel dili, moodboard'daki film posterlerinden doğdu (`design/moodboard/`) ve hedef kitleye göre bükülerek şekillendi: kendi verisine, kendi makinesine, kendi yazılımına sahip olmak isteyen; açık kaynak seven, egemenlik ve özgürlük odaklı geliştiriciler ve güvenlik araştırmacıları.

Tek cümleyle: **Her ekran bir film posteri; her poster kutup gecesinde geçiyor; posterdeki küçük figür her zaman insan, dev yapı her zaman makine.**

Token'lar: [`design/tokens.css`](../../design/tokens.css) · Prototipler: [`index.html`](../../index.html)

---

## 1. Moodboard okuması

| # | Poster | Aldığımız şey |
|---|--------|---------------|
| 01 | *We Don't Code* — kırmızı masada sineklerin bastığı klavye | Vermillion alan + fırçayla boyanmış siyah gökyüzü. Kuru, kışkırtıcı tagline tonu. **Sinek = kontrolsüz agent sürüsü** (Penguin'in karşı olduğu şey). |
| 02 | *The Orchestrator* — arıların kapladığı kulaklıklı adam | Gece mavisi + kırmızı ışık. Sürüye komuta eden insan. Tipografi: sıkı, ağır, krem serif. |
| 03 | *Muse Video 2* — yağmurda otobüs durağı | Sıcaklık, refakat, sokak lambası tek ışık kaynağı. **Sarı yağmurluk** ilk kez burada. |
| 04 | *Skydive / Stand up straight* — evrim çizgisi | Krem kâğıt, guaj. Kambur kodcudan dik duran, konuşan insana. Ağır italik geniş grotesk wordmark. |
| 05 | *Skydive / Say the word* — silo, imleç şeklinde bulut | Tepeden inen tek ışık huzmesi, devasa mekânda minik figür, mikrofon. Geniş aralıklı ince sans. |
| 06 | Taçlı glif devi ve sarı yağmurluklu figür | **Taçlı dev = İmparator = bulut model.** Glif duvarları = kod artık kutsal metin. Ölçek kontrastı. |
| 07 | Koddan yapılmış, gözleri yanan heykel | Turuncu ışık sütunu, yeşil glif perdeleri. Makine bir ilah gibi; ama ışık hep yukarıdan. |

**Penguin bağlantısı (tesadüf değil):**
- 06'daki taçlı dev bir **İmparator**: imparator penguen. Bulut model taçlı, devasa ve her şeyi biliyor, çünkü herkes ona her şeyi anlatıyor.
- 02'deki orkestra şefi **frak** giyer. Penguen zaten frakla doğar.
- 04'teki *Stand up straight*: penguen dik yürüyen tek kuştur.
- 01–02'deki **sinek ve arı sürüleri** Penguin'in tam zıttı. Sinekler üşüşür, yer, unutur. Penguenler sokulur, sırayla ısınır, kimseyi kaybetmez.
- Antarktika'nın tek yerli böceği **uçamayan bir sinektir** (*Belgica antarctica*). Buzda sinekler bile uçamaz.

---

## 2. Dilbilgisi: altı kural

1. **Poster birimdir.** Her ana ekranın bir başlık bloğu (title), bir tagline'ı ve bir billing block'u (künye) vardır. Status line bir film künyesidir: `STARRING opus-5-5 · WITH 2 AGENTS · 48k TOK · $0.41 · 0 B PII OUT · NOW ON MAIN`.
2. **Ölçek kontrastı.** İnsan küçüktür, sistem devasadır. Bu bir aşağılama değil, bir hiyerarşi. Kararları küçük figür verir.
3. **Tek ışık, tepeden.** Dikkat her zaman tek bir yerde. Ember rengi ışık huzmesidir: aktif iş, odak, sıcak context. Ekranda aynı anda iki ember odak olmaz.
4. **Boyanmış, düz değil.** Grain, fırça kenarı, toz partikülleri. Glassmorphism, neon gradient, generic ikon seti yasak.
5. **Sürü değil, huddle.** Agent'lar, context parçaları ve notlar hep bir *koloni* olarak çizilir: merkez sıcak, kenar soğuk, sürekli dönen.
6. **Kuru ton.** Tek satırlık, nokta ile biten, hafif kışkırtıcı cümleler. Ünlem yok, emoji yok, "harika!" yok.

---

## 3. Renk ve anlam

Ham renkler sadece token dosyasında yaşar. Bileşenler **rol** kullanır.

| Rol | Token | Hex | Anlamı |
|-----|-------|-----|--------|
| **human** | `--raincoat` | `#E8B62B` | **Sadece insana ayrılmış.** Kullanıcının yazdığı metin, kendi kişisel verisi, onay bekleyen karar, imleç. Makine asla sarı konuşmaz. |
| machine | `--phosphor` | `#A8D86B` | Model çıktısı, kod, glifler. |
| voice | `--snow` (poster modunda `--cream`) | `#E6E9ED` / `#EFE6D2` | Penguin'in kendi sesi: başlıklar, arayüz. |
| heat | `--ember` | `#F29A3A` | Işık huzmesi: aktif iş, sıcak context, odak. |
| cost | `--vermillion` | `#E23B1F` | Para, tehlike, yıkıcı işlem, **buluta giden bayt**. |
| cold | `--ice` | `#D6E6EB` | Arşiv, rookery, huddle'ın kenarı. Kaybolmadı, sadece üşüyor. |
| masked | `--sky` | `#4E9BE3` | Membrane'den geçmiş takma değer (`⟦EMAIL·a7⟧`). |
| night | `--night-0…5` | `#060708` → `#3C424C` | Zemin. Uzun gece. Varsayılan. |
| poster | `--ink` / `--polar` | `#0D0B0A` / `#172038` | Poster modu (marka, session posterleri). |

**Alanlar (field):** `field-vermillion` (poster 01), `field-polar` (02), `field-paper` (04). Bir ekran tek bir alanda geçer.

**Terminal çevirisi:** truecolor varsa birebir hex. 256 renkte en yakın eşleşme. 16 renkte: human→yellow, machine→green, heat→bright red/orange, cost→red, cold→bright black, masked→blue, voice→white.

---

## 4. Tipografi

| Rol | Font | Kullanım |
|-----|------|----------|
| Title | **Fraunces** 800, opsz 144, tracking −4.5% | Poster başlıkları, ekran başlıkları, hikaye. Sıkı, ağır, krem. |
| Loud | **Archivo** 900 italic, width 125% | Bağıran wordmark (SKYDIVE tarzı). Az ve sadece büyük. |
| Billing | **Archivo** 500, width 62%, uppercase | Künye bloğu, status line, metadata. |
| Tag | **Jost** 300–400, tracking +42%, uppercase | Tagline, overline: `S A Y  T H E  W O R D`. |
| Mono | **JetBrains Mono** | Terminal, kod, tool çağrıları. |

Hepsi açık lisanslı (OFL). Penguin hiçbir yerde lisanslı font gerektirmez.

---

## 5. Motifler ve sözlük

Arayüz metninde bu kelimeler tutarlı kullanılır. Kitle kod okur: metafor süs değil, **gerçek bir mekanizmanın adı** olmalı.

| Kelime | Görsel | Mekanizma |
|--------|--------|-----------|
| **Night** (gece) | koyu alan | Tek, uzun oturum. Penguin tek session'da yaşamayı sevenler için yapıldı. |
| **Chapter** | ice core katmanı | Gecenin bölümleri. Compaction bölüm sınırında olur. |
| **Egg** (yumurta) | merkezdeki ember yumurta | Sabitlenmiş hedef + kabul kriterleri. Asla compaction'a girmez, buza değmez. |
| **Huddle** | iç içe halkalar | Katmanlı context: merkez = birebir, halka = özet, kenar = sadece işaretçi. Hiçbir şey silinmez, sadece döner. |
| **Rookery** | koloni alanı | Proje bazlı, Obsidian uyumlu küçük veritabanı: markdown + wikilink + SQLite indeks. |
| **Ice core** | dikey katmanlar | Bölüm özetleri. Derine indikçe sıkışır, ama okunabilir ve düzenlenebilir kalır. |
| **Pebble** (çakıl) | küçük taş | Checkpoint / commit. Yuva çakıllardan örülür. |
| **Membrane** | geçirgen zar | Buluta giden her şeyde PII ve secret maskeleme, dönüşte yerelde geri çözme. |
| **Emperor** | taçlı dev | Bulut model. Güçlü, ama adını bilmesine gerek yok. |
| **Raincoat** | sarı yağmurluk | İnsan. Kullanıcının kendisi. |
| **Call** (çağrı) | ses dalgası | Takma ad. Her penguen eşini binlerce penguen arasında sesinden tanır; dışarıdan gürültü gibi duyulur. |
| **Colony** | penguen kalabalığı | Alt agent'lar. Sürü değil: görünür, yönlendirilebilir, sırayla ısınır. |
| **Receipt** (makbuz) | `⌁` | "Bitti" iddiasının kanıtı: komut + exit code + çıktı hash'i. |
| **Ledger** (defter) | vermillion satırlar | Buluta giden her baytın yerel kaydı. |

---

## 6. Kompozisyon

- **Başlık bloğu altta**, tagline başlığın altında, billing block en altta (poster 01, 02, 05). Alternatif: wordmark üstte, sahne ortada (poster 04).
- **Kenar boşluğu cömert.** Karanlık alan bir öğedir.
- **Terminalde poster:** üst satır = başlık + egemenlik rozeti, gövde = sahne, alt satır = künye. Huddle paneli tool çıktısının altında, prompt'un üstünde durur.
- **Onay kartları sarı kenarlıdır**: karar insanındır.

## 7. Hareket

Buzul gibi: `cubic-bezier(.22,.61,.12,1)`, 480 ms yerleşme, 1200 ms süzülme. Huddle çok yavaş döner. Zıplayan spring, bounce, konfeti yok. `prefers-reduced-motion` her şeyi durdurur.

## 8. Ses ve metin

- **Evet:** "No king on the ice." · "0 bytes of PII left the ice." · "Fixed. Public API unchanged." · "This pebble deletes 3 tests. Say the word."
- **Hayır:** "Great question!" · "🚀 All done!" · "I'd be happy to help!" · "You're absolutely right!"
- Sayılar her zaman görünür: token, para, bayt, süre. Gizlenen maliyet bu kitleye hakarettir.
- Ürün metni İngilizce (geliştirici aracı konvansiyonu), dokümanlar şimdilik Türkçe.

## 9. Kitleye verilen sinyaller

Bu kitle pazarlamaya değil kanıta bakar. Arayüz şunları **her zaman** gösterir:
- Egemenlik seviyesi rozeti (`◖ SOVEREIGN · L2 ◗`)
- Bu oturumda buluta giden PII baytı (ideal: `0 B`)
- Sandbox durumu
- Hangi modelin, hangi sağlayıcıda, ne kadara çalıştığı

Telemetri yok, hesap yok, "sign in to continue" yok.

## 10. Yap / Yapma

| Yap | Yapma |
|-----|-------|
| Sarıyı sadece insan için kullan | Sarıyı vurgu rengi olarak harcama |
| Tek ember odak | Aynı ekranda iki ışık huzmesi |
| Grain + fırça kenarı | Düz flat UI, glassmorphism |
| Kendi geometrik penguen işaretlerimiz | Tux benzeri tombul sevimli penguen, Penguin Books oval logosu |
| Metaforun arkasında gerçek mekanizma | Süs olsun diye metafor |
| Billing block'ta gerçek sayılar | Sahte "AI magic" ifadeleri |

---

## 11. Polar Night (v0.2): karanlık zemin ve dokular

**Kural:** Zemin her zaman gece: siyah, gri, beyaz. Renk sadece bir **rol** taşıdığında girer (§3) ve ekranın %8'ini geçmez. Sarı hâlâ sadece insan.

**Nötr skala:** `night-0 #060708` · `night-1 #0C0D0F` · `night-2 #131417` · `night-3 #1B1D21` · `night-4 #252932` · `night-5 #3C424C` · `slate #596068` · `fog #9BA2AC` · `frost #C7CDD4` · `snow #E6E9ED` · `white #F5F6F7`.

**Dokulu gradientler.** Her gradient 4 duraklı; her dokunun bir anlamı var. Doku dekor değil, **sinyal**: kullanıcı bir yüzeyin ne olduğunu dokusundan tanır. Motor: [`design/texture.js`](../../design/texture.js) (bağımlılıksız canvas, `prefers-reduced-motion`'a uyar).

| Doku | Anlamı | Nerede |
|------|--------|--------|
| `dither` (Bayer 8×8 nokta-matris) | **Buz.** Uygulamanın zemini; arayüz buzun üstünde yüzer. | Ana ekran arka planı |
| `braille` | **Maskelenmiş veri.** Braille dokunarak okunur: sadece buzda, yerelde okunabilir. İmparator göremez. | Membrane, egress ledger |
| `ascii` | **Hafıza.** Rookery metinden yapılmış. | Rookery, ice core |
| `scan` (CRT tarama) | **Canlı makine.** Çalışan model, akan çıktı. | Terminal, colony |
| `flow` (akış çizgileri) | **Context hareketi.** Huddle'ın dönüşü. | Huddle paneli |
| `halftone` | **Poster ve maliyet.** Baskı dili. | Marka, session posteri, fatura |
| `grain` | **Sinema.** Her şeyin üstünde ince film greni. | Global overlay |

| Gradient | Duraklar | Rol |
|----------|----------|-----|
| `night` | `#060708 · #1B1D21 · #3C424C · #9BA2AC` | Varsayılan zemin |
| `mono` | `#000 · #2E2E2E · #8C8C8C · #F2F2F2` | Saf siyah→beyaz, marka |
| `shelf` | `#E6E9ED · #C7CDD4 · #9BA2AC · #596068` | Açık yüzey (nadiren) |
| `smoke` | `#0D0B0A · #2A2420 · #5A4E46 · #A09487` | Sıcak grafit, hikâye |
| `krill` | `#0C080C · #7A2621 · #E23B1F · #F0B0A0` | Maliyet, egress, poster |
| `aurora` | `#050B10 · #0D2A33 · #2E6170 · #8FC7C4` | Membrane, maskelenmiş |
| `shaft` | `#0A0806 · #2A1A0C · #A8601C · #FFC779` | Tepeden tek ışık, odak |

**Arayüz yüzeyleri:** dokulu zeminin üstünde yarı saydam paneller (`.panel`: `night-1` %82 + blur), 1px `--line` kenar. Metin `snow`, ikincil `fog`, sönük `slate`. Kenar yuvarlaklığı 10px; chip'ler tam yuvarlak.

**Referanslar:** nokta-matris gradient zeminler üzerinde karanlık uygulama arayüzü fikri ve 4 duraklı, adlandırılmış, her biri farklı dokuyla (akış çizgileri, film greni, ascii, braille, CRT, halftone) işlenmiş gradient seti, kullanıcının paylaştığı iki X gönderisinden. Renkler ve isimler Penguin'e göre yeniden kuruldu.

## 12. İstemci (v0.3)

**Fikir:** Penguin bir pano değil, sakin bir masaüstü uygulaması. Solda oturumlar, ortada buz, sağ altta en fazla üç cam kart. Ekranda tek bir kahraman nesne var (yumurta, zar, buz karotu) ve geri kalan her şey ona yer açar.

**Kabuk** ([`design/client.css`](../../design/client.css), [`design/client.js`](../../design/client.js)):

| Parça | Kural |
|-------|-------|
| Pencere | 268px kenar çubuğu + sahne, 52px başlık çubuğu, trafik ışıkları, iki hap düğme, ortada tek satır başlık. |
| Kenar çubuğu | Başlık, ikonlar, arama, gruplar. Bir satır = isim + tek satır zaman. Aktif satırda sarı nokta. Başka bir şey yok. |
| Sahne | Siyah benekli zemin + **tek** dither bandı. Bant kahraman nesneyle çakışmaz; köşeye ya da kenara yaslanır. |
| Kartlar | Sağ altta, cam, en fazla 3. Kartta bir başlık, bir büyük sayı, bir alt satır. |
| Composer | Gerektiği ekranda, altta, tek satır. |

**Tipografi (§4'ün yerine, uygulama için):**

| Rol | Font | Kullanım |
|-----|------|----------|
| UI | sistem fontu (`--f-ui`) | Menüler, kartlar, gövde metni. Yerel uygulama gibi hissettirir, indirme yok. |
| Ses | **Xanh Mono** italik (`--f-voice`) | Ekranda bir kez: hedef cümlesi, not başlığı, "What the Emperor saw." |
| Kod | `ui-monospace` | Takma değerler, yollar, komutlar. |
| Loud | Archivo | Sadece poster ve marka. |

**Bant ayarları** (`data-*`, [`design/texture.js`](../../design/texture.js)): `angle` bandın yönü, `offset` yeri (36° ile .77 sağ üst, .2 sol alt), `band` genişliği, `floor` zemin benekleri, `chroma` renk kayması. Her ekran farklı bir köşe seçer: Egg sağ üst (sıcak), Membrane sol alt (soğuk mavi), Rookery alt kenar (beyaz buz).

**Dil:** Uygulama arayüzü İngilizce ve kısa. Kullanıcının içeriği (oturum adları, hedef, notlar) kendi dilinde.

**Yapma:** chip, rozet, sayaç yığını, ikiden fazla metin satırı olan kart, ekranda iki "ses" cümlesi, kahraman nesnenin üstünden geçen bant, Inter / Space Grotesk / Instrument Serif / JetBrains Mono.

**Prototipler:** v0.3 ekranları artık `prototypes/archive/` altında.

### Notlar
- **İsim:** "Penguin" kalabalık bir isim (Penguin Random House, Linux'un Tux'u, npm'de `penguin` paketi alınmış). Logo yönleri bu çağrışımlardan bilinçli olarak uzak duruyor. Paket adı için `@penguin-harness/*` ya da benzeri bir scope gerekecek.
- **Moodboard:** `design/moodboard/` içindeki görseller referanstır. Repo public yapılmadan önce hakları netleştirilmeli ya da kaldırılmalı.

---

## 13. Harness (v0.4): minimal

**Fikir:** Penguin bir harness. Ekran üç şeyden oluşur: **oturumlar**, **konuşma**, **composer**. Kavramlar (yumurta, zar, rookery) arka planda çalışır; ekranda en fazla birer satır yer kaplar.

| Parça | Kural |
|-------|-------|
| Oturumlar | "New session" + son oturumlar. Satır = isim + zaman. |
| Hedef | Konuşmanın üstünde yapışık **tek satır**: küçük yumurta (doluluk = geçen kriter), hedef cümlesi, `3/5`. Tıklayınca kriterler açılır. |
| Konuşma | Ortada tek sütun (≤700px). Kullanıcı mesajı sarı noktalı. Araç çağrıları tek satır mono: `read`, `edit +4 −1` (açılır diff), `bash … 12 passed`. |
| Gizlilik | Composer'da **tek düğme**: Mask / Local / Cloud. Kişisel veri noktalı altı çizili; üstüne gelince yalnızca modelin ne gördüğü (`Sent as ⟦IBAN·1⟧`). |
| Composer | Altta tek satır: gizlilik, metin, context halkası, model, gönder. |
| Doku | Tek dither bandı, alt kenarda, composer'ın arkasında. Metnin arkasında bant yok. |

**Yok:** vitrin ekranları, kart yığınları, istatistik, slogan, şiirsel tooltip, açıklama metni. Bir şey çalışmayı hızlandırmıyorsa ekranda değil.

**Prototipler:** `01-session` (harness), `02-brand` (işaretler, wordmark, ikon).

## 14. Beş marka adayı (v0.6)

Referans: opencode.ai/brand. Bölümler aynı (naming, logo, wordmark, variants, colors, usage, do not, integrations, trademarks), üstüne boş harness ekranları. Renk yok: bir mürekkep, bir gölge, bir zemin.

| Yön | İşaret | Yazı karakteri | i noktası |
|-----|--------|----------------|-----------|
| `01-arch` | Önden penguen: iç içe iki kemer | Outfit | gaga |
| `02-beak` | Profil, P harfi | Red Hat Display | göz |
| `03-emperor` | Ayakta duran imparator penguen | Questrial | kare |
| `04-huddle` | Yan yana üç penguen, üç ton | Geist Mono | kare |
| `05-brood` | Yumurtasına kıvrılmış penguen | Unbounded | yumurta |

- Ekranlarda örnek prompt, sahte oturum veya slogan yok; harness ilk açılıştaki haliyle.
- Yazı karakterleri OFL lisanslı; wordmark'lar vektöre çevrildi.

### Kontroller

| Kontrol | Davranış | Kaynak |
|---------|----------|--------|
| `/` palet | /plan /rewind /compact /model /mask /tasks /ledger /login | Claude Code, Codex, pi |
| `@` dosya | Dosyayı bağlama ekler | Claude Code, Cursor |
| Shift+Tab | ask → auto → plan | Claude Code, Codex, Cline, Antigravity |
| İzin | `y` bir kez · `a` her zaman (kural kaydedilir) · `n` hayır | Claude Code |
| Ağ | Dışarı her bağlantı sorulur; reddedilen sayılır | Penguin (Egress ledger) |
| Plan önce | Plan modunda adımlar gösterilir, onaysız dosyaya dokunulmaz | Antigravity, Claude Code |
| Esc / Esc Esc | Durdur / son mesaja geri sar | Claude Code |
| ↺ checkpoint | Her mesaj bir checkpoint; konuşma ve dosyalar geri döner | Cline, Cursor |
| undo | Tek düzenlemeyi geri al | Zed, Cursor |
| Kuyruk | Ajan çalışırken yazılan mesaj sıraya girer | pi, Claude Code |
| Arka plan | `pnpm dev`, `scout` alt ajanı | Claude Code, Antigravity |
| Ctrl+P | Model değiştir; abonelik `/login` ile | pi |
| `/compact` | Eski turlar rookery notlarına katlanır | Penguin (Huddle + Rookery) |
| Kişisel veri | Yazarken işaretlenir; modele surrogate gider | Penguin (Membrane) |
