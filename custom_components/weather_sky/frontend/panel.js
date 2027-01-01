// The Weather Sky page in the sidebar: what the sky shows now, every weather, a day simulator,
// where the data comes from, and the settings (administrators).
import { sky } from './sky.js';

const NAMES = {
  sunny: 'Sunny', 'clear-night': 'Clear night', partlycloudy: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog',
  rainy: 'Rain', pouring: 'Pouring', lightning: 'Lightning', 'lightning-rainy': 'Thunderstorm', snowy: 'Snow',
  'snowy-rainy': 'Sleet', hail: 'Hail', windy: 'Windy', 'windy-variant': 'Windy and cloudy', exceptional: 'Severe weather',
};
const DRAWS = {
  sunny: 'Sun, clear sky', 'clear-night': 'Moon and stars', partlycloudy: 'A few clouds', cloudy: 'Overcast',
  fog: 'Drifting bands of fog', rainy: 'Clouds and rain', pouring: 'Heavy, slanted rain', lightning: 'Clouds and strikes',
  'lightning-rainy': 'Strikes and rain', snowy: 'Falling snow', 'snowy-rainy': 'Rain and snow together', hail: 'Hailstones',
  windy: 'Gusts and leaves', 'windy-variant': 'Gusts, leaves and fast clouds', exceptional: 'A warning glow',
};
const TABS = [['now', 'Now'], ['types', 'Weather types'], ['sim', 'Simulator'], ['data', 'Data'], ['settings', 'Settings']];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const moment = (date, minutes) => new Date(`${date}T00:00`).getTime() + minutes * 60000;

// A piece of sky in a box, showing any weather at any moment.
function scene(hass, state, time) {
  const el = document.createElement('weather-sky-bg');
  el.setAttribute('entity', 'weather.sample');
  el.setAttribute('dim', '0.9');
  show(el, hass, state, time);
  return el;
}
function show(el, hass, state, time) {
  el.time = time;
  el.hass = { states: { 'weather.sample': { state } }, config: hass.config };
}

// When the sun crosses the horizon on a day, to about five minutes.
function horizonTimes(hass, date) {
  const lat = hass.config.latitude ?? 45, lon = hass.config.longitude ?? 0;
  const found = {};
  let was;
  for (let m = 0; m <= 1440; m += 5) {
    const up = sky(moment(date, m), lat, lon).sun.alt > -0.8;
    if (was !== undefined && up !== was) found[up ? 'rise' : 'set'] = moment(date, m);
    was = up;
  }
  return found;
}

class WeatherSkyPanel extends HTMLElement {
  set hass(hass) {
    this._hass = hass;
    if (!this.shadowRoot) this._build();
    this.shadowRoot.querySelector('ha-menu-button').hass = hass;
    if (this._tab === 'now') this._now();
  }

  set narrow(narrow) {
    this._narrow = narrow;
    const menu = this.shadowRoot?.querySelector('ha-menu-button');
    if (menu) menu.narrow = narrow;
  }

  connectedCallback() { this._listen(); }

  disconnectedCallback() {
    this._stop();
    this._unsubscribe?.then((off) => off());
    this._unsubscribe = null;
  }

  _listen() {
    if (!this._hass || this._unsubscribe) return;
    this._unsubscribe = this._hass.connection.subscribeMessage((settings) => {
      this._settings = settings;
      this._key = null;
      if (this._tab === 'now') this._now();
      if (this._tab === 'settings') this._form();
    }, { type: 'weather_sky/subscribe' });
  }

