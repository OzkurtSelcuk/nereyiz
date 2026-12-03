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

1. mapillary.com/dashboard/developers adresinden ücretsiz bir uygulama kaydet ve **Client token** değerini kopyala.
2. Klasörde bir yerel sunucu başlat:

   ```powershell
   python -m http.server 8123
   ```

3. Tarayıcıda http://localhost:8123 adresini aç, anahtarı yapıştır ve oyna.

## Dosyalar

- `index.html`: ekranlar (başlangıç, oyun, sonuç)
- `style.css`: görünüm
- `app.js`: menü ve modlar arası geçiş
- `game.js`: sokak görüntüsü modları (konum bulma, puanlama, günlük, seri)
- `quiz.js`: coğrafya quizleri
- `countries.js`: ülke sınırları, Türkçe adlar, nokta hangi ülkede, siluet çizimi
- `util.js`: ortak yardımcılar
- `data/countries-50m.json`: ülke sınırları (Natural Earth, world-atlas)
- `locations.js`: oyunun konum aradığı şehir ve bölgeler; yeni yer eklemek için bir satır eklemen yeterli

Sokak görüntüleri: Mapillary. Harita: OpenStreetMap + Leaflet. Ülke sınırları: Natural Earth. Bayraklar: flagcdn.com.
