import { supabase } from "../../lib/supabase";
import { getUsers, getStores } from "../api";
import {
  makeWorkbook, addCoverSheet, addSheet, addDataRows, addTotalsRow,
  setColumnWidths, setEurFormat, setAllFormat, setEurCell, setAllCell, addChartNote, saveWorkbook,
} from "./excelBuilder";

async function fetchOrdersInRange(startISO, endISO, storeId, agentId) {
  let q = supabase
    .from("orders")
    .select('*, order_item("OrderID","ProductName","Color","ProductSpec","Price","IMEI")')
    .eq('"Status"', "Paid")
    .gte('"OrderDate"', startISO)
    .lte('"OrderDate"', endISO)
    .range(0, 49999);
  if (storeId) q = q.eq('"StoreID"', storeId);
  if (agentId) q = q.eq('"AgentID"', agentId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function downloadSalesReport({ range, storeId, agentId, storeName, agentName }) {
  const [orders, users, stores] = await Promise.all([
    fetchOrdersInRange(range.startISO, range.endISO, storeId, agentId),
    getUsers(),
    getStores(),
  ]);

  const userMap = Object.fromEntries(users.map((u) => [u.ID, u.Name]));
  const storeMap = Object.fromEntries(stores.map((s) => [s.StoreID, s.StoreName]));

  const totalEUR = orders.filter((o) => o.Currency === "EUR").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
  const totalALL = orders.filter((o) => o.Currency === "ALL").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);

  const wb = await makeWorkbook();

  addCoverSheet(wb, {
    title: "Raport Shitjesh",
    range: range.label,
    filters: {
      Dyqani: storeName || "Të gjitha",
      Agjenti: agentName || "Të gjithë",
    },
  });

  // ── Summary ──
  const sumWs = addSheet(wb, "Përmbledhje", ["Tregues", "Vlera"]);
  setColumnWidths(sumWs, [35, 20]);
  addDataRows(sumWs, [
    ["Porosi gjithsej", orders.length],
    ["Total të ardhura (EUR)", totalEUR],
    ["Total të ardhura (ALL)", totalALL],
    ["Porosi me EUR", orders.filter((o) => o.Currency === "EUR").length],
    ["Porosi me ALL", orders.filter((o) => o.Currency === "ALL").length],
  ]);
  // row 1 = header; data rows start at 2
  setEurCell(sumWs, 3, 2); // EUR total
  setAllCell(sumWs, 4, 2); // ALL total

  // ── By Agent ──
  const byAgent = {};
  for (const o of orders) {
    const id = o.AgentID;
    if (!id) continue;
    if (!byAgent[id]) byAgent[id] = { name: userMap[id] ?? `Agjent ${id}`, eur: 0, all: 0, count: 0 };
    byAgent[id].count++;
    if (o.Currency === "EUR") byAgent[id].eur += parseFloat(o.AmountPaid) || 0;
    else byAgent[id].all += parseFloat(o.AmountPaid) || 0;
  }
  const agentRows = Object.values(byAgent).sort((a, b) => b.eur - a.eur);
  const agWs = addSheet(wb, "Sipas Agjentit", ["Agjenti", "Porosi", "Total EUR", "Total ALL"]);
  setColumnWidths(agWs, [25, 12, 16, 16]);
  setEurFormat(agWs, 3); setAllFormat(agWs, 4);
  addDataRows(agWs, agentRows.map((a) => [a.name, a.count, a.eur, a.all]));
  addTotalsRow(agWs, ["TOTAL", orders.length, totalEUR, totalALL]);
  addChartNote(agWs);

  // ── By Day ──
  const byDay = {};
  for (const o of orders) {
    const day = o.OrderDate?.slice(0, 10);
    if (!day) continue;
    if (!byDay[day]) byDay[day] = { day, eur: 0, all: 0, count: 0 };
    byDay[day].count++;
    if (o.Currency === "EUR") byDay[day].eur += parseFloat(o.AmountPaid) || 0;
    else byDay[day].all += parseFloat(o.AmountPaid) || 0;
  }
  const dayRows = Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day));
  const dayWs = addSheet(wb, "Sipas Ditës", ["Data", "Porosi", "Total EUR", "Total ALL"]);
  setColumnWidths(dayWs, [14, 10, 16, 16]);
  setEurFormat(dayWs, 3); setAllFormat(dayWs, 4);
  addDataRows(dayWs, dayRows.map((d) => [d.day, d.count, d.eur, d.all]));
  addTotalsRow(dayWs, ["TOTAL", orders.length, totalEUR, totalALL]);
  addChartNote(dayWs);

  // ── By Store ──
  const byStore = {};
  for (const o of orders) {
    const sid = o.StoreID;
    if (!byStore[sid]) byStore[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, eur: 0, all: 0, count: 0 };
    byStore[sid].count++;
    if (o.Currency === "EUR") byStore[sid].eur += parseFloat(o.AmountPaid) || 0;
    else byStore[sid].all += parseFloat(o.AmountPaid) || 0;
  }
  const storeRows = Object.values(byStore).sort((a, b) => b.eur - a.eur);
  const stWs = addSheet(wb, "Sipas Dyqanit", ["Dyqani", "Porosi", "Total EUR", "Total ALL"]);
  setColumnWidths(stWs, [25, 12, 16, 16]);
  setEurFormat(stWs, 3); setAllFormat(stWs, 4);
  addDataRows(stWs, storeRows.map((s) => [s.name, s.count, s.eur, s.all]));
  addTotalsRow(stWs, ["TOTAL", orders.length, totalEUR, totalALL]);
  addChartNote(stWs);

  // ── By Product ──
  const byProduct = {};
  for (const o of orders) {
    for (const item of o.order_item ?? []) {
      const key = item.ProductName ?? "E panjohur";
      if (!byProduct[key]) byProduct[key] = { name: key, count: 0, eur: 0, all: 0 };
      byProduct[key].count++;
      if (o.Currency === "EUR") byProduct[key].eur += parseFloat(item.Price) || 0;
      else byProduct[key].all += parseFloat(item.Price) || 0;
    }
  }
  const prodRows = Object.values(byProduct).sort((a, b) => b.count - a.count).slice(0, 100);
  const prWs = addSheet(wb, "Sipas Produktit", ["Produkti", "Sasi e shitur", "Total EUR", "Total ALL"]);
  setColumnWidths(prWs, [35, 15, 16, 16]);
  setEurFormat(prWs, 3); setAllFormat(prWs, 4);
  addDataRows(prWs, prodRows.map((p) => [p.name, p.count, p.eur, p.all]));
  addTotalsRow(prWs, ["TOTAL", prodRows.reduce((s, p) => s + p.count, 0), prodRows.reduce((s, p) => s + p.eur, 0), prodRows.reduce((s, p) => s + p.all, 0)]);
  addChartNote(prWs);

  // ── Raw orders ──
  const rawWs = addSheet(wb, "Porositë", ["ID", "Klienti", "Agjenti", "Dyqani", "Data", "EUR", "ALL", "Status"]);
  setColumnWidths(rawWs, [8, 22, 20, 18, 14, 14, 14, 10]);
  setEurFormat(rawWs, 6); setAllFormat(rawWs, 7);
  addDataRows(rawWs, orders.map((o) => [
    o.ID,
    o.ClientName ?? "",
    userMap[o.AgentID] ?? "",
    storeMap[o.StoreID] ?? "",
    o.OrderDate?.slice(0, 10) ?? "",
    o.Currency === "EUR" ? parseFloat(o.AmountPaid) || 0 : 0,
    o.Currency === "ALL" ? parseFloat(o.AmountPaid) || 0 : 0,
    o.Status ?? "",
  ]));
  addTotalsRow(rawWs, ["", "", "", "", "TOTAL", totalEUR, totalALL, ""]);

  const label = range.label.replace(/[\s/–]+/g, "_").slice(0, 30);
  await saveWorkbook(wb, `raport_shitjesh_${label}.xlsx`);
}
