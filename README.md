# Weather Sky for Home Assistant

**Your dashboard, under today's sky.**

Glance at the wall tablet and know the weather before you read a number. Weather Sky puts a living sky
behind every dashboard: clouds drift, rain and snow fall, lightning strikes, and the sun and moon stand
where they stand over your home, from dawn through night.

## Why you will like it

- **The weather at a glance.** The sky follows your own weather entity and changes with it.
- **Every dashboard, no editing.** Install it once; your pages and cards stay as they are.
- **Works with your theme.** One slider sets how strongly the sky shows through.
- **A matching look, if you want it.** The included Weather Sky theme has see-through cards made for the
  sky. Take it or keep yours, and turn it off at any time.
- **Its own page.** See what the sky shows now and why, and watch every weather side by side through a
  whole day of any date in the simulator.
- **Set up in a minute.** Pick the weather, done. No YAML.
- **Considerate.** The animation stops when a device asks for reduced motion.

## Install

Two steps. Both buttons need [HACS](https://hacs.xyz).

**1. Download.** Press the button, download **Weather Sky**. Restart Home Assistant only if it asks.

[![Open your Home Assistant and add Weather Sky to HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=luis-mc&repository=ha-weather-sky&category=integration)

**2. Set up.** Press the button, pick your weather, then reload the browser or app.

[![Open your Home Assistant and set up Weather Sky](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=weather_sky)

By hand: HACS > three dots > Custom repositories > add `https://github.com/luis-mc/ha-weather-sky`
as *Integration*, then Settings > Devices & services > Add integration > Weather Sky.

---

# Technical details

Needs Home Assistant 2026.10 or newer and a weather entity.

## Settings

On the **Weather Sky** page in the sidebar (Settings tab, administrators), or under Devices & services >
Weather Sky > Configure. Changes show at once on open pages.

| Setting | Meaning |
|---|---|
| Weather | the weather entity to show |
| Sky strength | 100 % covers the theme's background, lower lets it show through, 0 % hides the sky |
| Use the Weather Sky theme | asked at setup, off by default: makes the included theme the default |

## Themes

Works with any theme and needs none. It is one layer for the whole app, behind every page, so it carries on as you move around. A dashboard view with
a background of its own covers it.

The plugin includes the **Weather Sky** theme (see-through dark cards, white text). Setup asks whether to use
it: yes makes it the default theme, no leaves yours alone. Either way it is listed in your profile, so each
device can pick it. Turning the setting off, or removing the plugin, brings your previous default back.

Without it:

- Solid cards hide the sky behind them.
- With a light theme, text that sits directly on the background can be hard to read over a dark sky:
  lower the strength.

If the weather entity is unavailable or removed, the sky shows only the sun, moon and stars, and after
15 minutes a repair notice says so.

The animation stops when the device asks for reduced motion. It relies on how Home Assistant builds its
dashboard pages, so a Home Assistant update can need a plugin update.