  _build() {
    const tabs = TABS.filter(([id]) => id !== 'settings' || this._hass.user?.is_admin);
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>
      :host { display: block; min-height: 100vh; background: var(--lovelace-background, var(--primary-background-color)); color: var(--primary-text-color); }
      header { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; min-height: var(--header-height, 56px); padding: 0 12px; font-size: 20px; }
      header span { flex: 1; white-space: nowrap; }
      nav { display: flex; overflow-x: auto; max-width: 100%; }
      button, select, input { font: inherit; font-size: 15px; color: inherit; }
      nav button { white-space: nowrap; background: none; border: 0; border-bottom: 3px solid transparent; padding: 10px 12px; cursor: pointer; }
      nav button[aria-selected="true"] { border-bottom-color: var(--primary-color); font-weight: 600; }
      main { padding: 12px; max-width: 1100px; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
      .box { border-radius: var(--ha-card-border-radius, 12px); background: var(--ha-card-background, var(--card-background-color)); padding: 14px 16px; }
      h3 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
      p, li { line-height: 1.5; }
      .muted { color: var(--secondary-text-color); font-size: 14px; }
      .warn { color: var(--warning-color); }
      /* The sky is drawn for a dark backdrop: its own colours and white labels, in any theme. */
      .view { position: relative; overflow: hidden; border-radius: var(--ha-card-border-radius, 12px); height: 360px; background: #101c30; }
      .caption { position: absolute; left: 12px; right: 12px; bottom: 10px; color: #fff; text-shadow: 0 1px 4px #000; font-size: 15px; }
      .caption b { display: block; font-size: 20px; font-weight: 600; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
      .grid .view { height: 190px; border: 0; padding: 0; text-align: left; cursor: pointer; content-visibility: auto; contain-intrinsic-size: 230px 190px; }
      .grid .caption b { font-size: 16px; }
      .grid .caption { font-size: 13px; }
      .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
      .controls input[type=range] { flex: 1; min-width: 200px; accent-color: var(--primary-color); }
      .controls select, .controls input[type=date], .action { background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 8px; padding: 8px 12px; cursor: pointer; }
      .action:disabled { opacity: .5; cursor: default; }
      dl { display: grid; grid-template-columns: minmax(110px, 30%) 1fr; gap: 6px 12px; margin: 0; }
      dt { color: var(--secondary-text-color); }
      dd { margin: 0; }
      label { display: block; margin: 14px 0 4px; font-weight: 500; }
    </style><header><ha-menu-button></ha-menu-button><span>Weather Sky</span><nav>${tabs.map(([id, title]) => `<button data-tab="${id}">${title}</button>`).join('')}</nav></header><main></main>`;
    this.shadowRoot.querySelector('ha-menu-button').narrow = this._narrow;
    this.shadowRoot.addEventListener('click', (e) => {
      const tab = e.target.closest('button[data-tab]');
      if (tab) { this._open(tab.dataset.tab); return; }
      const sample = e.target.closest('[data-sample]');
      if (sample) { this._picked = sample.dataset.sample; this._open('sim'); }
    });
    this._listen();
    this._open('now');
  }

  _open(tab) {
    this._stop();
    this._tab = tab;
    this._key = null;
    for (const b of this.shadowRoot.querySelectorAll('button[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab);
    const main = this.shadowRoot.querySelector('main');
    main.replaceChildren();
    ({ now: () => this._nowPage(main), types: () => this._types(main), sim: () => this._sim(main), data: () => this._data(main), settings: () => this._settingsPage(main) })[tab]();
  }

  _nowPage(main) {
    main.innerHTML = '<div class="view"><div class="caption"></div></div><div class="box"><h3>What is happening</h3><dl></dl></div>';
    this._preview = null;
    this._now();
  }

  _now() {
    const main = this.shadowRoot.querySelector('main');
    if (!this._settings || !main.querySelector('dl')) return;
    const h = this._hass;
    const id = this._settings.entity;
    const weather = h.states[id];
    const raw = weather?.state;
    const ok = raw && raw !== 'unavailable' && raw !== 'unknown';
    const state = ok ? raw : 'sunny';
    const key = `${id} ${raw} ${Math.floor(Date.now() / 60000)}`;
    if (!this._preview) {
      this._preview = scene(h, state);
      main.querySelector('.view').prepend(this._preview);
    } else if (key !== this._key) show(this._preview, h, state);
    this._key = key;
    const { sun, moon } = this._preview.info;
    main.querySelector('.caption').innerHTML = `<b>${esc(ok ? NAMES[state] || state : 'No weather')}</b>${esc(clock(Date.now()))} · ${esc(ok ? DRAWS[state] || '' : 'Only sun, moon and stars')}`;
    const a = weather?.attributes || {};
    const value = (v, unit) => (v === undefined || v === null ? null : `${v} ${unit || ''}`.trim());
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const theme = h.themes?.default_theme;
    const mine = h.selectedTheme?.theme;
    const rows = [
      ['Weather entity', `${a.friendly_name || id} (${id})`],
      ['State', ok ? raw : `<span class="warn">${esc(raw || 'entity missing')}</span>`, !ok],
      ['Temperature', value(a.temperature, a.temperature_unit)],
      ['Wind', value(a.wind_speed, a.wind_speed_unit)],
      ['Humidity', value(a.humidity, '%')],
      ['Forecast by', a.attribution],
      ['Sun', `${Math.round(sun.alt)}° ${sun.alt > 0 ? 'above' : 'below'} the horizon`],
      ['Moon', `${Math.round(moon.lit * 100)} % lit, ${moon.waxing ? 'growing' : 'shrinking'}, ${moon.alt > 0 ? 'up' : 'below the horizon'}`],
      ['Sky strength', `${this._settings.strength} %`],
      ['Theme', `Default: ${theme === 'default' ? 'Home Assistant' : theme}${mine ? ` · this device: ${mine}` : ''}`],
      ['Motion here', reduced ? '<span class="warn">Off: this device asks for reduced motion</span>' : 'Animations on', reduced],
    ];
    const html = rows.filter(([, v]) => v).map(([k, v, markup]) => `<dt>${k}</dt><dd>${markup !== undefined && String(v).startsWith('<span') ? v : esc(v)}</dd>`).join('');
    const list = main.querySelector('dl');
    if (list._html !== html) list.innerHTML = list._html = html;
  }

  _types(main) {
    main.innerHTML = '<div class="muted">Every condition Home Assistant can report, as the sky draws it. Tap one to try it at any hour.</div><div class="grid"></div>';
    const grid = main.querySelector('.grid');
    for (const [state, title] of Object.entries(NAMES)) {
      const tile = document.createElement('button');
      tile.className = 'view';
      tile.dataset.sample = state;
      tile.innerHTML = `<div class="caption"><b>${title}</b>${DRAWS[state]}</div>`;
      tile.prepend(scene(this._hass, state, moment(today(), (state === 'clear-night' ? 23 : 13) * 60)));
      grid.append(tile);
    }
  }

  _sim(main) {
    const now = new Date();
    const pick = this._picked || 'partlycloudy';
    main.innerHTML = `<div class="view"><div class="caption"></div></div>
      <div class="box"><div class="controls">
        <input type="date" aria-label="Day" value="${today()}">
        <select aria-label="Weather">${Object.entries(NAMES).map(([s, n]) => `<option value="${s}" ${s === pick ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button class="action">Play the day</button>
        <input type="range" aria-label="Time of day" min="0" max="1439" step="5" value="${now.getHours() * 60 + now.getMinutes()}">
      </div><div class="muted"></div></div>`;
    const date = main.querySelector('input[type=date]');
    const range = main.querySelector('input[type=range]');
    const select = main.querySelector('select');
    const play = main.querySelector('.action');
    let el;
    const draw = () => {
      const day = date.value || today();
      const time = moment(day, Number(range.value));
      if (!el) { el = scene(this._hass, select.value, time); main.querySelector('.view').prepend(el); } else show(el, this._hass, select.value, time);
      const { sun, moon } = el.info;
      main.querySelector('.caption').innerHTML = `<b>${clock(time)} · ${NAMES[select.value]}</b>Sun ${Math.round(sun.alt)}° · moon ${Math.round(moon.lit * 100)} % lit`;
      const t = horizonTimes(this._hass, day);
      main.querySelector('.box .muted').textContent = `Sunrise ${t.rise ? clock(t.rise) : 'none'} · sunset ${t.set ? clock(t.set) : 'none'}, at your home's location.`;
    };
    range.addEventListener('input', () => { this._stop(); draw(); });
    date.addEventListener('change', draw);
    select.addEventListener('change', () => { this._picked = select.value; draw(); });
    play.addEventListener('click', () => {
      if (this._timer) { this._stop(); return; }
      play.textContent = 'Pause';
      this._play = play;
      this._timer = setInterval(() => { range.value = (Number(range.value) + 5) % 1440; draw(); }, 80);
    });
    draw();
  }

  _stop() {
    clearInterval(this._timer);
    this._timer = null;
    if (this._play) this._play.textContent = 'Play the day';
  }

  _data(main) {
    const c = this._hass.config;
    main.innerHTML = `<div class="box"><h3>Weather</h3><p>From the weather entity chosen in Settings. Its integration (for example Met.no) fetches the forecast; Weather Sky only reads the current condition and asks no service of its own.</p>
        <p>If that entity is unavailable or missing, the sky shows only the sun, moon and stars, and after 15 minutes a repair notice says so.</p></div>
      <div class="box"><h3>Sun, moon and stars</h3><p>Worked out in your browser from the time and your home's location (${esc(c.latitude?.toFixed(2))}, ${esc(c.longitude?.toFixed(2))}, set under Settings > System > General). Positions are good to about a degree. The moon shows its real phase; the stars are decoration.</p></div>
      <div class="box"><h3>Colours</h3><p>The sky's colour follows the sun's height, with warmer mornings and evenings, and turns grey as the condition gets cloudier.</p></div>
      <div class="box"><h3>Privacy</h3><p>Nothing leaves your Home Assistant.</p></div>`;
  }

  _settingsPage(main) {
    main.innerHTML = '<div class="box"><h3>Settings</h3><div class="form muted">Loading…</div></div>';
    this._form();
  }

  _form() {
    const box = this.shadowRoot.querySelector('.form');
    const s = this._settings;
    if (!box || !s) return;
    const weathers = Object.values(this._hass.states).filter((x) => x.entity_id.startsWith('weather.'));
    if (!weathers.some((x) => x.entity_id === s.entity)) weathers.push({ entity_id: s.entity, attributes: {} });
    box.classList.remove('muted');
    box.innerHTML = `<label for="weather">Weather</label>
      <div class="controls"><select id="weather">${weathers.map((x) => `<option value="${esc(x.entity_id)}" ${x.entity_id === s.entity ? 'selected' : ''}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`).join('')}</select></div>
      <label for="strength">Sky strength: <output>${s.strength} %</output></label>
      <div class="controls"><input id="strength" type="range" min="0" max="100" step="5" value="${s.strength}"></div>
      <div class="muted">100 %: the sky covers your theme's background. Lower: your background shows through. 0 %: no sky.</div>
      <label><input id="theme" type="checkbox" ${s.theme ? 'checked' : ''}> Use the Weather Sky theme</label>
      <div class="muted">See-through dark cards and white text, set as the default theme. Devices with a theme picked in their profile keep it.</div>
      <p><button class="action">Save</button> <span class="muted" role="status"></span></p>`;
    const $ = (q) => box.querySelector(q);
    $('#strength').addEventListener('input', () => { $('output').textContent = `${$('#strength').value} %`; });
    $('.action').addEventListener('click', async () => {
      const status = $('[role=status]');
      $('.action').disabled = true;
      try {
        await this._hass.callWS({ type: 'weather_sky/update', weather: $('#weather').value, strength: Number($('#strength').value), theme: $('#theme').checked });
        status.textContent = 'Saved';
      } catch (err) {
        status.textContent = `Not saved: ${err.message}`;
      }
      const button = box.querySelector('.action');
      if (button) button.disabled = false;
    });
  }
}
if (!customElements.get('weather-sky-panel')) customElements.define('weather-sky-panel', WeatherSkyPanel);
