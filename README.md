# Nereyiz?

Süreli coğrafya quizleri: ülkeleri, başkentleri ve bayrakları yaz, haritayı doldur.

Canlı: https://ozkurtselcuk.github.io/nereyiz/

## Modlar

**Yazarak bil** (süreli; Tüm dünya, Avrupa, Asya, Afrika, Kuzey ve Orta Amerika, Güney Amerika, Okyanusya)
- **Ülkeleri yaz:** bölgedeki bütün ülkeleri yaz, bildiklerin haritada yeşile boyanır
- **Başkentler:** başkentleri istediğin sırayla yaz (Türkçe, İngilizce ya da yerel yazım kabul)
- **Bayrakları yaz:** karışık bayrak duvarındaki ülkeleri yaz

Cevap doğru yazıldığı anda kabul edilir; büyük/küçük harf ve Türkçe karakterler önemsizdir.
Süre bitince ya da pes edince bilinmeyenler kırmızıyla gösterilir. Her bölgenin rekoru ayrı tutulur.

**Hızlı quizler** (10 soru): Bayrak, Siluet, Haritada bul

## Çalıştırma

Klasörde bir yerel sunucu başlat ve http://localhost:8123 adresini aç:

```powershell
python -m http.server 8123
```

## Skor tablosu (Supabase)

Her quiz + bölge için ortak bir sıralama var (oyuncunun en iyi skoru, eşitlikte kısa süre).
İlk oyunda takma ad sorulur, sonra skorlar otomatik gönderilir. Kurulum (bir kez, ~5 dakika):

1. https://supabase.com adresinde **New project** oluştur (ör. ad: `nereyiz`, bölge: Frankfurt).
2. **SQL Editor → New query** aç, `supabase/nereyiz.sql` dosyasının içeriğini yapıştır ve **Run** de.
3. **Project Settings → API Keys** sayfasından **Project URL** ve **publishable** anahtarı kopyala.
4. `config.js` içinde `SUPABASE_URL` ve `SUPABASE_KEY` alanlarına yapıştır.
   `secret` / `service_role` anahtarını asla buraya yazma.

Kurallar (veritabanında zorunlu): gönderilen skor değiştirilemez ve silinemez; oyuncu kimlikleri okunamaz;
skor toplamı aşamaz, süre ve bölge/quiz adları sınırlı. Takma adla çalıştığı için kasıtlı sahte skor
tamamen engellenemez; arkadaş grubu için yeterlidir.

## Dosyalar

- `index.html`: ekranlar (menü, hızlı quiz, yazarak bil)
- `style.css`: görünüm
- `app.js`: menü ve modlar arası geçiş
- `typequiz.js`: yazarak bil quizleri
- `quiz.js`: hızlı quizler
- `leaderboard.js`: skor tablosu (Supabase)
- `countries.js`: ülke sınırları, Türkçe adlar, siluet çizimi
- `util.js`: ortak yardımcılar
- `config.js`: Supabase ayarları
- `supabase/nereyiz.sql`: skor tablosu ve kuralları
- `data/countries-50m.json`: ülke sınırları (Natural Earth, world-atlas)
- `data/meta.js`: ülke bölgeleri, başkentler ve alternatif adlar (world-countries verisi + Türkçe yazımlar)

Harita: Leaflet. Ülke sınırları: Natural Earth. Ülke bilgileri: world-countries. Bayraklar: flagcdn.com.
