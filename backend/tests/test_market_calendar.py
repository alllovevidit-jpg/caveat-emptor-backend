import sys
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.market_calendar import (
    IST,
    NseTradingCalendar,
    parse_nse_holidays,
    parse_nse_market_status,
    parse_special_sessions,
)


class MarketCalendarTests(unittest.TestCase):
    def test_regular_weekday_open_preopen_and_closed(self):
        cal = NseTradingCalendar()
        # Monday Dec 14, 2026 (normal trading day)
        pre_open = datetime(2026, 12, 14, 9, 5, 0, tzinfo=IST)
        open_dt = datetime(2026, 12, 14, 10, 30, 0, tzinfo=IST)
        after_close = datetime(2026, 12, 14, 15, 35, 0, tzinfo=IST)

        self.assertFalse(cal.session(pre_open).is_open)
        self.assertEqual(cal.session(pre_open).phase, "PRE_OPEN")
        self.assertTrue(cal.session(open_dt).is_open)
        self.assertEqual(cal.session(open_dt).phase, "OPEN")
        self.assertFalse(cal.session(after_close).is_open)
        self.assertEqual(cal.session(after_close).phase, "CLOSED")

    def test_weekend_and_official_nse_holiday_are_closed(self):
        cal = NseTradingCalendar()
        sunday = datetime(2026, 12, 13, 11, 0, 0, tzinfo=IST)
        christmas = datetime(2026, 12, 25, 11, 0, 0, tzinfo=IST)
        republic_day = datetime(2026, 1, 26, 11, 0, 0, tzinfo=IST)

        s_sun = cal.session(sunday)
        self.assertFalse(s_sun.is_open)
        self.assertEqual(s_sun.phase, "WEEKEND")
        self.assertFalse(s_sun.is_trading_day)

        s_xmas = cal.session(christmas)
        self.assertFalse(s_xmas.is_open)
        self.assertEqual(s_xmas.phase, "HOLIDAY")
        self.assertEqual(s_xmas.holiday_name, "Christmas")

        s_rep = cal.session(republic_day)
        self.assertFalse(s_rep.is_open)
        self.assertEqual(s_rep.phase, "HOLIDAY")
        self.assertEqual(s_rep.holiday_name, "Republic Day")

    def test_special_trading_session_opens_on_weekend(self):
        cal = NseTradingCalendar()
        parsed = parse_special_sessions("2026-11-08:18:15-19:15:Muhurat Trading")
        cal.set_special_sessions(parsed["2026-11-08"])

        inside = datetime(2026, 11, 8, 18, 30, 0, tzinfo=IST)
        outside = datetime(2026, 11, 8, 17, 30, 0, tzinfo=IST)

        self.assertTrue(cal.session(inside).is_open)
        self.assertEqual(cal.session(inside).phase, "SPECIAL_SESSION")
        self.assertEqual(cal.session(inside).special_session, "Muhurat Trading")
        self.assertFalse(cal.session(outside).is_open)

    def test_nse_holiday_master_and_market_status_parsers(self):
        holidays = parse_nse_holidays(
            {
                "CM": [
                    {"tradingDate": "26-Jan-2027", "description": "Republic Day"},
                    {"tradingDate": "15-Aug-2027", "description": "Independence Day"},
                ]
            }
        )
        self.assertEqual(holidays["2027-01-26"], "Republic Day")

        status = parse_nse_market_status(
            {
                "marketState": [
                    {
                        "market": "Capital Market",
                        "marketStatus": "Open",
                        "tradeDate": "08-Nov-2026",
                        "marketStatusMessage": "Muhurat Session Open",
                    }
                ]
            }
        )
        self.assertIsNotNone(status)
        self.assertTrue(status["is_open"])

        cal = NseTradingCalendar()
        sunday = datetime(2026, 11, 8, 18, 20, 0, tzinfo=IST)
        cal.record_live_market_status(status, now_epoch=sunday.timestamp())
        self.assertTrue(cal.session(sunday).is_open)
        self.assertEqual(cal.session(sunday).phase, "SPECIAL_SESSION")


if __name__ == "__main__":
    unittest.main()
