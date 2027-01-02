// The sky behind the pages: <weather-sky-bg>. Sun and moon stand where they really are over the home
// (hass.config latitude and longitude), the colours follow the sun's height, the weather sits on top.

const RAD = Math.PI / 180;
const OBLIQUITY = 23.4397 * RAD;

// Altitude and compass azimuth (degrees) of a body with right ascension and declination (radians).
function horizontal(d, ra, dec, lat, lon) {
  const H = (280.16 + 360.9856235 * d + lon) * RAD - ra, phi = lat * RAD;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { alt: alt / RAD, az: (az / RAD + 540) % 360 };
}

// Low-precision positions (within about a degree), plenty for a picture of the sky.
export function sky(time, lat, lon) {
  const d = time / 864e5 - 10957.5; // days since 1 January 2000, 12:00 UTC
  const M = (357.5291 + 0.98560028 * d) * RAD;
  const L = M + (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M) + 282.9372) * RAD;
  const sun = horizontal(d, Math.atan2(Math.sin(L) * Math.cos(OBLIQUITY), Math.cos(L)), Math.asin(Math.sin(OBLIQUITY) * Math.sin(L)), lat, lon);
  const Mm = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD;
  const l = (218.316 + 13.176396 * d) * RAD + 6.289 * RAD * Math.sin(Mm), b = 5.128 * RAD * Math.sin(F);
  const moon = horizontal(d,
    Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l)),
    Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)), lat, lon);
  const apart = (((l - L) / RAD) % 360 + 360) % 360; // 0 new, 180 full
  moon.lit = (1 - Math.cos(apart * RAD)) / 2;
  moon.waxing = apart < 180;
  return { sun, moon };
}

// Sky colours (top, middle, horizon) at sun altitudes; morning and evening differ around the horizon.
const STOPS = [-18, -11, -6, -1, 4, 12, 30];
const DAWN = [['#050a19', '#0a1330', '#16213f'], ['#07102a', '#121f4a', '#27345d'], ['#10204a', '#34447a', '#7d5a7c'],
  ['#1d3a70', '#6a5f8e', '#c97a68'], ['#28558f', '#6f86ae', '#c9946c'], ['#24619e', '#4682b4', '#7fa3bb'], ['#10467f', '#1f619c', '#3a7cb0']];
const DUSK = [['#050a19', '#0a1330', '#16213f'], ['#08102a', '#171e4a', '#33305a'], ['#111d46', '#3d3668', '#8c4658'],
  ['#1c2a5c', '#76416c', '#c95a36'], ['#27437c', '#805a78', '#c87c40'], ['#24578f', '#4f78a4', '#a98d77'], ['#10467f', '#1f619c', '#3a7cb0']];
// Per weather: how much of the sky is covered, and how much darker it gets.
const COVER = { sunny: [0, 0], 'clear-night': [0, 0], partlycloudy: [0.25, 0], windy: [0.1, 0], cloudy: [0.82, 0.12], 'windy-variant': [0.75, 0.1],
  fog: [0.88, 0], rainy: [0.85, 0.28], pouring: [0.92, 0.45], lightning: [0.92, 0.48], 'lightning-rainy': [0.92, 0.52],
  snowy: [0.85, 0], 'snowy-rainy': [0.85, 0.15], hail: [0.88, 0.32], exceptional: [0.6, 0.2] };

