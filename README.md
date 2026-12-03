# Nereyiz?

Dünyanın rastgele bir sokağına bırakıldığın, etrafa bakıp haritada nerede olduğunu tahmin ettiğin bir konum tahmin oyunu.

## Modlar

**Sokak görüntüsü** (Mapillary anahtarı gerekir)
- **Klasik:** 5 tur, haritaya iğne koy, uzaklığa göre en fazla 5000 puan
- **Günlük meydan okuma:** o gün herkese aynı 5 konum, günde bir hak; sonuç emoji kareleriyle paylaşılır
- **Ülke serisi:** sadece ülkeyi bil, yanılana kadar seri devam eder

**Coğrafya quizleri** (anahtar gerekmez, 10 soru)
- **Bayrak:** bayraktan ülkeyi bul
- **Siluet:** sınırların şeklinden ülkeyi bul
- **Haritada bul:** adı verilen ülkeyi isimsiz haritada işaretle

## Çalıştırma

1. mapillary.com/dashboard/developers adresinden ücretsiz bir uygulama kaydet ve **Access Token** sütunundaki **View** ile çıkan değeri kopyala (`MLY|` ile başlar).
2. Klasörde bir yerel sunucu başlat:

   ```powershell
   python -m http.server 8123
   ```

3. Tarayıcıda http://localhost:8123 adresini aç, anahtarı yapıştır ve oyna.

## Günlük skor tablosu (Supabase)

Günlük meydan okumayı bitirenler takma adlarıyla ortak bir tabloya yazılır. Kurulum (bir kez, ~5 dakika):

1. https://supabase.com adresinde **New project** oluştur (ör. ad: `nereyiz`, bölge: Frankfurt).
2. **SQL Editor → New query** aç, `supabase/nereyiz.sql` dosyasının içeriğini yapıştır ve **Run** de.
3. **Project Settings → API Keys** sayfasından **Project URL** ve **publishable** anahtarı kopyala.
4. `config.js` içinde `SUPABASE_URL` ve `SUPABASE_KEY` alanlarına yapıştır.
   `secret` / `service_role` anahtarını asla buraya yazma.

Kurallar (veritabanında zorunlu): herkes okuyabilir; skor sadece dün/bugün/yarın için eklenebilir;
tur puanları 0-5000, toplam turların toplamına eşit olmalı; aynı tarayıcıdan günde tek skor;
gönderilen skor değiştirilemez ve silinemez. Takma adla çalıştığı için kasıtlı sahte skor tamamen
engellenemez; arkadaş grubu için yeterlidir.

Arkadaşların her biri Mapillary anahtarı almasın istersen kendi anahtarını `config.js` içindeki
`MAPILLARY_TOKEN` alanına yaz; menüdeki anahtar kutusu gizlenir.

## Dosyalar

- `index.html`: ekranlar (başlangıç, oyun, sonuç)
- `style.css`: görünüm
- `app.js`: menü ve modlar arası geçiş
- `game.js`: sokak görüntüsü modları (konum bulma, puanlama, günlük, seri)
- `quiz.js`: coğrafya quizleri
- `countries.js`: ülke sınırları, Türkçe adlar, nokta hangi ülkede, siluet çizimi
- `leaderboard.js`: günlük skor tablosu (Supabase)
- `config.js`: Supabase ve Mapillary ayarları
- `supabase/nereyiz.sql`: skor tablosu ve kuralları
- `util.js`: ortak yardımcılar
- `data/countries-50m.json`: ülke sınırları (Natural Earth, world-atlas)
- `locations.js`: oyunun konum aradığı şehir ve bölgeler; yeni yer eklemek için bir satır eklemen yeterli

Sokak görüntüleri: Mapillary. Harita: OpenStreetMap + Leaflet. Ülke sınırları: Natural Earth. Bayraklar: flagcdn.com.
