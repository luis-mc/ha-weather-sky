"""A repair notice while the chosen weather entity gives no weather."""

from __future__ import annotations

from datetime import datetime, timedelta

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.start import async_at_started

from .const import DOMAIN

ISSUE = "no_weather"
# Forecast services drop out for a few minutes now and then: not worth a notice.
GRACE = timedelta(minutes=15)


@callback
def async_watch(hass: HomeAssistant, entity_id: str) -> CALLBACK_TYPE:
    """Raise the notice after GRACE without weather, clear it when weather returns."""
    waiting: CALLBACK_TYPE | None = None

    @callback
    def missing() -> bool:
        state = hass.states.get(entity_id)
        return state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN)

    @callback
    def stop_waiting() -> None:
        nonlocal waiting
        if waiting:
            waiting()
            waiting = None

    @callback
    def raise_issue(_now: datetime) -> None:
        nonlocal waiting
        waiting = None
        ir.async_create_issue(
            hass,
            DOMAIN,
            ISSUE,
            is_fixable=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key=ISSUE,
            translation_placeholders={"entity": entity_id},
        )

    @callback
    def check(_: Event | HomeAssistant | None = None) -> None:
        nonlocal waiting
        if not missing():
            stop_waiting()
            ir.async_delete_issue(hass, DOMAIN, ISSUE)
        elif waiting is None:
            waiting = async_call_later(hass, GRACE, raise_issue)

    unsubscribe = async_track_state_change_event(hass, [entity_id], check)
    # Entities load in any order: look only once Home Assistant is up.
    cancel_start = async_at_started(hass, check)

    @callback
    def stop() -> None:
        unsubscribe()
        cancel_start()
        stop_waiting()
        ir.async_delete_issue(hass, DOMAIN, ISSUE)

    return stop
