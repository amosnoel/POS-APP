import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = "Europe/Rome";

// Query bounds [start, end) for one shop day ("YYYY-MM-DD"), optionally cut to
// a from/to time ("HH:mm", both minutes included). A "to" earlier than "from"
// runs past midnight into the next day. The bounds carry the shop's UTC offset:
// Postgres honours it on TIMESTAMPTZ columns and ignores it on plain TIMESTAMP
// ones, so in both cases they match the times shown on screen.
export function dayTimeBounds(day, fromTime, toTime) {
  if (!day) return { start: null, end: null };
  const at = (d, time) => dayjs.tz(`${d} ${time}`, TZ);
  const nextDay = dayjs.utc(day).add(1, "day").format("YYYY-MM-DD");
  const start = at(day, fromTime || "00:00");
  const end = toTime
    ? at(fromTime && toTime < fromTime ? nextDay : day, toTime).add(1, "minute")
    : at(nextDay, "00:00");
  return { start: start.format(), end: end.format() };
}

export function fmtDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-GB", { timeZone: TZ });
}

export function fmtDateTime(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleString("en-GB", { timeZone: TZ });
}

export function fmtTime(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}
