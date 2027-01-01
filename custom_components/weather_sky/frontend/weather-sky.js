// Puts the animated sky behind every dashboard: above the theme's background, below the cards.
// No theme or card changes here: a layer of its own, as visible as the strength setting says.
import './sky.js';

const LAYER = 'weather-sky-layer';

// Where the sky goes on screen: before each dashboard view, and inside each sidebar page a plugin brings.
// The search stops there: what is in them is not ours to walk.
const pages = (node, found = []) => {
  if (node.tagName === 'HUI-VIEW') {
    found.push({ holder: node.parentNode, before: node, watch: node });
    return found;
  }
  if (node.tagName === 'HA-PANEL-CUSTOM') {
    for (const panel of node.children) {
      if (!panel.shadowRoot) continue;
      // The page's own background is on the page itself: keep the sky above it, under its content.
      panel.style.isolation = 'isolate';
      found.push({ holder: panel.shadowRoot, before: panel.shadowRoot.firstChild, watch: panel });
    }
    return found;
  }
  for (const child of [...(node.shadowRoot?.children || []), ...node.children]) pages(child, found);
  return found;
};

let config = null; // { entity, strength } from the integration, null until it answers

function place(layer) {
  const box = (layer.parentElement || layer.getRootNode().host)?.getBoundingClientRect();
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
  for (const { holder, before, watch } of pages(app)) {
    let layer = [...holder.children].find((c) => c.localName === LAYER);
    if (!config.strength) {
      layer?.remove();
      continue;
    }
    if (!layer) {
      layer = document.createElement(LAYER);
      layer.style.cssText = 'display:block;position:fixed;bottom:0;z-index:-1;pointer-events:none';
      layer.append(document.createElement('weather-sky-bg'));
      // Before the content: after the theme's background, and a view stays the last child.
      holder.insertBefore(layer, before);
      new ResizeObserver(() => place(layer)).observe(watch);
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
  // Home Assistant builds pages as you move around and says nothing when one is ready: after each
  // move, look at every frame for a moment, so the sky is there with the page.
  let until = 0;
  const chase = () => {
    draw();
    if (performance.now() < until) requestAnimationFrame(chase);
  };
  const moved = () => {
    const running = performance.now() < until;
    until = performance.now() + 1500;
    if (!running) requestAnimationFrame(chase);
  };
  window.addEventListener('location-changed', moved);
  window.addEventListener('popstate', moved);
  moved();
  setInterval(draw, 1000);
  window.addEventListener('resize', draw);
}

if (!window.weatherSky) {
  window.weatherSky = true;
  start();
}
