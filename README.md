# Nereyiz?

Dünyanın rastgele bir sokağına bırakıldığın, etrafa bakıp haritada nerede olduğunu tahmin ettiğin bir konum tahmin oyunu.

- 5 tur, tur başına en fazla 5000 puan (uzaklaştıkça puan düşer)
- Her turdan sonra tahminin ile gerçek konum haritada gösterilir
- Oyun sonunda tüm turların özeti ve en iyi skorun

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
- `game.js`: oyun mantığı (konum bulma, puanlama, haritalar)
- `locations.js`: oyunun konum aradığı şehir ve bölgeler; yeni yer eklemek için bir satır eklemen yeterli

Sokak görüntüleri: Mapillary. Harita: OpenStreetMap + Leaflet.
