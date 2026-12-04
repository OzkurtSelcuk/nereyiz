/* Ülke sınırları ve ülke bilgileri
 * Veri: data/countries-50m.json (Natural Earth, world-atlas TopoJSON)
 * Türkçe ülke adları tarayıcının Intl.DisplayNames özelliğinden gelir.
 */
window.Countries = (() => {
  'use strict';

  // ISO 3166 sayısal kod -> iki harfli kod
  const ISO = Object.fromEntries((
    '100:BG,104:MM,108:BI,112:BY,116:KH,120:CM,124:CA,132:CV,136:KY,140:CF,144:LK,148:TD,152:CL,156:CN,158:TW,' +
    '170:CO,174:KM,178:CG,180:CD,184:CK,188:CR,191:HR,192:CU,196:CY,203:CZ,204:BJ,208:DK,212:DM,214:DO,218:EC,' +
    '222:SV,226:GQ,231:ET,232:ER,233:EE,234:FO,238:FK,239:GS,242:FJ,246:FI,248:AX,250:FR,258:PF,260:TF,262:DJ,' +
    '266:GA,268:GE,270:GM,275:PS,276:DE,288:GH,296:KI,300:GR,304:GL,308:GD,316:GU,320:GT,324:GN,328:GY,332:HT,' +
    '334:HM,336:VA,340:HN,344:HK,348:HU,352:IS,356:IN,360:ID,364:IR,368:IQ,372:IE,376:IL,380:IT,384:CI,388:JM,' +
    '392:JP,398:KZ,400:JO,404:KE,408:KP,410:KR,414:KW,417:KG,418:LA,422:LB,426:LS,428:LV,430:LR,434:LY,438:LI,' +
    '440:LT,442:LU,446:MO,450:MG,454:MW,458:MY,462:MV,466:ML,470:MT,478:MR,480:MU,484:MX,492:MC,496:MN,498:MD,' +
    '499:ME,500:MS,504:MA,508:MZ,512:OM,516:NA,520:NR,524:NP,528:NL,531:CW,533:AW,534:SX,540:NC,548:VU,554:NZ,' +
    '558:NI,562:NE,566:NG,570:NU,574:NF,578:NO,580:MP,583:FM,584:MH,585:PW,586:PK,591:PA,598:PG,600:PY,604:PE,' +
    '608:PH,612:PN,616:PL,620:PT,624:GW,626:TL,630:PR,634:QA,642:RO,643:RU,646:RW,652:BL,654:SH,659:KN,660:AI,' +
    '662:LC,663:MF,666:PM,670:VC,674:SM,678:ST,682:SA,686:SN,688:RS,690:SC,694:SL,702:SG,703:SK,704:VN,705:SI,' +
    '706:SO,710:ZA,716:ZW,724:ES,728:SS,729:SD,732:EH,740:SR,748:SZ,752:SE,756:CH,760:SY,762:TJ,764:TH,768:TG,' +
    '776:TO,780:TT,784:AE,788:TN,792:TR,795:TM,796:TC,800:UG,804:UA,807:MK,818:EG,826:GB,831:GG,832:JE,833:IM,' +
    '834:TZ,840:US,850:VI,854:BF,858:UY,860:UZ,862:VE,876:WF,882:WS,887:YE,894:ZM,016:AS,086:IO,060:BM,092:VG,' +
    '090:SB,096:BN,076:BR,072:BW,070:BA,068:BO,064:BT,084:BZ,056:BE,052:BB,050:BD,048:BH,044:BS,031:AZ,040:AT,' +
    '036:AU,051:AM,032:AR,028:AG,024:AO,020:AD,012:DZ,008:AL,004:AF,010:AQ'
  ).split(',').map((p) => p.split(':')));

  // Kodu olmayan bölgeler. Haritada ayrı çizilen Somaliland ve Kuzey Kıbrıs,
  // Somali'ye ve Kıbrıs'a katılır (yoksa bu ülkeler haritada iki parça görünür).
  const NO_CODE = {
    'Kosovo': { a2: 'XK' },
    'N. Cyprus': { a2: 'CY' },
    'Somaliland': { a2: 'SO' },
  };

  // Tarayıcının verdiği uzun adlar yerine kısaları
  const NAME_OVERRIDES = { HK: 'Hong Kong', MO: 'Makao', PS: 'Filistin' };

  // Quizlere girmeyen bağımlı topraklar ve özel bölgeler
  const NOT_IN_QUIZ = new Set((
    'AQ,AS,AI,AW,AX,BL,BM,CK,CW,FK,FO,GS,GU,HM,IO,KY,MF,MP,MS,NC,NF,NU,PF,PM,PN,SH,SX,TC,TF,VG,VI,WF,' +
    'GG,JE,IM,HK,MO,EH'
  ).split(','));

  const displayNames = new Intl.DisplayNames(['tr'], { type: 'region' });
  const displayNamesEn = new Intl.DisplayNames(['en'], { type: 'region' });
  const NAME_OVERRIDES_EN = { PS: 'Palestine', HK: 'Hong Kong', MO: 'Macau' };

  let all = [];
  let loading = null;

  // ---------- TopoJSON çözümleme ----------

  function decodeTopo(topo) {
    const [sx, sy] = topo.transform.scale;
    const [tx, ty] = topo.transform.translate;
    const arcs = topo.arcs.map((arc) => {
      let x = 0, y = 0;
      return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
    });
    const arc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
    const ring = (ids) => {
      const pts = [];
      ids.forEach((i, k) => { const a = arc(i); pts.push(...(k ? a.slice(1) : a)); });
      return pts;
    };
    return topo.objects.countries.geometries.map((g) => {
      let polygons = [];
      if (g.type === 'Polygon') polygons = [g.arcs.map(ring)];
      else if (g.type === 'MultiPolygon') polygons = g.arcs.map((p) => p.map(ring));
      return { id: g.id, enName: g.properties.name, polygons };
    });
  }

  // ---------- Geometri ----------

  function ringAreaKm2(ring) {
    // Küre üzerinde yaklaşık alan
    const R = 6371;
    const rad = Math.PI / 180;
    let s = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [l1, p1] = ring[i];
      const [l2, p2] = ring[i + 1];
      s += (l2 - l1) * rad * (2 + Math.sin(p1 * rad) + Math.sin(p2 * rad));
    }
    return Math.abs((s * R * R) / 2);
  }

  function polygonArea(poly) {
    return Math.max(0, ringAreaKm2(poly[0]) - poly.slice(1).reduce((a, r) => a + ringAreaKm2(r), 0));
  }

  function bboxOf(rings) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rings) for (const [x, y] of r) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return [minX, minY, maxX, maxY];
  }

  // ---------- Yükleme ----------

  function build(raw) {
    // Aynı ülkeye ait parçaları (ör. Somali + Somaliland) tek ülkede birleştir
    const merged = [];
    const byA2 = new Map();
    for (const c of raw) {
      if (!c.polygons.length || c.id === '010') continue;   // Antarktika yok
      c.a2 = ISO[c.id] || (NO_CODE[c.enName] || {}).a2 || null;
      const host = c.a2 && byA2.get(c.a2);
      if (host) {
        if (!ISO[host.id]) host.id = c.id;   // kimlik olarak resmi kodu olan parçayı tut
        host.polygons.push(...c.polygons);
        continue;
      }
      if (c.a2) byA2.set(c.a2, c);
      merged.push(c);
    }

    const list = [];
    for (const c of merged) {
      // 180. meridyende kesilip birleşmiş halkalar: batı yarısını +360'a taşı
      c.polygons = c.polygons.map((p) => {
        const jumps = p[0].some((pt, i) => i && Math.abs(pt[0] - p[0][i - 1][0]) > 180);
        return jumps ? p.map((r) => r.map(([x, y]) => [x < 0 ? x + 360 : x, y])) : p;
      });
      const extra = NO_CODE[c.enName] || {};
      const a2 = c.a2;
      let name = extra.name || c.enName;
      let nameEn = c.enName;
      if (a2) {
        try { name = NAME_OVERRIDES[a2] || displayNames.of(a2) || name; } catch { /* bilinmeyen kod */ }
        try { nameEn = NAME_OVERRIDES_EN[a2] || displayNamesEn.of(a2) || nameEn; } catch { /* bilinmeyen kod */ }
      }
      const polys = c.polygons.map((p) => ({ rings: p, bbox: bboxOf([p[0]]), area: polygonArea(p) }));
      const area = polys.reduce((s, p) => s + p.area, 0);
      const main = polys.reduce((a, b) => (b.area > a.area ? b : a));
      const center = [(main.bbox[1] + main.bbox[3]) / 2, (main.bbox[0] + main.bbox[2]) / 2];
      list.push({
        id: c.id || c.enName, a2, name, nameEn, area, center, polys,
        inQuiz: !!a2 && !NOT_IN_QUIZ.has(a2),
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return list;
  }

  function load() {
    if (!loading) {
      loading = fetch('data/countries-50m.json')
        .then((r) => {
          if (!r.ok) throw new Error('Ülke verisi yüklenemedi');
          return r.json();
        })
        .then((topo) => { all = build(decodeTopo(topo)); return all; })
        .catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  // ---------- Sorgular ----------

  function quizPool(minAreaKm2 = 0) {
    return all.filter((c) => c.inQuiz && c.area >= minAreaKm2);
  }

  function nearest(country, pool, n) {
    const d = (c) => U.haversineKm(
      { lat: country.center[0], lng: country.center[1] },
      { lat: c.center[0], lng: c.center[1] });
    return pool.filter((c) => c !== country)
      .map((c) => ({ c, d: d(c) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((x) => x.c);
  }

  function flagUrl(a2) {
    return `https://flagcdn.com/w320/${a2.toLowerCase()}.png`;
  }

  function toFeature(c) {
    return {
      type: 'Feature',
      properties: { id: c.id },
      geometry: { type: 'MultiPolygon', coordinates: c.polys.map((p) => p.rings) },
    };
  }

  function featureCollection(list = all) {
    return { type: 'FeatureCollection', features: list.map(toFeature) };
  }

  // Seçili dile göre ülke adı; data/meta.js'teki düzenlenmiş adlar önceliklidir
  // (tarayıcının verdiği "Kongo - Kinşasa" yerine "Kongo Demokratik Cumhuriyeti")
  let metaByA2 = null;
  function label(c) {
    if (!metaByA2 && window.NEREYIZ_META) metaByA2 = new Map(window.NEREYIZ_META.map((m) => [m.a2, m]));
    const m = metaByA2 && c.a2 ? metaByA2.get(c.a2) : null;
    if (U.lang() === 'en') return (m && m.en) || c.nameEn;
    return (m && m.name) || c.name;
  }

  function byId(id) {
    return all.find((c) => c.id === id) || null;
  }

  // Ülkenin siluetini SVG olarak çiz (uzak denizaşırı parçalar hariç)
  function silhouetteSvg(c) {
    const main = c.polys.reduce((a, b) => (b.area > a.area ? b : a));
    const mc = { lat: (main.bbox[1] + main.bbox[3]) / 2, lng: (main.bbox[0] + main.bbox[2]) / 2 };
    let polys = c.polys.filter((p) => {
      if (p === main) return true;
      if (p.area < main.area * 0.002) return false;
      const pc = { lat: (p.bbox[1] + p.bbox[3]) / 2, lng: (p.bbox[0] + p.bbox[2]) / 2 };
      return U.haversineKm(mc, pc) < 3500;
    });

    // 180. meridyeni aşan ülkeler (Rusya, Fiji…) için boylamları kaydır
    const lngs = polys.flatMap((p) => [p.bbox[0], p.bbox[2]]);
    const wrap = Math.max(...lngs) - Math.min(...lngs) > 180;
    polys = polys.map((p) => p.rings.map((r) => r.map(([x, y]) => [wrap && x < 0 ? x + 360 : x, y])));

    const [minX, minY, maxX, maxY] = bboxOf(polys.flat());
    const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const w = (maxX - minX) * k;
    const h = maxY - minY;
    const size = 300;
    const scale = size / Math.max(w, h);
    const ox = (size - w * scale) / 2;
    const oy = (size - h * scale) / 2;
    const d = polys.map((p) => p.map((r) =>
      'M' + r.map(([x, y]) => `${(ox + (x - minX) * k * scale).toFixed(1)},${(oy + (maxY - y) * scale).toFixed(1)}`).join('L') + 'Z',
    ).join('')).join('');
    return `<svg viewBox="-10 -10 ${size + 20} ${size + 20}" class="silhouette" role="img" aria-label="Ülke silueti"><path d="${d}" fill-rule="evenodd"/></svg>`;
  }

  return {
    load, quizPool, nearest, flagUrl, featureCollection, toFeature, byId, silhouetteSvg, label,
    get all() { return all; },
  };
})();