// What the forecast adds to its condition, when it does: how much cloud, how hard and which way the wind
// blows, how far one can see. Anything it does not say keeps the usual look of the condition.
const DRY = ['sunny', 'clear-night', 'partlycloudy', 'cloudy', 'windy', 'windy-variant'];
const KMH = { 'km/h': 1, 'm/s': 3.6, mph: 1.609, kn: 1.852, 'ft/s': 1.097 };
export function detail(state, a = {}, lat = 45) {
  const known = (v) => typeof v === 'number' && Number.isFinite(v);
  const factor = KMH[a.wind_speed_unit || 'km/h'];
  const speed = known(a.wind_speed) && factor ? a.wind_speed * factor : null;
  const gust = known(a.wind_gust_speed) && factor ? a.wind_gust_speed * factor : 0;
  const blow = speed === null ? null : Math.max(speed, gust * 0.7);
  // Clouds of a dry sky follow the real share; rain, snow and fog are overcast whatever it says.
  const clouds = DRY.includes(state) && known(a.cloud_coverage) ? Math.round(a.cloud_coverage / 10) * 10 : null;
  // The bearing is where the wind comes from. The view faces south (north below the equator): a wind
  // from the east blows things to the right.
  const toRight = known(a.wind_bearing) && (Math.sin(a.wind_bearing * RAD) > 0) === (lat >= 0);
  const km = known(a.visibility) ? a.visibility * (a.visibility_unit === 'mi' ? 1.609 : 1) : null;
  return {
    clouds,
    wind: blow === null ? 1 : blow < 10 ? 0 : blow < 25 ? 1 : blow < 45 ? 2 : 3,
    // Drawn blowing to the right, then mirrored when it should go the other way.
    mirror: known(a.wind_bearing) && !toRight,
    haze: km === null ? 0 : Math.round(Math.min(Math.max((8 - km) / 8, 0), 1) * 10) / 10,
  };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a) => `rgb${a === undefined ? '' : 'a'}(${c.map(Math.round).join(',')}${a === undefined ? '' : `,${a.toFixed(2)}`})`;
const ramp = (x, from, to) => { const t = Math.min(Math.max((x - from) / (to - from), 0), 1); return t * t * (3 - 2 * t); };

function colours(alt, morning, state, cover) {
  const table = morning ? DAWN : DUSK;
  let i = 0;
  while (i < STOPS.length - 2 && alt > STOPS[i + 1]) i++;
  const t = Math.min(Math.max((alt - STOPS[i]) / (STOPS[i + 1] - STOPS[i]), 0), 1);
  const [, dark] = COVER[state] || COVER.cloudy;
  const day = ramp(alt, -8, 15);
  return table[i].map((hex, k) => {
    const clear = mix(rgb(hex), rgb(table[i + 1][k]), t);
    const grey = 0.3 * clear[0] + 0.55 * clear[1] + 0.15 * clear[2];
    // An overcast sky is grey-blue, lighter in fog and snow, and keeps a trace of the dawn colour.
    let c = mix(clear, [grey * 0.92, grey * 1.0, grey * 1.1], cover);
    if (state === 'fog' || state === 'snowy') c = mix(c, [108, 124, 146], 0.3 * day);
    c = mix(c, [6, 9, 18], 0.22 * cover * day); // overcast days stay dim enough to read over
    return state === 'exceptional' ? mix(c, [96, 14, 16], 0.6) : mix(c, [6, 9, 18], dark);
  });
}

// Where a body sits on screen: the view faces south, east on the left (mirrored south of the equator).
function place(body, lat) {
  const az = lat < 0 ? (540 - body.az) % 360 : body.az;
  return { left: Math.min(Math.max((az - 60) / 240, 0), 1) * 88 + 6, top: 90 - Math.min(body.alt / 75, 1) * 82 };
}

