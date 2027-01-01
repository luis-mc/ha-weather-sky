"""Setup and what the pages are told."""

from datetime import timedelta

from homeassistant.components.frontend import DATA_DEFAULT_THEME, DATA_THEMES
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

# Imported first, so the test Home Assistant finds this custom_components folder, not its own.
from custom_components.weather_sky.const import DOMAIN  # noqa: F401


async def _add(hass, **answers):
    assert await async_setup_component(hass, "frontend", {})
    hass.states.async_set("weather.other", "sunny")
    hass.states.async_set("weather.home", "rainy")
    flow = await hass.config_entries.flow.async_init("weather_sky", context={"source": "user"})
    assert flow["type"] is FlowResultType.FORM
    done = await hass.config_entries.flow.async_configure(flow["flow_id"], answers)
    await hass.async_block_till_done()
    return done["result"]


async def test_pages_get_the_settings_and_every_change(hass, hass_ws_client):
    entry = await _add(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "weather_sky/subscribe"})
    assert (await client.receive_json())["success"]
    assert (await client.receive_json())["event"] == {"entity": "weather.home", "strength": 70, "theme": False}

    form = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(
        form["flow_id"], {"weather": "weather.other", "strength": 35, "theme": False}
    )
    assert (await client.receive_json())["event"] == {"entity": "weather.other", "strength": 35, "theme": False}

    await hass.config_entries.async_remove(entry.entry_id)
    assert (await client.receive_json())["event"]["strength"] == 0


async def test_no_weather_no_sky(hass):
    assert await async_setup_component(hass, "http", {})
    flow = await hass.config_entries.flow.async_init("weather_sky", context={"source": "user"})
    assert flow["type"] is FlowResultType.ABORT


async def test_the_theme_is_listed_and_used_only_if_asked(hass):
    entry = await _add(hass)
    assert "Weather Sky" in hass.data[DATA_THEMES]
    assert hass.data[DATA_DEFAULT_THEME] == "default"

    for wanted, expected in ((True, "Weather Sky"), (False, "default")):
        form = await hass.config_entries.options.async_init(entry.entry_id)
        await hass.config_entries.options.async_configure(
            form["flow_id"], {"weather": "weather.home", "strength": 70, "theme": wanted}
        )
        await hass.async_block_till_done()
        assert hass.data[DATA_DEFAULT_THEME] == expected


async def test_removing_gives_the_previous_theme_back(hass):
    entry = await _add(hass, theme=True)
    assert hass.data[DATA_DEFAULT_THEME] == "Weather Sky"
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.data[DATA_DEFAULT_THEME] == "default"
    assert "Weather Sky" not in hass.data[DATA_THEMES]


async def test_weather_gone_for_a_while_raises_a_notice(hass):
    await _add(hass)
    issues = ir.async_get(hass)

    async def later(minutes):
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=minutes))
        await hass.async_block_till_done()

    hass.states.async_set("weather.home", "unavailable")
    await hass.async_block_till_done()
    assert issues.async_get_issue("weather_sky", "no_weather") is None
    await later(16)
    assert issues.async_get_issue("weather_sky", "no_weather") is not None

    hass.states.async_set("weather.home", "cloudy")
    await hass.async_block_till_done()
    assert issues.async_get_issue("weather_sky", "no_weather") is None


async def test_the_page_is_in_the_sidebar_and_saves_settings(hass, hass_ws_client):
    entry = await _add(hass)
    assert "weather-sky" in hass.data["frontend_panels"]
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "weather_sky/update", "weather": "weather.other", "strength": 100, "theme": True}
    )
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    assert entry.options == {"weather": "weather.other", "strength": 100, "theme": True}
    assert hass.data[DATA_DEFAULT_THEME] == "Weather Sky"

    await hass.config_entries.async_unload(entry.entry_id)
    assert "weather-sky" not in hass.data["frontend_panels"]

