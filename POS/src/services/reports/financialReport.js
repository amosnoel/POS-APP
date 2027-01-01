import { supabase } from "../../lib/supabase";
import { getAdvanceCashRows, getStores, getUsers } from "../api";
import {
  makeWorkbook, addCoverSheet, addSheet, addDataRows, addTotalsRow,
  setColumnWidths, setEurFormat, setAllFormat, addChartNote, saveWorkbook,
} from "./excelBuilder";

const num = (v) => parseFloat(v) || 0;

// Supabase returns at most 1000 rows per request, so read page by page.
async function fetchAll(buildQuery, PAGE = 1000) {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) return all;
  }
}

// ALL per 1 EUR. Stops the report when unavailable: a guessed rate would give a wrong profit.
async function fetchRate() {
  const res = await fetch("https://open.er-api.com/v6/latest/EUR");
  const rate = (await res.json())?.rates?.ALL;
  if (!(rate > 0)) throw new Error("Kursi i këmbimit EUR/ALL nuk u gjet. Provo përsëri.");
  return rate;
}

const emptyTotals = () => ({
  rev: { EUR: 0, ALL: 0 }, svc: { EUR: 0, ALL: 0 }, svcCost: { EUR: 0, ALL: 0 },
  cogs: { EUR: 0, ALL: 0 }, exp: { EUR: 0, ALL: 0 }, bon: { EUR: 0, ALL: 0 }, noCost: 0,
});

const totalRev  = (t, c) => t.rev[c] + t.svc[c];
const totalCost = (t, c) => t.cogs[c] + t.svcCost[c] + t.exp[c] + t.bon[c];
// Goods are often bought in EUR and sold in ALL, so profit only makes sense in one currency.
const netInAll  = (t, rate) =>
  totalRev(t, "ALL") - totalCost(t, "ALL") + (totalRev(t, "EUR") - totalCost(t, "EUR")) * rate;

