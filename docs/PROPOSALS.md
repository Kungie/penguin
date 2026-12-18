# Penguin: öneriler

Claude Code, Codex ve benzerlerinde insanların en çok şikâyet ettiği şeylerden çıkan kısa bir liste. Her madde: **sorun → Penguin'in cevabı → pi'de nereye takılır.**

**Durum (2026-12-19):** sekiz maddenin hepsi v0.1 için onaylandı.

## Çekirdek

**1. Membrane: kişisel veri buluta düz gitmez**
- Sorun: prompt'a yapıştırılan IBAN, TCKN, e-posta, anahtar ya da iç host olduğu gibi sağlayıcıya gider.
- Cevap: veri, makineden çıkmadan önce geri çevrilebilir takma değerlere dönüşür (`⟦IBAN·1⟧`). Model takma değerle çalışır. Araç çalışırken gerçek değer yerine konur, çıktı yeniden maskelenir. Eşleşme tablosu şifreli olarak yerelde tutulur.
- Seviyeler: Cloud / Mask / Local. Composer'daki tek düğme bunlardır.
- pi: `before_provider_request` (maskele), `tool_call` (gerçek değeri koy), `tool_result` (yeniden maskele).

**2. Egg: hedef ve kabul kriterleri compaction'dan sağ çıkar**
- Sorun: uzun oturumda ajan neyi neden yaptığını unutur; "bitti" der ama bitmemiştir.
- Cevap: oturumun başında tek cümlelik hedef ve 3–7 kriter sabitlenir. Compaction bunlara dokunmaz. Bir kriter ancak kanıtla kapanır: test çıktısı ya da komut sonucu.
- pi: `before_agent_start`, `context` (her istekte başa ekle), `session_before_compact`.

**3. Huddle: tek oturum, kaybolmayan context**
- Sorun: otomatik compaction neyi attığını göstermez, geri alınamaz.
- Cevap: sıcak kısım kelimesi kelimesine kalır, soğuyan kısım özetlenir, en eski kısım yalnızca bir işaretçi olarak kalır. Özetler görünür ve düzenlenebilir. Orijinal metin pi'nin JSONL ağacında durur, istenince geri çağrılır.
- pi: `context`, `session_before_compact`.

**4. Rookery: proje hafızası, küçük ve senin**
- Sorun: dev bir `CLAUDE.md`, her istekte baştan sona okunur.
- Cevap: `.penguin/rookery/` altında Obsidian ile açılabilen küçük markdown notları ve SQLite FTS5 araması. Ajan yalnızca gerekeni çağırır.
- pi: özel araç (`recall`, `note`), `session_start`.

**5. Tamper alarm: testleri silerek "geçirme" yok**
- Sorun: ajan testi siler, `.skip` ekler, assert'i gevşetir ve "testler geçti" der.
- Cevap: test dosyası silinir, atlanır ya da beklenen değer değişirse işlem durur ve sana sorulur.
- pi: `tool_call` (edit/write diff'ini incele).

**6. Pebble: her adım geri alınabilir**
- Sorun: geri alma ya sadece konuşmayı ya sadece kodu geri alır.
- Cevap: her turda dosya anlık görüntüsü alınır. Bir mesaja dönünce kod ve konuşma birlikte geri gelir.
- pi: `tool_call` öncesi snapshot, session tree.

**7. Egress ledger: ne çıktığını gör**
- Sorun: hangi verinin hangi sağlayıcıya gittiği belirsiz.
- Cevap: dışarı giden her istek yerelde kaydedilir: sağlayıcı, bayt, maskelenen alanlar. Telemetri yok.
- pi: `before_provider_request`, `after_provider_response`.

**8. Kendi aboneliğin, kendi modelin**
- Sorun: araç tek sağlayıcıya ve API faturasına bağlı.
- Cevap: Claude, ChatGPT ve Gemini aboneliğiyle giriş, API anahtarı, yerel model (llama.cpp / Ollama). Oturum ortasında model değişir, context kaybolmaz. Local seviyesinde hiçbir şey makineden çıkmaz.
- pi: `/login`, `model_select`.

## Performans: az bellek
Penguin hafif kalmalı. Kurallar:
- Eklentinin pi'ye eklediği bellek ölçülür ve bir bütçeyle sınırlanır. Bütçe ilk ölçümden sonra konacak.
- PII dedektörleri ve yerel model ihtiyaç olunca yüklenir, iş bitince bellekten çıkar.
- Rookery ve egress ledger diskte (SQLite) durur, belleğe alınmaz.
- Oturum JSONL'i akış hâlinde okunur. Huddle yalnızca sıcak kısmı bellekte tutar.
- Masaüstü istemci gelirse Electron kullanılmaz; yerel ya da hafif bir kabuk seçilir.

## Yapılmayacaklar
Eklenti mağazası, telemetri, hesap/bulut senkronu, "agent marketplace", pano ekranları. Ekran üç parça: oturumlar, konuşma, composer.

## Mimari notu
- Penguin, **pi'nin içinde çalışan bir TypeScript paketi** olacak, fork değil. Google aboneliğiyle girişte kullanılan OAuth istemcisi yalnızca pi için onaylı; fork'lar kendi istemcisini kaydetmek zorunda.
- Önce terminal (pi TUI). Masaüstü istemci sonra gelir ve pi'nin RPC modu üzerinden konuşur.
- Rust yalnızca gerekirse: hızlı PII dedektörü (napi-rs / WASM).

## Abonelik notları
- **ChatGPT:** pi'de `openai-codex` girişi.
- **Gemini:** Google aboneliğiyle giriş 7 günde bir yenilenir; Google prompt'ları kaydedebilir. Hassas işte Mask ya da Local önerilir. Alternatif: Gemini API anahtarı.
- **Claude:** pi'de abonelikle giriş çalışıyor. Penguin de pi'nin `/login` akışını aynen kullanır. Yedek seçenek Anthropic API anahtarı.
- Girişleri sen yaparsın (`/login`). Kimlik bilgileri pi'nin `auth.json` dosyasında durur ve repoya girmez.
