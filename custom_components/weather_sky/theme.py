"""The Weather Sky theme: listed with Home Assistant's themes, and the default if the user wants it."""

from __future__ import annotations

from homeassistant.components.frontend import (
    DATA_DEFAULT_DARK_THEME,
    DATA_DEFAULT_THEME,
    DATA_THEMES,
)
from homeassistant.const import EVENT_THEMES_UPDATED
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import DOMAIN

NAME = "Weather Sky"

# See-through dark cards and light text, made to be read over the sky.
THEME = {
    "ha-view-sections-column-gap": "16px",
    "ha-view-sections-narrow-column-gap": "8px",
    "ha-view-sections-row-gap": "8px",
    "ha-view-sections-column-min-width": "280px",
    "ha-view-sections-column-max-width": "2000px",
    "ha-font-family-body": "Roboto, Noto, sans-serif",
    "ha-font-size-scale": "1",
    "ha-card-border-radius": "22px",
    "ha-card-backdrop-filter": "blur(7px)",
    "modes": {
        "dark": {
            "lovelace-background": "linear-gradient(165deg, #1f3044, #3a5168) fixed",
            "primary-background-color": "#223348",
            "secondary-background-color": "#2b3f57",
            "card-background-color": "#2b3d54",
            "ha-card-background": "rgba(8, 20, 38, 0.55)",
            "ha-card-border-color": "rgba(255, 255, 255, 0.16)",
            "ha-section-background-color": "rgba(255, 255, 255, 0.08)",
            "divider-color": "rgba(255, 255, 255, 0.16)",
            "primary-text-color": "#ffffff",
            "secondary-text-color": "rgba(255, 255, 255, 0.82)",
            "disabled-text-color": "rgba(255, 255, 255, 0.5)",
            "primary-color": "#6cc0ff",
            "accent-color": "#ffd27a",
            "state-icon-color": "#cfe8ff",
            "success-color": "#8fe3a8",
            "warning-color": "#ffc066",
            "error-color": "#ff9d9d",
            "app-header-background-color": "#1b2a3d",
            "app-header-text-color": "#ffffff",
            "sidebar-background-color": "#1b2a3d",
            "sidebar-text-color": "#ffffff",
            "sidebar-icon-color": "rgba(255, 255, 255, 0.72)",
            "sidebar-selected-text-color": "#8fd0ff",
            "sidebar-selected-icon-color": "#8fd0ff",
        }
    },
}


def _store(hass: HomeAssistant) -> Store[dict]:
    """The default themes there were before ours."""
    return Store(hass, 1, DOMAIN)


async def async_use(hass: HomeAssistant, wanted: bool) -> None:
    """Make ours the default, or give the previous default back."""
    store = _store(hass)
    previous = await store.async_load()
    light = hass.data.get(DATA_DEFAULT_THEME)
    dark = hass.data.get(DATA_DEFAULT_DARK_THEME)
    if wanted:
        # After a restart HA has already fallen back, so what was saved first is what counts.
        if previous is None:
            await store.async_save({"light": light, "dark": dark})
        await _set(hass, NAME, NAME)
    elif previous is not None:
        # Only undo our own choice: the user may have picked another default since.
        if NAME in (light, dark):
            await _set(hass, previous["light"] or "default", previous["dark"] or "none")
        await store.async_remove()


async def _set(hass: HomeAssistant, light: str, dark: str) -> None:
    themes = hass.data[DATA_THEMES]
    data = {
        "name": light if light in themes or light == "default" else "default",
        "name_dark": dark if dark in themes or dark == "default" else "none",
    }
    await hass.services.async_call("frontend", "set_theme", data, blocking=True)


@callback
def async_register(hass: HomeAssistant, added_back: CALLBACK_TYPE) -> CALLBACK_TYPE:
    """List the theme, and keep it listed: reloading themes starts the list again."""

    @callback
    def add(_event: Event | None = None) -> None:
        themes = hass.data[DATA_THEMES]
        if NAME in themes:
            return
        themes[NAME] = THEME
        hass.bus.async_fire(EVENT_THEMES_UPDATED)
        if _event is not None:
            added_back()

    unsubscribe = hass.bus.async_listen(EVENT_THEMES_UPDATED, add)
    add()

    @callback
    def remove() -> None:
        unsubscribe()
        if hass.data[DATA_THEMES].pop(NAME, None):
            hass.bus.async_fire(EVENT_THEMES_UPDATED)

    return remove
