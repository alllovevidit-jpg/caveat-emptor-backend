"""Official NSE Capital Market (Equity) trading calendar, holidays, and session helpers."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import date, datetime, time as dt_time, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Tuple

IST = timezone(timedelta(hours=5, minutes=30))

REGULAR_PRE_OPEN = dt_time(9, 0, 0)
REGULAR_OPEN = dt_time(9, 15, 0)
REGULAR_CLOSE = dt_time(15, 30, 59)

# Official NSE Capital Market (CM) weekday holidays for 2026 (Circular NSE/CMTR/71775 + Jan 15 election)
# plus fixed national holidays for subsequent years until refreshed from NSE holiday-master.
OFFICIAL_CM_HOLIDAYS: Dict[str, str] = {
    "2026-01-15": "Municipal Corporation Election - Maharashtra",
    "2026-01-26": "Republic Day",
    "2026-03-03": "Holi",
    "2026-03-26": "Shri Ram Navami",
    "2026-03-31": "Shri Mahavir Jayanti",
    "2026-04-03": "Good Friday",
    "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
    "2026-05-01": "Maharashtra Day",
    "2026-05-28": "Bakri Id",
    "2026-06-26": "Muharram",
    "2026-09-14": "Ganesh Chaturthi",
    "2026-10-02": "Mahatma Gandhi Jayanti",
    "2026-10-20": "Dussehra",
    "2026-11-10": "Diwali-Balipratipada",
    "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
    "2026-12-25": "Christmas",
}

FIXED_NATIONAL_HOLIDAYS: Dict[Tuple[int, int], str] = {
    (1, 26): "Republic Day",
    (5, 1): "Maharashtra Day",
    (8, 15): "Independence Day",
    (10, 2): "Mahatma Gandhi Jayanti",
    (12, 25): "Christmas",
}


@dataclass(frozen=True)
class SpecialSession:
    day: str  # YYYY-MM-DD (IST)
    start: dt_time
    end: dt_time
    label: str = "Special trading session"


@dataclass(frozen=True)
class MarketSession:
    is_open: bool
    phase: str  # OPEN | PRE_OPEN | CLOSED | WEEKEND | HOLIDAY | SPECIAL_SESSION
    is_trading_day: bool
    ist_now: str
    session_date: str
    holiday_name: Optional[str]
    special_session: Optional[str]
    next_open_epoch: Optional[float]
    seconds_until_open: Optional[int]
    seconds_until_close: Optional[int]
    calendar_source: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "isOpen": self.is_open,
            "phase": self.phase,
            "isTradingDay": self.is_trading_day,
            "istNow": self.ist_now,
            "sessionDate": self.session_date,
            "holidayName": self.holiday_name,
            "specialSession": self.special_session,
            "nextOpenEpoch": self.next_open_epoch,
            "secondsUntilOpen": self.seconds_until_open,
            "secondsUntilClose": self.seconds_until_close,
            "calendarSource": self.calendar_source,
        }


def parse_nse_holidays(payload: Any) -> Dict[str, str]:
    """Parse NSE /api/holiday-master?type=trading JSON -> {'YYYY-MM-DD': 'Description'}."""
    if not isinstance(payload, dict):
        return {}
    rows = payload.get("CM") or payload.get("cm") or []
    if not isinstance(rows, list):
        return {}
    out: Dict[str, str] = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_date = str(row.get("tradingDate") or "").strip()
        desc = str(row.get("description") or row.get("weekDay") or "NSE Holiday").strip()
        if not raw_date:
            continue
        parsed: Optional[datetime] = None
        for fmt in ("%d-%b-%Y", "%Y-%m-%d", "%d-%m-%Y"):
            try:
                parsed = datetime.strptime(raw_date, fmt)
                break
            except ValueError:
                continue
        if parsed is not None:
            out[parsed.strftime("%Y-%m-%d")] = desc
    return out


def parse_nse_market_status(payload: Any) -> Optional[Dict[str, Any]]:
    """Parse NSE /api/marketStatus JSON for the Capital Market segment."""
    if not isinstance(payload, dict):
        return None
    states = payload.get("marketState")
    if not isinstance(states, list):
        return None
    for item in states:
        if not isinstance(item, dict):
            continue
        market = str(item.get("market") or "").strip().lower()
        if market in ("capital market", "equity", "cm"):
            status_text = str(item.get("marketStatus") or "").strip()
            return {
                "market": item.get("market"),
                "status": status_text,
                "is_open": status_text.lower() == "open",
                "trade_date": str(item.get("tradeDate") or "").strip(),
                "message": str(item.get("marketStatusMessage") or "").strip(),
            }
    return None


def parse_special_sessions(raw: str) -> Dict[str, List[SpecialSession]]:
    """
    Parse NSE_SPECIAL_SESSIONS env var.
    Accepts JSON list [{"date":"2026-11-08","start":"18:15","end":"19:15","label":"Muhurat Trading"}]
    or semicolon/comma-separated "YYYY-MM-DD:HH:MM-HH:MM[:Label]".
    """
    text = (raw or "").strip()
    if not text:
        return {}
    sessions: Dict[str, List[SpecialSession]] = {}

    def add(day_str: str, start_str: str, end_str: str, label: str) -> None:
        try:
            date.fromisoformat(day_str)
            sh, sm = (int(x) for x in start_str.split(":", 1))
            eh, em = (int(x) for x in end_str.split(":", 1))
            item = SpecialSession(
                day=day_str,
                start=dt_time(sh, sm, 0),
                end=dt_time(eh, em, 59),
                label=label or "Special trading session",
            )
            sessions.setdefault(day_str, []).append(item)
        except Exception:  # noqa: BLE001
            return

    if text.startswith("["):
        try:
            items = json.loads(text)
            if isinstance(items, list):
                for item in items:
                    if isinstance(item, dict):
                        add(
                            str(item.get("date", "")).strip(),
                            str(item.get("start", "")).strip(),
                            str(item.get("end", "")).strip(),
                            str(item.get("label", "Special trading session")).strip(),
                        )
        except json.JSONDecodeError:
            return {}
        return sessions

    for chunk in text.replace(";", ",").split(","):
        part = chunk.strip()
        if not part:
            continue
        pieces = part.split(":")
        # Expected: YYYY-MM-DD:HH:MM-HH:MM or YYYY-MM-DD:HH:MM-HH:MM:Label
        # Because times contain ':', split carefully around '-'
        if "-" not in part or ":" not in part:
            continue
        day_str = part[:10]
        rest = part[11:]
        if "-" not in rest:
            continue
        start_str, after_dash = rest.split("-", 1)
        end_str = after_dash[:5]
        label = after_dash[6:].strip() if len(after_dash) > 5 and after_dash[5] == ":" else "Special trading session"
        add(day_str, start_str, end_str, label)
    return sessions


def _parse_extra_holidays(raw: str) -> Dict[str, str]:
    text = (raw or "").strip()
    if not text:
        return {}
    out: Dict[str, str] = {}
    if text.startswith("{"):
        try:
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                for k, v in parsed.items():
                    out[str(k).strip()] = str(v).strip() or "Configured NSE Holiday"
            return out
        except json.JSONDecodeError:
            return {}
    for item in text.split(","):
        token = item.strip()
        if not token:
            continue
        if ":" in token:
            d, desc = token.split(":", 1)
            out[d.strip()] = desc.strip() or "Configured NSE Holiday"
        else:
            out[token] = "Configured NSE Holiday"
    return out


class NseTradingCalendar:
    def __init__(self) -> None:
        self._holidays: Dict[str, str] = dict(OFFICIAL_CM_HOLIDAYS)
        self._holidays.update(_parse_extra_holidays(os.getenv("NSE_EXTRA_HOLIDAYS", "")))
        self._special_sessions: Dict[str, List[SpecialSession]] = parse_special_sessions(
            os.getenv("NSE_SPECIAL_SESSIONS", "")
        )
        self._live_override_open: Optional[Tuple[str, float, str]] = None  # (YYYY-MM-DD, expires_at, label)
        now_year = datetime.now(IST).year
        self.calendar_source: str = (
            "Official NSE 2026 schedule + fixed national holidays"
            if now_year <= 2026
            else f"Fixed national holidays (awaiting official NSE {now_year} circular)"
        )
        self.last_refreshed_at: float = 0.0

    def update_from_nse_holidays(self, holidays: Dict[str, str], fetched_at: Optional[float] = None) -> None:
        if not holidays:
            return
        self._holidays.update(holidays)
        self._holidays.update(_parse_extra_holidays(os.getenv("NSE_EXTRA_HOLIDAYS", "")))
        self.calendar_source = "NSE holiday-master + local schedule"
        if fetched_at is not None:
            self.last_refreshed_at = fetched_at

    def record_live_market_status(self, status_info: Optional[Dict[str, Any]], now_epoch: Optional[float] = None) -> None:
        if not status_info:
            return
        now_dt = datetime.fromtimestamp(now_epoch, IST) if now_epoch is not None else datetime.now(IST)
        day_str = now_dt.strftime("%Y-%m-%d")
        expires = (now_epoch if now_epoch is not None else now_dt.timestamp()) + 300.0
        if status_info.get("is_open"):
            label = status_info.get("message") or "NSE Capital Market Open"
            self._live_override_open = (day_str, expires, str(label))
        else:
            if self._live_override_open and self._live_override_open[0] == day_str:
                self._live_override_open = None

    def set_special_sessions(self, sessions: Iterable[SpecialSession]) -> None:
        grouped: Dict[str, List[SpecialSession]] = {}
        for s in sessions:
            grouped.setdefault(s.day, []).append(s)
        self._special_sessions = grouped

    def holiday_reason(self, d: date) -> Optional[str]:
        iso = d.strftime("%Y-%m-%d")
        if iso in self._holidays:
            return self._holidays[iso]
        if d.year > 2026:
            return FIXED_NATIONAL_HOLIDAYS.get((d.month, d.day))
        return None

    def _special_for_day(self, d: date) -> List[SpecialSession]:
        return self._special_sessions.get(d.strftime("%Y-%m-%d"), [])

    def is_trading_day(self, d: date) -> bool:
        if self._special_for_day(d):
            return True
        if d.weekday() >= 5:
            return False
        return self.holiday_reason(d) is None

    def _next_open_dt(self, now_dt: datetime) -> datetime:
        d = now_dt.date()
        for offset in range(0, 21):
            candidate = d + timedelta(days=offset)
            specials = sorted(self._special_for_day(candidate), key=lambda s: s.start)
            if specials:
                for sp in specials:
                    start_dt = datetime.combine(candidate, sp.start, tzinfo=IST)
                    if start_dt > now_dt:
                        return start_dt
                continue
            if candidate.weekday() >= 5 or self.holiday_reason(candidate) is not None:
                continue
            open_dt = datetime.combine(candidate, REGULAR_OPEN, tzinfo=IST)
            if open_dt > now_dt:
                return open_dt
        return datetime.combine(d + timedelta(days=1), REGULAR_OPEN, tzinfo=IST)

    def session(self, now: Optional[datetime] = None) -> MarketSession:
        now_dt = (now or datetime.now(IST)).astimezone(IST)
        now_epoch = now_dt.timestamp()
        d = now_dt.date()
        day_str = d.strftime("%Y-%m-%d")
        t = now_dt.timetz().replace(tzinfo=None)

        specials = sorted(self._special_for_day(d), key=lambda s: s.start)
        for sp in specials:
            if sp.start <= t <= sp.end:
                close_dt = datetime.combine(d, sp.end, tzinfo=IST)
                return MarketSession(
                    is_open=True,
                    phase="SPECIAL_SESSION",
                    is_trading_day=True,
                    ist_now=now_dt.isoformat(timespec="seconds"),
                    session_date=day_str,
                    holiday_name=None,
                    special_session=sp.label,
                    next_open_epoch=None,
                    seconds_until_open=0,
                    seconds_until_close=max(0, int(close_dt.timestamp() - now_epoch)),
                    calendar_source=self.calendar_source,
                )

        if self._live_override_open is not None:
            ovr_day, ovr_exp, ovr_label = self._live_override_open
            if ovr_day == day_str and now_epoch <= ovr_exp and (d.weekday() >= 5 or self.holiday_reason(d) is not None):
                return MarketSession(
                    is_open=True,
                    phase="SPECIAL_SESSION",
                    is_trading_day=True,
                    ist_now=now_dt.isoformat(timespec="seconds"),
                    session_date=day_str,
                    holiday_name=None,
                    special_session=ovr_label,
                    next_open_epoch=None,
                    seconds_until_open=0,
                    seconds_until_close=None,
                    calendar_source=self.calendar_source,
                )

        holiday = self.holiday_reason(d)
        if specials:
            next_dt = self._next_open_dt(now_dt)
            return MarketSession(
                is_open=False,
                phase="CLOSED",
                is_trading_day=True,
                ist_now=now_dt.isoformat(timespec="seconds"),
                session_date=day_str,
                holiday_name=None,
                special_session=specials[0].label,
                next_open_epoch=next_dt.timestamp(),
                seconds_until_open=max(0, int(next_dt.timestamp() - now_epoch)),
                seconds_until_close=None,
                calendar_source=self.calendar_source,
            )

        if d.weekday() >= 5:
            next_dt = self._next_open_dt(now_dt)
            return MarketSession(
                is_open=False,
                phase="WEEKEND",
                is_trading_day=False,
                ist_now=now_dt.isoformat(timespec="seconds"),
                session_date=day_str,
                holiday_name=None,
                special_session=None,
                next_open_epoch=next_dt.timestamp(),
                seconds_until_open=max(0, int(next_dt.timestamp() - now_epoch)),
                seconds_until_close=None,
                calendar_source=self.calendar_source,
            )

        if holiday is not None:
            next_dt = self._next_open_dt(now_dt)
            return MarketSession(
                is_open=False,
                phase="HOLIDAY",
                is_trading_day=False,
                ist_now=now_dt.isoformat(timespec="seconds"),
                session_date=day_str,
                holiday_name=holiday,
                special_session=None,
                next_open_epoch=next_dt.timestamp(),
                seconds_until_open=max(0, int(next_dt.timestamp() - now_epoch)),
                seconds_until_close=None,
                calendar_source=self.calendar_source,
            )

        if REGULAR_OPEN <= t <= REGULAR_CLOSE:
            close_dt = datetime.combine(d, REGULAR_CLOSE, tzinfo=IST)
            return MarketSession(
                is_open=True,
                phase="OPEN",
                is_trading_day=True,
                ist_now=now_dt.isoformat(timespec="seconds"),
                session_date=day_str,
                holiday_name=None,
                special_session=None,
                next_open_epoch=None,
                seconds_until_open=0,
                seconds_until_close=max(0, int(close_dt.timestamp() - now_epoch)),
                calendar_source=self.calendar_source,
            )

        if REGULAR_PRE_OPEN <= t < REGULAR_OPEN:
            open_dt = datetime.combine(d, REGULAR_OPEN, tzinfo=IST)
            return MarketSession(
                is_open=False,
                phase="PRE_OPEN",
                is_trading_day=True,
                ist_now=now_dt.isoformat(timespec="seconds"),
                session_date=day_str,
                holiday_name=None,
                special_session=None,
                next_open_epoch=open_dt.timestamp(),
                seconds_until_open=max(0, int(open_dt.timestamp() - now_epoch)),
                seconds_until_close=None,
                calendar_source=self.calendar_source,
            )

        next_dt = self._next_open_dt(now_dt)
        return MarketSession(
            is_open=False,
            phase="CLOSED",
            is_trading_day=True,
            ist_now=now_dt.isoformat(timespec="seconds"),
            session_date=day_str,
            holiday_name=None,
            special_session=None,
            next_open_epoch=next_dt.timestamp(),
            seconds_until_open=max(0, int(next_dt.timestamp() - now_epoch)),
            seconds_until_close=None,
            calendar_source=self.calendar_source,
        )


DEFAULT_CALENDAR = NseTradingCalendar()


def get_market_session(now: Optional[datetime] = None) -> MarketSession:
    return DEFAULT_CALENDAR.session(now)


def is_market_open(now: Optional[datetime] = None) -> bool:
    return DEFAULT_CALENDAR.session(now).is_open
