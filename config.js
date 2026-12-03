/* Nereyiz? ayarları
 *
 * Supabase (günlük skor tablosu): Supabase panelinde Project Settings → API Keys.
 *   SUPABASE_URL: https://PROJE_KODUN.supabase.co
 *   SUPABASE_KEY: "publishable" (sb_publishable_...) ya da "anon public" (eyJ...) anahtar.
 *   Bu iki değer herkese açık olacak şekilde tasarlanmıştır, buraya yazmak güvenlidir.
 *   ASLA "service_role" / "secret" anahtarını buraya yazma.
 *   Boş bırakılırsa skor tablosu kapalı olur, oyun yine çalışır.
 *
 * MAPILLARY_TOKEN: Mapillary "Access Token" (Developers sayfasında, MLY| ile başlar). Doldurursan arkadaşların anahtar girmeden oynar.
 *   Mapillary bu anahtarı tarayıcıda kullanılmak üzere verir. Boş bırakılırsa herkes
 *   menüde kendi anahtarını girer.
 */
window.NEREYIZ_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_KEY: '',
  MAPILLARY_TOKEN: '',
};
