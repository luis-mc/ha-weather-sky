// Puts the animated sky behind every dashboard: above the theme's background, below the cards.
// No theme or card changes here: a layer of its own, as visible as the strength setting says.
import './sky.js';

const LAYER = 'weather-sky-layer';

// Every dashboard view on screen. The search stops at a view: its cards are not ours to walk.
const views = (node, found = []) => {
  if (node.tagName === 'HUI-VIEW') found.push(node);
  else for (const child of [...(node.shadowRoot?.children || []), ...node.children]) views(child, found);
  return found;
};

let config = null; // { entity, strength } from the integration, null until it answers

function place(layer) {
  const box = layer.parentElement?.getBoundingClientRect();
  if (!box) return;
  Object.assign(layer.style, {
    left: `${Math.max(box.left, 0)}px`,
    width: `${box.width}px`,
    top: `${Math.max(box.top + window.scrollY, 0)}px`,
  });
}

function draw() {
  const app = document.querySelector('home-assistant');
  if (!app?.hass || !config) return;
  for (const view of views(app)) {
    const holder = view.parentNode;
    let layer = [...holder.children].find((c) => c.localName === LAYER);
    if (!config.strength) {
      layer?.remove();
      continue;
    }
    if (!layer) {
      layer = document.createElement(LAYER);
      layer.style.cssText = 'display:block;position:fixed;bottom:0;z-index:-1;pointer-events:none';
      layer.append(document.createElement('weather-sky-bg'));
      // Before the view: after the theme's background, and the view stays the last child.
      holder.insertBefore(layer, view);
      new ResizeObserver(() => place(layer)).observe(view);
    }
    layer.style.opacity = config.strength / 100;
    place(layer);
    const sky = layer.firstChild;
    const state = app.hass.states[config.entity]?.state;
    if (sky._drawn !== `${config.entity} ${state}`) {
      sky._drawn = `${config.entity} ${state}`;
      sky.setAttribute('entity', config.entity);
      sky.setAttribute('dim', '0.9');
      sky.hass = app.hass;
    }
  }
}

async function start() {
  await customElements.whenDefined('home-assistant');
  const app = document.querySelector('home-assistant');
  while (!app.hass?.connection) await new Promise((done) => setTimeout(done, 200));
  await app.hass.connection.subscribeMessage((message) => {
    config = message;
    draw();
  }, { type: 'weather_sky/subscribe' });
  // Home Assistant builds views as you move around and gives no event for it.
  setInterval(draw, 1000);
  window.addEventListener('resize', draw);
}

if (!window.weatherSky) {
  window.weatherSky = true;
  start();
}
