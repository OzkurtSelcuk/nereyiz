# Nereyiz?

Dünyanın rastgele bir sokağına bırakıldığın, etrafa bakıp haritada nerede olduğunu tahmin ettiğin bir konum tahmin oyunu.

## Modlar

**Yazarak bil** (süreli; Tüm dünya, Avrupa, Asya, Afrika, Kuzey ve Orta Amerika, Güney Amerika, Okyanusya)
- **Ülkeleri yaz:** bölgedeki bütün ülkeleri yaz, bildiklerin haritada yeşile boyanır
- **Başkentler:** başkentleri istediğin sırayla yaz (Türkçe, İngilizce ya da yerel yazım kabul)
- **Bayrakları yaz:** karışık bayrak duvarındaki ülkeleri yaz

Cevap doğru yazıldığı anda kabul edilir; büyük/küçük harf ve Türkçe karakterler önemsizdir.
Süre bitince ya da pes edince bilinmeyenler kırmızıyla gösterilir. Her bölgenin rekoru ayrı tutulur.

**Hızlı quizler** (10 soru): Bayrak, Siluet, Haritada bul

**Sokak görüntüsü** (deneysel, Mapillary anahtarı gerekir): Klasik, Günlük meydan okuma, Ülke serisi

## Çalıştırma

1. mapillary.com/dashboard/developers adresinden ücretsiz bir uygulama kaydet ve **Access Token** sütunundaki **View** ile çıkan değeri kopyala (`MLY|` ile başlar).
2. Klasörde bir yerel sunucu başlat:

   ```powershell
   python -m http.server 8123
   ```

3. Tarayıcıda http://localhost:8123 adresini aç, anahtarı yapıştır ve oyna.

## Skor tabloları (Supabase)

Yazarak bil quizlerinde her quiz + bölge için ortak bir sıralama var (oyuncunun en iyi skoru, eşitlikte kısa süre).
Sokak görüntüsü günlük meydan okumasının da kendi günlük sıralaması var. İlk oyunda takma ad sorulur, sonra skorlar otomatik gönderilir. Kurulum (bir kez, ~5 dakika):

1. https://supabase.com adresinde **New project** oluştur (ör. ad: `nereyiz`, bölge: Frankfurt).
2. **SQL Editor → New query** aç, `supabase/nereyiz.sql` dosyasının içeriğini yapıştır ve **Run** de.
3. **Project Settings → API Keys** sayfasından **Project URL** ve **publishable** anahtarı kopyala.
4. `config.js` içinde `SUPABASE_URL` ve `SUPABASE_KEY` alanlarına yapıştır.
   `secret` / `service_role` anahtarını asla buraya yazma.

Kurallar (veritabanında zorunlu): gönderilen skor değiştirilemez ve silinemez; oyuncu kimlikleri okunamaz.
Quizlerde skor toplamı aşamaz, süre ve bölge/quiz adları sınırlı. Günlük modda skor sadece dün/bugün/yarın için,
tur puanları 0-5000 ve aynı tarayıcıdan günde tek skor. Takma adla çalıştığı için kasıtlı sahte skor tamamen
engellenemez; arkadaş grubu için yeterlidir.

Arkadaşların her biri Mapillary anahtarı almasın istersen kendi anahtarını `config.js` içindeki
`MAPILLARY_TOKEN` alanına yaz; menüdeki anahtar kutusu gizlenir.

## Dosyalar

- `index.html`: ekranlar (başlangıç, oyun, sonuç)
- `style.css`: görünüm
- `app.js`: menü ve modlar arası geçiş
- `game.js`: sokak görüntüsü modları (konum bulma, puanlama, günlük, seri)
- `typequiz.js`: yazarak bil quizleri
- `quiz.js`: hızlı quizler
- `data/meta.js`: ülke bölgeleri, başkentler ve alternatif adlar (world-countries verisi + Türkçe yazımlar)
- `countries.js`: ülke sınırları, Türkçe adlar, nokta hangi ülkede, siluet çizimi
- `leaderboard.js`: günlük skor tablosu (Supabase)
- `config.js`: Supabase ve Mapillary ayarları
- `supabase/nereyiz.sql`: skor tablosu ve kuralları
- `util.js`: ortak yardımcılar
- `data/countries-50m.json`: ülke sınırları (Natural Earth, world-atlas)
- `locations.js`: oyunun konum aradığı şehir ve bölgeler; yeni yer eklemek için bir satır eklemen yeterli

Sokak görüntüleri: Mapillary. Harita: OpenStreetMap + Leaflet. Ülke sınırları: Natural Earth. Bayraklar: flagcdn.com.
