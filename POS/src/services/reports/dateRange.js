import dayjs from "dayjs";

export function resolveRange(preset, startDate, endDate) {
  const now = dayjs();
  switch (preset) {
    case "sot": {
      const s = now.startOf("day");
      const e = now.endOf("day");
      return { start: s, end: e, label: now.format("DD/MM/YYYY"), startISO: s.toISOString(), endISO: e.toISOString() };
    }
    case "jave": {
      const s = now.startOf("week");
      const e = now.endOf("week");
      return {
        start: s, end: e,
        label: `${s.format("DD MMM")} – ${e.format("DD MMM YYYY")}`,
        startISO: s.toISOString(), endISO: e.toISOString(),
      };
    }
    case "muaj": {
      const s = now.startOf("month");
      const e = now.endOf("month");
      return { start: s, end: e, label: now.format("MMMM YYYY"), startISO: s.toISOString(), endISO: e.toISOString() };
    }
    default: {
      const s = dayjs(startDate).startOf("day");
      const e = dayjs(endDate).endOf("day");
      return {
        start: s, end: e,
        label: `${s.format("DD/MM/YYYY")} – ${e.format("DD/MM/YYYY")}`,
        startISO: s.toISOString(), endISO: e.toISOString(),
      };
    }
  }
}
