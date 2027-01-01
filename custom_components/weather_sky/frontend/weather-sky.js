// Puts the animated sky behind Home Assistant: one layer for the whole app, above the theme's background
// and below everything else. It stays while you move between pages, so there is nothing to look for.
import './sky.js';

// The folder this file is served from carries the version.
const VERSION = new URL(import.meta.url).pathname.split('/').at(-2);
const NO_PAGE_BACKGROUND = 'partial-panel-resolver::before{display:none!important}';

const layer = document.createElement('div');
layer.id = 'weather-sky';
// Outside the app, so these are the theme's own values: what shows through when the sky is not full.
layer.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--lovelace-background,var(--primary-background-color))';
const sky = document.createElement('weather-sky-bg');
sky.setAttribute('dim', '0.9');

let settings = { entity: '', strength: 0 };
let home = null; // latitude and longitude
let weather; // the chosen entity's state
let details = {}; // and its attributes: cloud, wind, visibility
const clear = document.createElement('style');
clear.textContent = NO_PAGE_BACKGROUND;

const on = () => settings.strength > 0 && home !== null;

// Home Assistant paints the theme's background over the whole window and behind each view: with the sky
// on, ours takes that place. Sidebar pages brought by plugins paint their own.
function backgrounds(app) {
  const main = app.shadowRoot.querySelector('home-assistant-main');
  const panels = main?.shadowRoot?.querySelector('partial-panel-resolver');
  if (!panels) return;
  const set = (element, name) => (on() ? element.style.setProperty(name, 'transparent') : element.style.removeProperty(name));
  // Only when missing: appending again would wake the observer that calls this.
  if (on()) { if (clear.parentNode !== main.shadowRoot) main.shadowRoot.append(clear); }
  else clear.remove();
  set(main, '--lovelace-background');
  for (const panel of panels.children) {
    if (panel.localName === 'ha-panel-custom') set(panel, '--primary-background-color');
  }
}

function draw(app) {
  if (!on()) layer.remove();
  else {
    if (!layer.isConnected) document.body.prepend(layer);
    if (!sky.isConnected) layer.append(sky);
    sky.style.opacity = settings.strength / 100;
    sky.setAttribute('entity', settings.entity);
    sky.hass = { states: { [settings.entity]: { state: weather, attributes: details } }, config: home };
  }
  backgrounds(app);
}

// Runs once when the app's main element appears, and again if Home Assistant ever builds a new one.
async function watchPages(app, seen) {
  const main = app.shadowRoot.querySelector('home-assistant-main');
  if (!main || seen.has(main)) return;
  seen.add(main);
  await customElements.whenDefined('home-assistant-main');
  await main.updateComplete;
  // Whenever Home Assistant adds a page, or builds its frame late (slow phones), clear it again.
  new MutationObserver(() => backgrounds(app)).observe(main.shadowRoot, { childList: true, subtree: true });
  backgrounds(app);
}

async function start() {
  await customElements.whenDefined('home-assistant');
  const app = document.querySelector('home-assistant');
  const { conn } = await window.hassConnection;
  await app.updateComplete;

  const seen = new WeakSet();
  new MutationObserver(() => watchPages(app, seen)).observe(app.shadowRoot, { childList: true });
  watchPages(app, seen);

  window.addEventListener('location-changed', () => backgrounds(app));
  window.addEventListener('pageshow', () => draw(app));

  home = await conn.sendMessagePromise({ type: 'get_config' });
  let watched = '';
  let unwatch = null;
  await conn.subscribeMessage(async (message) => {
    settings = message;
    draw(app);
    if (message.entity === watched) return;
    watched = message.entity;
    weather = undefined;
    details = {};
    const off = unwatch;
    unwatch = null;
    await off?.();
    if (!watched) return;
    const entity = watched;
    // The short form of state updates: a = added, c = changed, r = removed.
    unwatch = await conn.subscribeMessage((update) => {
      const added = update.a?.[entity];
      const changed = update.c?.[entity];
      if (update.r?.includes(entity)) { weather = undefined; details = {}; }
      else {
        const state = added?.s ?? changed?.['+']?.s;
        if (state !== undefined) weather = state;
        details = added ? added.a || {} : { ...details, ...changed?.['+']?.a };
        for (const name of changed?.['-']?.a || []) delete details[name];
      }
      draw(app);
    }, { type: 'subscribe_entities', entity_ids: [entity] });
  }, { type: 'weather_sky/subscribe' });
}

if (!window.weatherSky) {
  window.weatherSky = { version: VERSION };
  start();
}