// Only the lit part is drawn, with a soft terminator and a darker limb; the night side is barely there,
// so the sky shows through it.
function moonSvg(lit, waxing) {
  const k = 1 - 2 * lit; // 1 new, -1 full
  const path = `M50 6A44 44 0 0 1 50 94A${(44 * Math.abs(k)).toFixed(1)} 44 0 0 ${k > 0 ? 0 : 1} 50 6Z`;
  const seas = [[38, 30, 12, 10], [60, 38, 9, 11], [55, 62, 15, 11], [33, 55, 8, 13], [68, 70, 6, 5], [44, 77, 4, 4], [72, 28, 4, 4]]
    .map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`).join('');
  return '<svg viewBox="0 0 100 100">' +
    '<radialGradient id="mg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffdf4"/><stop offset=".7" stop-color="#e4e0d0"/><stop offset=".9" stop-color="#b9bcc4" stop-opacity=".85"/><stop offset="1" stop-color="#9aa6c0" stop-opacity=".35"/></radialGradient>' +
    '<filter id="ms" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="mb"><feGaussianBlur stdDeviation="2.4"/></filter>' +
    `<clipPath id="ml"><path d="${path}"/></clipPath><g${waxing ? '' : ' transform="matrix(-1 0 0 1 100 0)"'}>` +
    '<circle cx="50" cy="50" r="43" fill="#8fa3cf" fill-opacity=".07" filter="url(#ms)"/>' +
    `<g filter="url(#ms)"><path d="${path}" fill="url(#mg)"/></g><g clip-path="url(#ml)"><g filter="url(#mb)" fill="#77766f" fill-opacity=".34">${seas}</g></g></g></svg>`;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const bit = (style) => `<i style="${style}"></i>`;
const many = (count, f) => Array.from({ length: count }, f).join('');
const run = (name, d, ease = 'linear') => `animation:${name} ${d.toFixed(2)}s ${ease} -${rnd(0, d).toFixed(2)}s infinite`;
function cloud(k, count, o, c, speed) {
  const near = (k % 3) / 2; // 0 far, 1 near
  const width = rnd(20, 27) + near * 16;
  const top = -6 + (k / count) * 82 + rnd(-5, 5);
  const time = (rnd(75, 95) - near * 28) * speed;
  const id = `c${Math.random().toString(36).slice(2, 8)}`;
  // A row of overlapping puffs, taller in the middle, on a flat base.
  const puffs = Array.from({ length: 6 }, (_, n) => {
    const r = rnd(17, 24) + Math.sin((n + 0.5) / 6 * Math.PI) * 20;
    return `<circle cx="${(34 + n * 26 + rnd(-5, 5)).toFixed(0)}" cy="${(78 - r * 0.55 + rnd(-4, 4)).toFixed(0)}" r="${r.toFixed(0)}"/>`;
  }).join('');
  return `<i style="left:-50%;top:${top.toFixed(0)}%;width:${width.toFixed(0)}%;opacity:${(o * (0.65 + near * 0.35) * 0.55).toFixed(2)};filter:blur(${(4 - near * 2.5).toFixed(1)}px);animation:sail ${time.toFixed(0)}s linear -${(((k * 0.618 + 0.1) % 1) * time).toFixed(1)}s infinite">` +
    `<svg viewBox="0 0 200 100" style="display:block;width:100%;overflow:visible"><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="94"><stop offset="0" style="stop-color:var(--cloud,rgb(${c}))"/><stop offset="1" style="stop-color:var(--cloud,rgb(${c}))" stop-opacity=".25"/></linearGradient>` +
    `<g fill="url(#${id})">${puffs}<rect x="22" y="62" width="156" height="30" rx="15"/></g></svg></i>`;
}

const FX = {
  // A slanted drop travels along its own slant; with wind, some start off the left edge to fill it.
  rain: (count, o = 0.5, speed = 1, len = 30, slant = 0) => many(Math.round(count * (1 + slant / 60)), () => bit(`left:${rnd(-slant * 1.5, 104).toFixed(1)}%;top:-60px;width:2px;height:${rnd(len - 10, len + 10).toFixed(0)}px;rotate:${-slant}deg;--k:${Math.tan(slant * RAD).toFixed(3)};background:linear-gradient(transparent,rgba(190,225,255,${o}));${run('fall', rnd(0.8, 1.4) * speed)}`)),
  snow: (count, wind) => many(Math.round(count * (1 + wind / 4)), () => { const s = rnd(3, 9).toFixed(0); return bit(`left:${rnd(-wind * 30, 99).toFixed(1)}%;top:-14px;width:${s}px;height:${s}px;border-radius:50%;background:#fff;opacity:.85;--x:${[0, 140, 420, 800][wind]}px;${run('snow', rnd(9, 18))}`); }),
  hail: (count, wind) => many(Math.round(count * (1 + wind / 6)), () => bit(`left:${rnd(-wind * 20, 99).toFixed(1)}%;top:-14px;width:8px;height:8px;border-radius:50%;background:#e8f4ff;box-shadow:0 0 5px #bfe0ff;--x:${[0, 140, 360, 650][wind]}px;${run('fall', rnd(0.8, 1.2), 'cubic-bezier(.5,0,1,1)')}`)),
  // Puffy clouds in rows from top to bottom: far ones small and slow, near ones bigger.
  // The layer is faded as one: overlapping clouds would otherwise add up and hide the text.
  clouds: (count, o, c = '255,255,255', speed = 1) => `<i style="inset:0;opacity:.45">${Array.from({ length: count }, (_, k) => cloud(k, count, o, c, speed)).join('')}</i>`,
  fog: () => [[2, 0.3, 26], [34, 0.2, 34], [66, 0.32, 30]].map(([t, o, d]) => bit(`left:-30%;top:${t}%;width:110%;height:230px;background:radial-gradient(closest-side,rgba(232,240,248,${o}),rgba(232,240,248,0));${run('drift', d, 'ease-in-out')};animation-direction:alternate`)).join(''),
  wind: (count) => many(count, () => bit(`left:-40%;top:${rnd(2, 96).toFixed(0)}%;width:${rnd(14, 30).toFixed(0)}%;height:2px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55));${run('gust', rnd(1.6, 3.4), 'ease-in')}`)),
  leaves: () => many(10, () => bit(`left:-24px;top:${rnd(8, 90).toFixed(0)}%;width:13px;height:8px;border-radius:12px 0;background:${['#e0a04a', '#c9d36a', '#d9774a'][Math.floor(rnd(0, 3))]};${run('leaf', rnd(5, 9))}`)),
  bolt: () => strike(24, 9, 0) + strike(68, 13, 3.6) + strike(46, 17, 7.8, true),
  warn: () => bit('inset:0;box-shadow:inset 0 0 90px 30px rgba(255,40,20,.85);background:radial-gradient(circle at 50% 35%,rgba(255,60,30,.6),rgba(200,10,10,.25) 55%,transparent 80%);animation:alarm 1.6s ease-in-out infinite'),
};
/* Lightning: a jagged channel (midpoint displacement) with thinner forks, so no two strikes look alike. */
function jag(x1, y1, x2, y2, spread) {
  if (spread < 3) return [[x2, y2]];
  const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * spread;
  const my = (y1 + y2) / 2 + (Math.random() - 0.5) * spread * 0.35;
  return [...jag(x1, y1, mx, my, spread / 2), ...jag(mx, my, x2, y2, spread / 2)];
}

