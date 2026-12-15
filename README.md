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

## Skor tablosu

Her quiz + bölge için ortak bir sıralama var (oyuncunun en iyi skoru, eşitlikte kısa süre).
İlk oyunda takma ad sorulur, sonra skorlar otomatik gönderilir.

Skorları ayrı bir projede yazdığım **[Nereyiz Score API](https://github.com/OzkurtSelcuk/nereyiz-api)** kaydediyor
(ASP.NET Core, PostgreSQL). Oyun başlarken sunucuda bir kayıt açılır, bitince süreyi sunucu hesaplar;
imkânsız derecede hızlı bitirilen oyunlar ve kurallara uymayan skorlar reddedilir.
API adresi `config.js` içindeki `API_URL` alanında; boş bırakılırsa skor tablosu kapanır, quizler yine çalışır.

Takma adla çalıştığı için kasıtlı sahte skor tamamen engellenemez; arkadaş grubu için yeterlidir.

## Dosyalar

- `index.html`: ekranlar (menü, hızlı quiz, yazarak bil)
- `style.css`: görünüm
- `app.js`: menü ve modlar arası geçiş
- `typequiz.js`: yazarak bil quizleri
- `quiz.js`: hızlı quizler
- `leaderboard.js`: skor tablosu (Nereyiz Score API)
- `countries.js`: ülke sınırları, Türkçe adlar, siluet çizimi
- `util.js`: ortak yardımcılar
- `config.js`: API adresi
- `supabase/nereyiz.sql`: skor sisteminin eski (Supabase) sürümü, artık kullanılmıyor
- `data/countries-50m.json`: ülke sınırları (Natural Earth, world-atlas)
- `data/meta.js`: ülke bölgeleri, başkentler ve alternatif adlar (world-countries verisi + Türkçe yazımlar)

Harita: Leaflet. Ülke sınırları: Natural Earth. Ülke bilgileri: world-countries. Bayraklar: flagcdn.com.
