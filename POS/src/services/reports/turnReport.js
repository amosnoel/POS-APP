import { supabase } from "../../lib/supabase";
import {
  makeWorkbook, addCoverSheet, addSheet, addDataRows, addTotalsRow,
  setColumnWidths, setEurFormat, setAllFormat, setEurCell, setAllCell, addChartNote, saveWorkbook,
} from "./excelBuilder";

export async function downloadTurnReport({ range, storeId, storeName }) {
  let q = supabase
    .from("sales_turns")
    .select('*, stores("StoreName"), users("Name")')
    .gte('"OpenedAt"', range.startISO)
    .lte('"OpenedAt"', range.endISO)
    .order('"OpenedAt"', { ascending: false })
    .range(0, 49999);
  if (storeId) q = q.eq('"StoreID"', storeId);
  const { data: turns, error: te } = await q;
  if (te) throw new Error(te.message);

  const turnIds = (turns ?? []).map((t) => t.TurnID);
  let turnOrders = [], turnSupplies = [];
  if (turnIds.length) {
    const [{ data: ords }, { data: sups }] = await Promise.all([
      supabase.from("orders").select('"TurnID","AmountPaid","Currency","Status"').in('"TurnID"', turnIds).eq('"Status"', "Paid").range(0, 49999),
      supabase.from("supply").select('"TurnID","SupplyValue","SupplyCurrency"').in('"TurnID"', turnIds).range(0, 49999),
    ]);
    turnOrders   = ords ?? [];
    turnSupplies = sups ?? [];
  }

  const salesMap = {}, supMap = {};
  for (const o of turnOrders) {
    if (!salesMap[o.TurnID]) salesMap[o.TurnID] = { eur: 0, all: 0, count: 0 };
    salesMap[o.TurnID].count++;
    if (o.Currency === "EUR") salesMap[o.TurnID].eur += parseFloat(o.AmountPaid) || 0;
    else salesMap[o.TurnID].all += parseFloat(o.AmountPaid) || 0;
  }
  for (const s of turnSupplies) {
    if (!supMap[s.TurnID]) supMap[s.TurnID] = { eur: 0, all: 0 };
    if (s.SupplyCurrency === "EUR") supMap[s.TurnID].eur += parseFloat(s.SupplyValue) || 0;
    else supMap[s.TurnID].all += parseFloat(s.SupplyValue) || 0;
  }

  const totalSalesEUR = Object.values(salesMap).reduce((s, m) => s + m.eur, 0);
  const totalSalesALL = Object.values(salesMap).reduce((s, m) => s + m.all, 0);
  const totalSupEUR   = Object.values(supMap).reduce((s, m) => s + m.eur, 0);
  const totalSupALL   = Object.values(supMap).reduce((s, m) => s + m.all, 0);

  const wb = await makeWorkbook();
  addCoverSheet(wb, {
    title: "Raport Turni",
    range: range.label,
    filters: { Dyqani: storeName || "Të gjitha" },
  });

  // ── Summary ──
  const sumWs = addSheet(wb, "Përmbledhje", ["Tregues", "Vlera"]);
  setColumnWidths(sumWs, [32, 20]);
  const cnt = (turns ?? []).length;
  addDataRows(sumWs, [
    ["Turne gjithsej", cnt],
    ["Total shitje EUR", totalSalesEUR],
    ["Total shitje ALL", totalSalesALL],
    ["Total furnizim EUR", totalSupEUR],
    ["Total furnizim ALL", totalSupALL],
    ["Mesatare shitje EUR/turn", cnt ? parseFloat((totalSalesEUR / cnt).toFixed(2)) : 0],
  ]);
  // row 1 = header; data rows start at 2
  setEurCell(sumWs, 3, 2); // shitje EUR
  setAllCell(sumWs, 4, 2); // shitje ALL
  setEurCell(sumWs, 5, 2); // furnizim EUR
  setAllCell(sumWs, 6, 2); // furnizim ALL
  setEurCell(sumWs, 7, 2); // mesatare EUR

  // ── Raw turns ──
  const turnWs = addSheet(wb, "Turnet", ["TurnID", "Përdoruesi", "Dyqani", "Hapur", "Mbyllur", "Orë", "Shitje EUR", "Shitje ALL", "Furnizim EUR", "Furnizim ALL"]);
  setColumnWidths(turnWs, [9, 20, 18, 17, 17, 7, 14, 14, 14, 14]);
  setEurFormat(turnWs, 7); setAllFormat(turnWs, 8); setEurFormat(turnWs, 9); setAllFormat(turnWs, 10);
  addDataRows(turnWs, (turns ?? []).map((t) => {
    const opened = t.OpenedAt ? new Date(t.OpenedAt) : null;
    const closed = t.ClosedAt ? new Date(t.ClosedAt) : null;
    const hours  = opened && closed ? parseFloat(((closed - opened) / 3600000).toFixed(1)) : "–";
    return [
      t.TurnID,
      t.users?.Name ?? `User ${t.UserID}`,
      t.stores?.StoreName ?? `Dyqan ${t.StoreID}`,
      t.OpenedAt?.slice(0, 16).replace("T", " ") ?? "",
      t.ClosedAt?.slice(0, 16).replace("T", " ") ?? "I hapur",
      hours,
      salesMap[t.TurnID]?.eur ?? 0,
      salesMap[t.TurnID]?.all ?? 0,
      supMap[t.TurnID]?.eur ?? 0,
      supMap[t.TurnID]?.all ?? 0,
    ];
  }));
  addTotalsRow(turnWs, ["", "", "", "", "TOTAL", "", totalSalesEUR, totalSalesALL, totalSupEUR, totalSupALL]);

  // ── By User ──
  const byUser = {};
  for (const t of turns ?? []) {
    const uid  = t.UserID;
    const name = t.users?.Name ?? `User ${uid}`;
    if (!byUser[uid]) byUser[uid] = { name, turns: 0, eur: 0, all: 0 };
    byUser[uid].turns++;
    byUser[uid].eur += salesMap[t.TurnID]?.eur ?? 0;
    byUser[uid].all += salesMap[t.TurnID]?.all ?? 0;
  }
  const userWs = addSheet(wb, "Sipas Përdoruesit", ["Përdoruesi", "Turne", "Shitje EUR", "Shitje ALL"]);
  setColumnWidths(userWs, [22, 10, 14, 14]);
  setEurFormat(userWs, 3); setAllFormat(userWs, 4);
  addDataRows(userWs, Object.values(byUser).sort((a, b) => b.eur - a.eur).map((u) => [u.name, u.turns, u.eur, u.all]));
  addTotalsRow(userWs, ["TOTAL", cnt, totalSalesEUR, totalSalesALL]);
  addChartNote(userWs);

  // ── By Store ──
  const byStore = {};
  for (const t of turns ?? []) {
    const sid  = t.StoreID;
    const name = t.stores?.StoreName ?? `Dyqan ${sid}`;
    if (!byStore[sid]) byStore[sid] = { name, turns: 0, eur: 0, all: 0 };
    byStore[sid].turns++;
    byStore[sid].eur += salesMap[t.TurnID]?.eur ?? 0;
    byStore[sid].all += salesMap[t.TurnID]?.all ?? 0;
  }
  const storeWs = addSheet(wb, "Sipas Dyqanit", ["Dyqani", "Turne", "Shitje EUR", "Shitje ALL"]);
  setColumnWidths(storeWs, [22, 10, 14, 14]);
  setEurFormat(storeWs, 3); setAllFormat(storeWs, 4);
  addDataRows(storeWs, Object.values(byStore).sort((a, b) => b.eur - a.eur).map((s) => [s.name, s.turns, s.eur, s.all]));
  addTotalsRow(storeWs, ["TOTAL", cnt, totalSalesEUR, totalSalesALL]);
  addChartNote(storeWs);

  // ── By Day ──
  const byDay = {};
  for (const t of turns ?? []) {
    const day = t.OpenedAt?.slice(0, 10);
    if (!day) continue;
    if (!byDay[day]) byDay[day] = { day, turns: 0, eur: 0, all: 0 };
    byDay[day].turns++;
    byDay[day].eur += salesMap[t.TurnID]?.eur ?? 0;
    byDay[day].all += salesMap[t.TurnID]?.all ?? 0;
  }
  const dayWs = addSheet(wb, "Ditore", ["Data", "Turne", "Shitje EUR", "Shitje ALL"]);
  setColumnWidths(dayWs, [14, 10, 14, 14]);
  setEurFormat(dayWs, 3); setAllFormat(dayWs, 4);
  addDataRows(dayWs, Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day)).map((d) => [d.day, d.turns, d.eur, d.all]));
  addTotalsRow(dayWs, ["TOTAL", cnt, totalSalesEUR, totalSalesALL]);
  addChartNote(dayWs);

  const label = range.label.replace(/[\s/–]+/g, "_").slice(0, 30);
  await saveWorkbook(wb, `raport_turni_${label}.xlsx`);
}
