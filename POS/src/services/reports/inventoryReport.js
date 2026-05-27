import { supabase } from "../../lib/supabase";
import { getStores } from "../api";
import {
  makeWorkbook, addCoverSheet, addSheet, addDataRows, addTotalsRow,
  setColumnWidths, setEurFormat, setAllFormat, setEurCell, setAllCell, addChartNote, saveWorkbook,
} from "./excelBuilder";

export async function downloadInventoryReport({ range, storeId, storeName }) {
  // Current stock snapshot
  let stockQ = supabase
    .from("products")
    .select('*, stores("StoreName"), supply("SupplierName")')
    .range(0, 49999);
  if (storeId) stockQ = stockQ.eq('"StoreID"', storeId);
  const { data: products, error: pe } = await stockQ;
  if (pe) throw new Error(pe.message);

  // Supply movements in date range
  let supQ = supabase
    .from("supply")
    .select('"ID","SupplierName","Date","StoreID"')
    .gte('"Date"', range.startISO)
    .lte('"Date"', range.endISO)
    .range(0, 49999);
  if (storeId) supQ = supQ.eq('"StoreID"', storeId);
  const { data: suppliesInRange } = await supQ;

  let supplyProducts = [];
  if (suppliesInRange?.length) {
    const sids = suppliesInRange.map((s) => s.ID);
    const { data: sps } = await supabase
      .from("supply_products")
      .select("*")
      .in('"SupplierID"', sids)
      .range(0, 49999);
    const supplyMap = Object.fromEntries(suppliesInRange.map((s) => [s.ID, s]));
    supplyProducts = (sps ?? []).map((sp) => ({ ...sp, supply: supplyMap[sp.SupplierID] }));
  }

  // Orders (OUT) in date range
  let ordQ = supabase
    .from("orders")
    .select('"ID","OrderDate","StoreID","ClientName","Status"')
    .eq('"Status"', "Paid")
    .gte('"OrderDate"', range.startISO)
    .lte('"OrderDate"', range.endISO)
    .range(0, 49999);
  if (storeId) ordQ = ordQ.eq('"StoreID"', storeId);
  const { data: ordersInRange } = await ordQ;

  let orderItems = [];
  if (ordersInRange?.length) {
    const oids = ordersInRange.map((o) => o.ID);
    const { data: items } = await supabase
      .from("order_item")
      .select("*")
      .in('"OrderID"', oids)
      .range(0, 49999);
    const orderMap = Object.fromEntries(ordersInRange.map((o) => [o.ID, o]));
    orderItems = (items ?? []).map((item) => ({ ...item, order: orderMap[item.OrderID] }));
  }

  const stores = await getStores();
  const storeMap = Object.fromEntries(stores.map((s) => [s.StoreID, s.StoreName]));

  const wb = await makeWorkbook();
  addCoverSheet(wb, {
    title: "Raport Stoku",
    range: range.label,
    filters: { Dyqani: storeName || "Të gjitha" },
  });

  const totalUnits = (products ?? []).length;
  const totalValueEUR = (products ?? []).filter((p) => p.Currency === "EUR").reduce((s, p) => s + (parseFloat(p.Price) || 0), 0);
  const totalValueALL = (products ?? []).filter((p) => p.Currency === "ALL").reduce((s, p) => s + (parseFloat(p.Price) || 0), 0);

  // ── Summary ──
  const sumWs = addSheet(wb, "Përmbledhje", ["Tregues", "Vlera"]);
  setColumnWidths(sumWs, [32, 20]);
  addDataRows(sumWs, [
    ["Njësi gjithsej (stok aktual)", totalUnits],
    ["Vlerë stoku (EUR)", totalValueEUR],
    ["Vlerë stoku (ALL)", totalValueALL],
    ["Modele unike", new Set((products ?? []).map((p) => p.Name)).size],
    ["Hyrje (IN) periudhë", supplyProducts.length],
    ["Daljet (OUT) periudhë", orderItems.length],
  ]);
  // row 1 = header; data rows start at 2
  setEurCell(sumWs, 3, 2); // EUR value
  setAllCell(sumWs, 4, 2); // ALL value

  // ── Current Stock ──
  const stockWs = addSheet(wb, "Stoku Aktual", ["ID", "Produkti", "Ngjyra", "Storage", "Çmim", "Monedhë", "Çmim shitje", "Dyqani", "Furnizuesi"]);
  setColumnWidths(stockWs, [8, 28, 12, 12, 12, 10, 14, 18, 20]);
  addDataRows(stockWs, (products ?? []).map((p) => [
    p.ID,
    p.Name ?? "",
    p.Color ?? "",
    p.Storage ?? "",
    parseFloat(p.Price) || 0,
    p.Currency ?? "",
    parseFloat(p.SalePrice) || 0,
    p.stores?.StoreName ?? storeMap[p.StoreID] ?? "",
    p.supply?.SupplierName ?? "",
  ]));
  // Apply per-row currency format since products can be EUR or ALL
  (products ?? []).forEach((p, i) => {
    const row = i + 2; // header is row 1
    const fmt = p.Currency === "ALL" ? '#,##0 "L"' : '#,##0.00 "€"';
    stockWs.getCell(row, 5).numFmt = fmt;
    stockWs.getCell(row, 7).numFmt = fmt;
  });
  addTotalsRow(stockWs, ["", `${totalUnits} njësi`, "", "", totalValueEUR, "", "", "", ""]);

  // ── By Store ──
  const byStore = {};
  for (const p of products ?? []) {
    const sid = p.StoreID;
    if (!byStore[sid]) byStore[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, units: 0, eur: 0, all: 0 };
    byStore[sid].units++;
    if (p.Currency === "EUR") byStore[sid].eur += parseFloat(p.Price) || 0;
    else byStore[sid].all += parseFloat(p.Price) || 0;
  }
  const stWs = addSheet(wb, "Sipas Dyqanit", ["Dyqani", "Njësi", "Vlerë EUR", "Vlerë ALL"]);
  setColumnWidths(stWs, [25, 10, 16, 16]);
  setEurFormat(stWs, 3); setAllFormat(stWs, 4);
  addDataRows(stWs, Object.values(byStore).sort((a, b) => b.units - a.units).map((s) => [s.name, s.units, s.eur, s.all]));
  addTotalsRow(stWs, ["TOTAL", totalUnits, totalValueEUR, totalValueALL]);
  addChartNote(stWs);

  // ── By Model ──
  const byModel = {};
  for (const p of products ?? []) {
    const key = p.Name ?? "E panjohur";
    if (!byModel[key]) byModel[key] = { name: key, units: 0, eur: 0, all: 0 };
    byModel[key].units++;
    if (p.Currency === "EUR") byModel[key].eur += parseFloat(p.Price) || 0;
    else byModel[key].all += parseFloat(p.Price) || 0;
  }
  const mdWs = addSheet(wb, "Sipas Modelit", ["Modeli", "Njësi", "Vlerë EUR", "Vlerë ALL"]);
  setColumnWidths(mdWs, [30, 10, 16, 16]);
  setEurFormat(mdWs, 3); setAllFormat(mdWs, 4);
  addDataRows(mdWs, Object.values(byModel).sort((a, b) => b.units - a.units).slice(0, 100).map((m) => [m.name, m.units, m.eur, m.all]));
  addChartNote(mdWs);

  // ── Movements ──
  const mvWs = addSheet(wb, "Lëvizjet", ["Tipi", "Data", "Produkti", "Ngjyra", "Storage", "Dyqani", "Detaje"]);
  setColumnWidths(mvWs, [6, 12, 28, 12, 12, 18, 22]);
  const inRows = supplyProducts.map((sp) => ["IN", sp.supply?.Date?.slice(0, 10) ?? "", sp.Name ?? "", sp.Color ?? "", sp.Storage ?? "", storeMap[sp.supply?.StoreID] ?? "", sp.supply?.SupplierName ?? ""]);
  const outRows = orderItems.map((oi) => ["OUT", oi.order?.OrderDate?.slice(0, 10) ?? "", oi.ProductName ?? "", oi.Color ?? "", oi.ProductSpec ?? "", storeMap[oi.order?.StoreID] ?? "", oi.order?.ClientName ?? ""]);
  const allMoves = [...inRows, ...outRows].sort((a, b) => (a[1] ?? "").localeCompare(b[1] ?? ""));
  addDataRows(mvWs, allMoves);
  addTotalsRow(mvWs, [`IN: ${inRows.length} / OUT: ${outRows.length}`, "", "", "", "", "", ""]);

  const label = range.label.replace(/[\s/–]+/g, "_").slice(0, 30);
  await saveWorkbook(wb, `raport_stoku_${label}.xlsx`);
}
