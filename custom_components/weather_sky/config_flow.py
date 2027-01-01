"""One form: which weather, and how strongly the sky shows over the theme's background."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from .const import CONF_THEME, CONF_STRENGTH, CONF_WEATHER, DEFAULT_STRENGTH, DOMAIN


def _weather(hass: HomeAssistant) -> str | None:
    """The usual home forecast if there is one, else the first weather entity."""
    found = sorted(hass.states.async_entity_ids("weather"))
    for preferred in ("weather.home", "weather.forecast_home"):
        if preferred in found:
            return preferred
    return found[0] if found else None


def _form(weather: str, strength: float, theme: bool) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_WEATHER, default=weather): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="weather")
            ),
            vol.Required(CONF_STRENGTH, default=strength): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=0, max=100, step=5, unit_of_measurement="%",
                    mode=selector.NumberSelectorMode.SLIDER,
                )
            ),
            vol.Required(CONF_THEME, default=theme): selector.BooleanSelector(),
        }
    )


class WeatherSkyFlow(ConfigFlow, domain=DOMAIN):
    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title="Weather Sky", data=user_input)
        if (weather := _weather(self.hass)) is None:
            return self.async_abort(reason="no_weather")
        return self.async_show_form(step_id="user", data_schema=_form(weather, DEFAULT_STRENGTH, False))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return WeatherSkyOptions()


class WeatherSkyOptions(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        current = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(
            step_id="init", data_schema=_form(current[CONF_WEATHER], current[CONF_STRENGTH], current[CONF_THEME])
        )
