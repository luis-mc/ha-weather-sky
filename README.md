# Weather Sky

An animated sky behind every Home Assistant dashboard: the weather now, and the sun and moon where they
stand over your home, from dawn through night.

## Install

1. HACS > three dots > Custom repositories > add `https://github.com/luis-mc/ha-weather-sky`, type Integration.
2. Download **Weather Sky**, then restart Home Assistant.
3. Settings > Devices & services > Add integration > **Weather Sky**.
4. Reload the browser or app.

## Settings

Devices & services > Weather Sky > Configure. Changes show at once on open pages.

| Setting | Meaning |
|---|---|
| Weather | the weather entity to show |
| Sky strength | 100 % covers the theme's background, lower lets it show through, 0 % hides the sky |
| Use the Weather Sky theme | asked at setup, off by default: makes the included theme the default |

## Themes

Works with any theme and needs none. The sky is a layer above the theme's background and below the cards.

The plugin includes the **Weather Sky** theme (see-through dark cards, white text). Setup asks whether to use
it: yes makes it the default theme, no leaves yours alone. Either way it is listed in your profile, so each
device can pick it. Turning the setting off, or removing the plugin, brings your previous default back.

Without it:

- Solid cards hide the sky behind them.
- With a light theme, text that sits directly on the background can be hard to read over a dark sky:
  lower the strength.

The animation stops when the device asks for reduced motion. It relies on how Home Assistant builds its
dashboard pages, so a Home Assistant update can need a plugin update.
