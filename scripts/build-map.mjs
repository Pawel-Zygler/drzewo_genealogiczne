// Builds src/data/mapa.json: country outlines for the "Mapa" view, drawn by the app itself
// (no map tiles or outside services). Europe comes from the detailed 1:50m set, the rest of
// the world from 1:110m. Coordinates are x = longitude, y = Mercator latitude in degrees
// (north up is negative), rounded to 0.01.
//
//   node scripts/build-map.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const fine = require('world-atlas/countries-50m.json');
const coarse = require('world-atlas/countries-110m.json');

const PL = {
  Poland: 'Polska', Germany: 'Niemcy', 'United Kingdom': 'Wielka Brytania', France: 'Francja', Czechia: 'Czechy',
  Slovakia: 'Słowacja', Ukraine: 'Ukraina', Belarus: 'Białoruś', Lithuania: 'Litwa', Latvia: 'Łotwa', Estonia: 'Estonia',
  Russia: 'Rosja', Sweden: 'Szwecja', Norway: 'Norwegia', Finland: 'Finlandia', Denmark: 'Dania', Netherlands: 'Holandia',
  Belgium: 'Belgia', Ireland: 'Irlandia', Spain: 'Hiszpania', Portugal: 'Portugalia', Italy: 'Włochy', Switzerland: 'Szwajcaria',
  Austria: 'Austria', Hungary: 'Węgry', Romania: 'Rumunia', Bulgaria: 'Bułgaria', Greece: 'Grecja', Serbia: 'Serbia',
  Croatia: 'Chorwacja', Slovenia: 'Słowenia', Moldova: 'Mołdawia', Turkey: 'Turcja', Iceland: 'Islandia',
  'Bosnia and Herz.': 'Bośnia i Hercegowina', Albania: 'Albania', 'North Macedonia': 'Macedonia Płn.', Montenegro: 'Czarnogóra',
  Luxembourg: 'Luksemburg', 'United States of America': 'Stany Zjednoczone', Canada: 'Kanada', Australia: 'Australia',
  Brazil: 'Brazylia', Argentina: 'Argentyna', China: 'Chiny', India: 'Indie', Japan: 'Japonia', Kazakhstan: 'Kazachstan',
  Egypt: 'Egipt', 'South Africa': 'RPA', Mexico: 'Meksyk', Israel: 'Izrael',
};
// Where the label sits when the middle of the largest piece is a poor spot (lon, lat).
const LABEL_AT = { Russia: [40, 56], Norway: [9, 61], 'United Kingdom': [-1.6, 52.9], France: [2.5, 46.8], Croatia: [16.3, 45.6], 'United States of America': [-98, 39], Canada: [-105, 57] };

const EUROPE = { w: -25, e: 45, s: 34, n: 72 };
const my = lat => -(Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) * 180) / Math.PI;
const r = v => Math.round(v * 100) / 100;

const rings = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat();
const bbox = g => {
  let w = 180, e = -180, s = 90, n = -90;
  for (const ring of rings(g)) for (const [x, y] of ring) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return { w, e, s, n };
};
const centre = g => {
  // Middle of the bounding box of the largest ring: good enough for a label.
  const big = rings(g).reduce((a, b) => (b.length > a.length ? b : a));
  const b = bbox({ type: 'Polygon', coordinates: [big] });
  return [(b.w + b.e) / 2, (b.s + b.n) / 2];
};
const path = g =>
  rings(g)
    .map(ring => {
      const pts = [];
      for (const [lon, lat] of ring) {
        const p = `${r(lon)} ${r(my(lat))}`;
        if (pts[pts.length - 1] !== p) pts.push(p);
      }
      return pts.length > 3 ? `M${pts.join('L')}Z` : '';
    })
    .join('');

const list = topo => feature(topo, topo.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');
const inEurope = f => {
  const b = bbox(f.geometry);
  const cx = (b.w + b.e) / 2, cy = (b.s + b.n) / 2;
  return f.properties.name === 'Russia' || (cx > EUROPE.w && cx < EUROPE.e && cy > EUROPE.s && cy < EUROPE.n);
};

const fineEurope = list(fine).filter(inEurope);
const fineNames = new Set(fineEurope.map(f => f.properties.name));
const all = [...fineEurope, ...list(coarse).filter(f => !fineNames.has(f.properties.name))];

const countries = all.map(f => {
  const name = f.properties.name;
  const b = bbox(f.geometry);
  const [lx, ly] = LABEL_AT[name] || centre(f.geometry);
  return {
    name: PL[name] || '',
    d: path(f.geometry),
    box: [r(b.w), r(my(b.n)), r(b.e), r(my(b.s))],
    at: [r(lx), r(my(ly))],
    ...(name === 'Poland' ? { home: true } : {}),
  };
});

const out = new URL('../src/data/mapa.json', import.meta.url);
writeFileSync(out, JSON.stringify({ countries }));
console.log(`${countries.length} countries, ${Math.round(JSON.stringify({ countries }).length / 1024)} kB`);