// One strike: the lit cloud, the sky flash and (unless far away) the bolt, flickering together.
function strike(left, every, delay, far) {
  const run = (name) => `opacity:0;animation:${name} ${every}s linear ${delay}s infinite`;
  const glow = `<i style="left:calc(${left}% - 30%);top:-20%;width:60%;height:60%;background:radial-gradient(closest-side,rgba(214,224,255,${far ? 0.75 : 0.95}),rgba(150,165,235,.35) 55%,transparent);${run('zap')}"></i>`;
  const sky = `<i style="inset:0;background:#cdd8ff;${run('sheet')}"></i>`;
  if (far) return glow + sky;
  const main = [[100, 0], ...jag(100, 0, 60 + Math.random() * 80, 380, 90)];
  const forks = [0.25, 0.45, 0.62].map((at, i) => {
    const [x, y] = main[Math.floor(main.length * at)];
    const side = i % 2 ? 1 : -1;
    return [[x, y], ...jag(x, y, x + side * (30 + Math.random() * 45), y + 55 + Math.random() * 70, 34)];
  });
  const line = (pts, width, colour, opacity) => `<polyline points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const art = line(main, 14, '#8fa6ff', 0.18) + line(main, 6, '#b9c8ff', 0.45) + line(main, 2.2, '#fff', 1) +
    forks.map((f) => line(f, 4, '#b9c8ff', 0.3) + line(f, 1, '#fff', 0.85)).join('');
  return glow + sky + `<i style="left:calc(${left}% - 100px);top:0;width:200px;height:72%;${run('zap')}"><svg viewBox="0 0 200 390" preserveAspectRatio="xMidYMin meet" style="width:100%;height:100%;overflow:visible">${art}</svg></i>`;
}

function effects(state, { wind, clouds, haze }) {
  // Calm, breeze, strong, gale: steps far enough apart to be told apart at a glance.
  const slant = [0, 8, 18, 30][wind];
  const drift = [5, 1, 0.4, 0.18][wind]; // how long a cloud takes to cross, against a breeze
  const cloudy = (count, o, speed) => FX.clouds(count, o, undefined, speed ? Math.min(speed, drift) : drift);
  // A dry sky with a known cloud share shows that much; otherwise the usual for the condition.
  const dry = (usual, o, speed) => { const n = clouds === null ? usual : Math.round(clouds * 0.18); return n ? cloudy(n, o, speed) : ''; };
  // Strong wind shows in any weather, not only when the condition says windy.
  const gusts = state.startsWith('windy') || wind < 2 ? '' : wind === 2 ? FX.wind(7) : FX.wind(16) + FX.leaves();
  const scene = () => {
    switch (state) {
      case 'sunny': case 'clear-night': return dry(0, 0.55);
      case 'partlycloudy': return dry(6, 0.55);
      case 'cloudy': return dry(18, 0.6);
      case 'fog': return FX.fog();
      case 'rainy': return cloudy(9, 0.3) + FX.rain(70, 0.5, 1, 30, slant);
      case 'pouring': return cloudy(12, 0.36) + FX.rain(150, 0.65, 0.75, 42, slant);
      case 'lightning': return cloudy(14, 0.45) + FX.bolt();
      case 'lightning-rainy': return cloudy(12, 0.4) + FX.rain(100, 0.55, 0.8, 38, slant) + FX.bolt();
      case 'snowy': return cloudy(8, 0.3) + FX.snow(90, wind);
      case 'snowy-rainy': return cloudy(8, 0.3) + FX.rain(45, 0.5, 1, 30, slant) + FX.snow(45, wind);
      case 'hail': return cloudy(9, 0.34) + FX.hail(60, wind);
      case 'windy': return dry(0, 0.55, 0.35) + FX.wind(22) + FX.leaves();
      case 'windy-variant': return dry(14, 0.55, 0.35) + FX.wind(16) + FX.leaves();
      // Dark red clouds racing under the warning.
      case 'exceptional': return `<i style="inset:0;--cloud:rgb(120,38,34)">${cloudy(12, 0.8, 0.3)}</i>` + FX.warn();
      default: return '';
    }
  };
  // Poor visibility also brings drifting bands, as in fog.
  return scene() + gusts + (haze >= 0.8 && state !== 'fog' ? FX.fog() : '');
}

const FX_CSS = `
.sky{position:relative;overflow:hidden;height:100%}
.fx{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.fx i{position:absolute;display:block}
.fx.mirror{scale:-1 1}
.haze{position:absolute;inset:0;-webkit-mask:linear-gradient(rgba(0,0,0,.75),#000 70%);mask:linear-gradient(rgba(0,0,0,.75),#000 70%)}
/* Down the whole sky, however tall: at least 1000px, which keeps small previews as they were. */
@keyframes fall{to{translate:var(--x,calc(max(1000px,100cqh + 80px) * var(--k,0))) max(1000px,100cqh + 80px)}}
@keyframes snow{33%{translate:calc(24px + var(--x,0px) * .33) calc(max(960px,100cqh + 40px) / 3)}66%{translate:calc(var(--x,0px) * .66 - 18px) calc(max(960px,100cqh + 40px) * 2 / 3)}to{translate:calc(12px + var(--x,0px)) max(960px,100cqh + 40px)}}
@keyframes sail{to{translate:155cqw 0}}
@keyframes twinkle{50%{opacity:.15}}
@keyframes alarm{50%{opacity:.2}}
@keyframes spin{to{rotate:360deg}}
@keyframes drift{to{translate:22cqw 0}}
@keyframes gust{to{translate:450cqw 0}}
@keyframes leaf{50%{translate:55cqw -60px;rotate:540deg}to{translate:110cqw 30px;rotate:1080deg}}
@keyframes zap{0%{opacity:0}.6%{opacity:1}1.4%{opacity:.15}2.2%{opacity:.95}3.4%{opacity:.25}4%{opacity:.7}7%,100%{opacity:0}}
@keyframes sheet{0%{opacity:0}.6%{opacity:.34}1.4%{opacity:.04}2.2%{opacity:.26}3.4%{opacity:.05}4%{opacity:.14}7%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.fx i{animation:none!important}}
.stars i{border-radius:50%;background:#fff}
/* Light added to the sky, not discs laid on it: both fade out with no edge. */
.sun,.moon{position:absolute;translate:-50% -50%;mix-blend-mode:screen}
.sun{width:640px;height:640px}
.moon{width:300px;height:300px;display:grid;place-items:center}
.moon svg{width:44px;height:44px}
.glow,.stars{position:absolute;inset:0}
.stars i{position:absolute}
`;

// One scene per weather and strength of wind and cloud, with every animation timed from the same zero, so the sky carries on across pages.
const SCENES = {};
// Stars keep their places for the life of the page.
const STARS = many(90, () => bit(`left:${rnd(1, 98).toFixed(1)}%;top:${rnd(1, 80).toFixed(1)}%;width:${rnd(1.5, 3).toFixed(1)}px;aspect-ratio:1;${run('twinkle', rnd(2, 6), 'ease-in-out')}`));

class WeatherSkyBg extends HTMLElement {
  connectedCallback() {
    this._sync();
    this._timer = setInterval(() => this.paint(), 60000);
  }

  disconnectedCallback() { clearInterval(this._timer); }

  _sync() {
    requestAnimationFrame(() => {
      for (const a of this.shadowRoot?.getAnimations() || []) if (a.startTime !== 0) a.startTime = 0;
    });
  }

  set hass(hass) {
    this._hass = hass;
    this.paint();
  }

  // `this.time` fixes the moment (the simulator uses it); otherwise now.
  paint() {
    const hass = this._hass;
    if (!hass) return;
    const entity = hass.states[this.getAttribute('entity') || 'weather.home'];
    const s = entity?.state;
    // No forecast: a plain sky with only the sun, moon and stars, never made-up weather.
    const state = (s && s !== 'unavailable' && s !== 'unknown' ? s : 'sunny');
    const lat = hass.config?.latitude ?? 45, lon = hass.config?.longitude ?? 0;
    const time = this.time ?? Date.now();
    const { sun, moon } = sky(time, lat, lon);
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>${FX_CSS}:host{position:absolute;inset:0;display:block;container-type:size;pointer-events:none}</style>` +
        `<div class="sky"><div class="stars">${STARS}</div><div class="sun"></div><div class="moon"></div><div class="glow"></div><div class="haze"></div><div class="fx" aria-hidden="true"></div></div>`;
    }
    const $ = (c) => this.shadowRoot.querySelector(`.${c}`);
    const more = detail(state, entity?.attributes, lat);
    const cover = more.clouds === null ? (COVER[state] || COVER.cloudy)[0] : more.clouds * 0.0085;
    const morning = sun.az < 180;
    const [top, mid, low] = colours(sun.alt, morning, state, cover);
    $('sky').style.background = `linear-gradient(180deg,${css(top)},${css(mid)} 55%,${css(low)})`;

    const night = 1 - ramp(sun.alt, -12, -3), clear = 1 - cover;
    $('stars').style.opacity = (night * Math.max(clear - 0.05, 0) * (1 - 0.45 * moon.lit * (moon.alt > 0))).toFixed(2);

    // Warm light on the horizon, under the sun, while it is low.
    const low_ = ramp(sun.alt, -9, 0) * (1 - ramp(sun.alt, 2, 14));
    const at = place(sun, lat);
    $('glow').style.background = `radial-gradient(70% 45% at ${at.left}% 100%,${css(morning ? [255, 170, 130] : [255, 128, 62], 0.55 * low_ * (1 - cover * 0.85))},transparent 100%)`;

    const warm = 1 - ramp(sun.alt, 1, 18);
    const core = mix([255, 246, 214], morning ? [255, 184, 128] : [255, 134, 58], warm);
    const halo = mix([190, 215, 255], core, 0.35 + 0.65 * warm);
    Object.assign($('sun').style, {
      left: `${at.left}%`, top: `${at.top}%`,
      opacity: (ramp(sun.alt, -2.5, 2) * Math.max(1 - cover * 1.05, 0)).toFixed(2),
      // A round, soft core; the haze around it spreads sideways when the sun is low.
      background: `radial-gradient(circle closest-side,${css([255, 255, 250])} 0,${css([255, 252, 232], 0.97)} 3.2%,${css(core, 0.8)} 5.4%,` +
        `${css(core, 0.4)} 8.5%,${css(core, 0.16)} 15%,${css(core, 0)} 30%),` +
        `radial-gradient(ellipse ${Math.round(320 * (0.75 + 0.25 * warm))}px ${Math.round(320 * (0.75 - 0.42 * warm))}px,` +
        `${css(halo, 0.17)} 0,${css(halo, 0.08)} 35%,${css(halo, 0.025)} 68%,${css(halo, 0)})`,
    });

    const m = place(moon, lat), disc = $('moon');
    Object.assign(disc.style, {
      left: `${m.left}%`, top: `${m.top}%`,
      background: `radial-gradient(circle closest-side,rgba(206,218,255,${(0.3 * night * moon.lit + 0.06).toFixed(2)}) 8%,rgba(170,190,245,${(0.1 * night).toFixed(2)}) 30%,rgba(150,170,230,0))`,
      // Pale by day, bright at night, gone behind thick cloud.
      opacity: (ramp(moon.alt, -1.5, 1.5) * (0.42 + 0.53 * night) * Math.max(1 - cover, 0.06) * (moon.lit > 0.02)).toFixed(2),
    });
    const phase = `${Math.round(moon.lit * 50)}${moon.waxing}`;
    if (disc._phase !== phase) { disc._phase = phase; disc.innerHTML = moonSvg(moon.lit, moon.waxing); }

    // Clouds take the light of the hour: white by day, pink or orange at the edges of it, slate at night.
    const day = ramp(sun.alt, -8, 10);
    let cloudColour = mix([72, 86, 120], [235, 241, 250], day);
    cloudColour = mix(cloudColour, morning ? [240, 170, 150] : [242, 138, 92], 0.75 * low_);
    cloudColour = mix(cloudColour, [96, 108, 130], (COVER[state] || COVER.cloudy)[1] * 1.3);
    const fx = $('fx');
    fx.style.setProperty('--cloud', css(cloudColour));
    fx.style.opacity = ((this.getAttribute('dim') || 0.6) * (1 - 0.35 * ramp(sun.alt, -8, 10))).toFixed(2);
    const key = `${state} ${more.wind} ${more.clouds} ${more.haze >= 0.8}`;
    if (fx._key !== key) { fx._key = key; fx.innerHTML = SCENES[key] ||= effects(state, more); this._sync(); }
    fx.classList.toggle('mirror', more.mirror);
    // Poor visibility: a grey veil, darker at night.
    Object.assign($('haze').style, { background: css(mix([52, 60, 78], [158, 168, 184], day)), opacity: Math.min(more.haze * more.haze * 1.15, 0.94).toFixed(2) });
    this.info = { sun, moon, state };
  }
}
if (!customElements.get('weather-sky-bg')) customElements.define('weather-sky-bg', WeatherSkyBg);
