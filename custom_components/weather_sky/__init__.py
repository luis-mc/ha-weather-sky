"""Weather Sky: an animated sky behind every dashboard, following the weather and the sun at home."""

from __future__ import annotations

from pathlib import Path

import voluptuous as vol
from homeassistant.components import panel_custom, websocket_api
from homeassistant.components.frontend import add_extra_js_url, async_remove_panel
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from . import health, theme
from .const import CONF_STRENGTH, CONF_THEME, CONF_WEATHER, DOMAIN

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
CHANGED = f"{DOMAIN}_changed"
WEATHER_CHANGED = f"{DOMAIN}_weather_changed"
PANEL = "weather-sky"


def _settings(entry: ConfigEntry | None) -> dict:
    """What the pages need. No entry: strength 0, which removes the sky."""
    if entry is None:
        return {"entity": "", "strength": 0, "theme": False}
    options = {**entry.data, **entry.options}
    return {"entity": options[CONF_WEATHER], "strength": options[CONF_STRENGTH], "theme": options[CONF_THEME]}


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def _subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Send the settings now and after every change, to any signed-in user."""

    @callback
    def send(settings: dict) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], settings))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, CHANGED, send)
    connection.send_result(msg["id"])
    loaded = [
        e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED
    ]
    send(_settings(loaded[0] if loaded else None))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update",
        vol.Required(CONF_WEATHER): cv.entity_domain("weather"),
        vol.Required(CONF_STRENGTH): vol.All(vol.Coerce(int), vol.Range(min=0, max=100)),
        vol.Required(CONF_THEME): bool,
    }
)
@callback
def _update(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Save from the Weather Sky page: the same options as Configure."""
    if not (entries := hass.config_entries.async_entries(DOMAIN)):
        connection.send_error(msg["id"], "not_found", "Weather Sky is not set up")
        return
    values = {key: msg[key] for key in (CONF_WEATHER, CONF_STRENGTH, CONF_THEME)}
    hass.config_entries.async_update_entry(entries[0], options=values)
    connection.send_result(msg["id"])


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    websocket_api.async_register_command(hass, _subscribe)
    websocket_api.async_register_command(hass, _update)
    version = (await async_get_integration(hass, DOMAIN)).version
    url = f"/weather_sky_frontend/{version}"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(url, str(Path(__file__).parent / "frontend"), True)]
    )
    add_extra_js_url(hass, f"{url}/weather-sky.js")
    hass.data[DOMAIN] = f"{url}/panel.js"
    return True


def _wants_theme(entry: ConfigEntry) -> bool:
    return {**entry.data, **entry.options}[CONF_THEME]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    @callback
    def reapply() -> None:
        hass.async_create_task(theme.async_use(hass, _wants_theme(entry)))

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL,
        webcomponent_name="weather-sky-panel",
        module_url=hass.data[DOMAIN],
        sidebar_title="Weather Sky",
        sidebar_icon="mdi:weather-partly-cloudy",
        require_admin=False,
    )
    entry.runtime_data = theme.async_register(hass, reapply)
    watched = _settings(entry)["entity"]
    watch = [health.async_watch(hass, watched)]

    @callback
    def rewatch(entity_id: str) -> None:
        nonlocal watched
        if entity_id != watched:
            watched = entity_id
            watch.pop()()
            watch.append(health.async_watch(hass, entity_id))

    entry.async_on_unload(lambda: watch.pop()())
    entry.async_on_unload(async_dispatcher_connect(hass, WEATHER_CHANGED, rewatch))
    await theme.async_use(hass, _wants_theme(entry))
    entry.async_on_unload(entry.add_update_listener(_changed))
    async_dispatcher_send(hass, CHANGED, _settings(entry))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    async_remove_panel(hass, PANEL)
    entry.runtime_data()  # take the theme off the list
    async_dispatcher_send(hass, CHANGED, _settings(None))
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await theme.async_use(hass, False)


async def _changed(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await theme.async_use(hass, _wants_theme(entry))
    async_dispatcher_send(hass, CHANGED, _settings(entry))
    async_dispatcher_send(hass, WEATHER_CHANGED, _settings(entry)["entity"])