export async function downloadFinancialReport({ range, storeId, storeName }) {
  const query = (table, columns, dateCol, idCol = "ID") => () => {
    let q = supabase.from(table).select(columns)
      .gte(`"${dateCol}"`, range.startISO).lte(`"${dateCol}"`, range.endISO)
      .order(`"${idCol}"`);
    if (storeId) q = q.eq('"StoreID"', storeId);
    return q;
  };

  const [orders, supplyRows, allExpenses, returns_, bonuses, services, stores, users, advances, rate] = await Promise.all([
    fetchAll(() => query("orders", '"ID","AmountPaid","Currency","OrderDate","StoreID",order_item("CostPrice","CostCurrency")', "OrderDate")().eq('"Status"', "Paid")),
    fetchAll(query("supply", '"AmountPaid","SupplyCurrency","Date","StoreID"', "Date")),
    fetchAll(query("expenses", '"Amount","Currency","Date","Category","Description","StoreID"', "Date")),
    fetchAll(query("returns", '"RefundAmount","Currency","Reason","ClientName","OrderID","StoreID"', "CreatedAt")),
    fetchAll(() => query("bonuses", "*", "PaidAt")().eq('"Status"', "Paid")),
    fetchAll(() => query("client_service", '"Price","Cost","Currency","CostCurrency","PaidAt","StoreID"', "PaidAt")().eq('"Status"', "paid")),
    getStores(),
    getUsers(),
    getAdvanceCashRows({ storeIds: storeId ? [storeId] : null, from: range.startISO, to: range.endISO }),
    fetchRate(),
  ]);

  const supplies = [...supplyRows, ...advances];
  // Paying a bonus also writes a "Bonus" expense. Bonuses are counted from their own table.
  const expenses = allExpenses.filter((e) => e.Category !== "Bonus");

  const storeMap = Object.fromEntries(stores.map((s) => [s.StoreID, s.StoreName]));
  const userMap  = Object.fromEntries(users.map((u) => [u.ID, u.Name]));
  const cur = (c) => (c === "EUR" ? "EUR" : "ALL");

  // One pass fills the grand total, the month and the store, so all sheets agree.
  const total = emptyTotals(), byMonth = {}, byStore = {};
  const add = (date, sid, fn) => {
    const m = date?.slice(0, 7) ?? "?";
    for (const t of [total, (byMonth[m] ??= emptyTotals()), (byStore[sid] ??= emptyTotals())]) fn(t);
  };
  for (const o of orders) add(o.OrderDate, o.StoreID, (t) => {
    t.rev[cur(o.Currency)] += num(o.AmountPaid);
    for (const i of o.order_item ?? []) {
      if (i.CostPrice == null) t.noCost += 1;
      t.cogs[cur(i.CostCurrency || "EUR")] += num(i.CostPrice);
    }
  });
  for (const s of services) add(s.PaidAt, s.StoreID, (t) => {
    t.svc[cur(s.Currency)] += num(s.Price);
    t.svcCost[cur(s.CostCurrency)] += num(s.Cost);
  });
  for (const e of expenses) add(e.Date, e.StoreID, (t) => { t.exp[cur(e.Currency)] += num(e.Amount); });
  for (const b of bonuses) add(b.PaidAt, b.StoreID, (t) => { t.bon[cur(b.BonusCurrency)] += num(b.BonusAmount); });

  const sumCur = (rows, field, c, curField = "Currency") =>
    rows.filter((r) => r[curField] === c).reduce((s, r) => s + num(r[field]), 0);
  const retEUR = sumCur(returns_, "RefundAmount", "EUR"), retALL = sumCur(returns_, "RefundAmount", "ALL");
  const net = netInAll(total, rate);

  const wb = await makeWorkbook();

  addCoverSheet(wb, {
    title: "Raport Financiar",
    range: range.label,
    filters: { Dyqani: storeName || "Të gjitha", "Kursi EUR/ALL": rate.toFixed(2) },
    disclaimer:
      "Fitimi neto = Të ardhura − Kosto e mallit të shitur − Kosto shërbimesh − Shpenzime − Bonuse, " +
      "me të dyja monedhat të konvertuara me kursin e mësipërm (kursi i sotëm). " +
      "Blerjet e stokut dhe kthimet nuk zbriten: malli i pashitur është ende stok dhe porositë e kthyera nuk janë te të ardhurat." +
      (total.noCost ? ` Kujdes: ${total.noCost} produkte të shitura nuk kanë kosto.` : ""),
  });

  // ── Summary ──
  const sumWs = addSheet(wb, "Përmbledhje", ["Zëri", "EUR", "ALL"]);
  setColumnWidths(sumWs, [44, 16, 18]);
  setEurFormat(sumWs, 2); setAllFormat(sumWs, 3);
  const pair = (label, v) => [label, v.EUR, v.ALL];
  addDataRows(sumWs, [
    pair("Të ardhura (shitje)", total.rev),
    pair("Të ardhura (shërbime)", total.svc),
    pair("Kosto e mallit të shitur", total.cogs),
    pair("Kosto shërbimesh", total.svcCost),
    pair("Shpenzime", total.exp),
    pair("Bonuse të paguara", total.bon),
  ]);
  addTotalsRow(sumWs, ["Fitimi neto (i njëjti fitim, në secilën monedhë)", net / rate, net]);
  sumWs.addRow([]);
  addDataRows(sumWs, [
    ["Informative, nuk zbriten nga fitimi:", null, null],
    ["Pagesa për furnizime + paradhënie",
      sumCur(supplies, "AmountPaid", "EUR", "SupplyCurrency"), sumCur(supplies, "AmountPaid", "ALL", "SupplyCurrency")],
    ["Kthime (refund)", retEUR, retALL],
  ]);

  // ── P&L by month / by store ──
  const plHeaders = ["Të ardhura EUR", "Të ardhura ALL", "Kosto EUR", "Kosto ALL", "Fitim neto total (EUR)", "Fitim neto total (ALL)"];
  const plRow = (name, t) => [
    name, totalRev(t, "EUR"), totalRev(t, "ALL"), totalCost(t, "EUR"), totalCost(t, "ALL"),
    netInAll(t, rate) / rate, netInAll(t, rate),
  ];
  const addPl = (sheet, first, width, rows) => {
    const ws = addSheet(wb, sheet, [first, ...plHeaders]);
    setColumnWidths(ws, [width, 18, 18, 18, 18, 22, 22]);
    for (const c of [2, 4, 6]) { setEurFormat(ws, c); setAllFormat(ws, c + 1); }
    addDataRows(ws, rows);
    addChartNote(ws);
  };
  addPl("P&L Mujore", "Muaji", 12,
    Object.keys(byMonth).sort().map((m) => plRow(m, byMonth[m])));
  addPl("Sipas Dyqanit", "Dyqani", 26,
    Object.keys(byStore).map((sid) => plRow(storeMap[sid] ?? `Dyqan ${sid}`, byStore[sid])));

  // ── Expenses ──
  const expWs = addSheet(wb, "Shpenzime", ["Data", "Kategoria", "Përshkrimi", "EUR", "ALL", "Dyqani"]);
  setColumnWidths(expWs, [12, 18, 30, 14, 14, 20]);
  setEurFormat(expWs, 4); setAllFormat(expWs, 5);
  addDataRows(expWs, expenses.map((e) => [
    e.Date?.slice(0, 10) ?? "", e.Category ?? "", e.Description ?? "",
    e.Currency === "EUR" ? num(e.Amount) : 0, e.Currency === "ALL" ? num(e.Amount) : 0,
    storeMap[e.StoreID] ?? "",
  ]));
  addTotalsRow(expWs, ["TOTAL", "", "", total.exp.EUR, total.exp.ALL, ""]);

  // ── Returns ──
  const retWs = addSheet(wb, "Kthime", ["Klienti", "Porosi #", "Kthim EUR", "Kthim ALL", "Arsyeja", "Dyqani"]);
  setColumnWidths(retWs, [22, 10, 14, 14, 30, 20]);
  setEurFormat(retWs, 3); setAllFormat(retWs, 4);
  addDataRows(retWs, returns_.map((r) => [
    r.ClientName ?? "", r.OrderID ?? "",
    r.Currency === "EUR" ? num(r.RefundAmount) : 0, r.Currency === "ALL" ? num(r.RefundAmount) : 0,
    r.Reason ?? "", storeMap[r.StoreID] ?? "",
  ]));
  addTotalsRow(retWs, ["TOTAL", "", retEUR, retALL, "", ""]);

  // ── Bonuses ──
  const bonWs = addSheet(wb, "Bonuset", ["Data pagese", "Agjenti", "Produkti", "Bonus EUR", "Bonus ALL", "Porosi #"]);
  setColumnWidths(bonWs, [14, 20, 25, 14, 14, 10]);
  setEurFormat(bonWs, 4); setAllFormat(bonWs, 5);
  addDataRows(bonWs, bonuses.map((b) => [
    b.PaidAt?.slice(0, 10) ?? "", userMap[b.AgentID] ?? `Agjent ${b.AgentID}`, b.ProductName ?? "",
    b.BonusCurrency === "EUR" ? num(b.BonusAmount) : 0, b.BonusCurrency === "ALL" ? num(b.BonusAmount) : 0,
    b.OrderID ?? "",
  ]));
  addTotalsRow(bonWs, ["TOTAL", "", "", total.bon.EUR, total.bon.ALL, ""]);

  const label = range.label.replace(/[\s/–]+/g, "_").slice(0, 30);
  await saveWorkbook(wb, `raport_financiar_${label}.xlsx`);
}
