import { supabase } from "../../lib/supabase";
import { getAdvanceCashRows, getStores, getUsers } from "../api";
import {
  makeWorkbook, addCoverSheet, addSheet, addDataRows, addTotalsRow,
  setColumnWidths, setEurFormat, setAllFormat, addChartNote, saveWorkbook,
} from "./excelBuilder";

export async function downloadFinancialReport({ range, storeId, storeName }) {
  const base = (table) => {
    let q = supabase.from(table);
    return q;
  };

  const [ordRes, supRes, expRes, retRes, bonRes, svcRes, stores, users, advances] = await Promise.all([
    (() => {
      let q = supabase.from("orders").select('"AmountPaid","Currency","OrderDate","StoreID"')
        .eq('"Status"', "Paid").gte('"OrderDate"', range.startISO).lte('"OrderDate"', range.endISO).range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    (() => {
      let q = supabase.from("supply").select('"AmountPaid","SupplyCurrency","Date","StoreID"')
        .gte('"Date"', range.startISO).lte('"Date"', range.endISO).range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    (() => {
      let q = supabase.from("expenses").select('"Amount","Currency","Date","Category","Description","StoreID"')
        .gte('"Date"', range.startISO).lte('"Date"', range.endISO).range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    (() => {
      let q = supabase.from("returns").select('"RefundAmount","Currency","Reason","ClientName","OrderID","StoreID"')
        .range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    (() => {
      let q = supabase.from("bonuses").select("*")
        .eq('"Status"', "Paid").gte('"PaidAt"', range.startISO).lte('"PaidAt"', range.endISO).range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    (() => {
      let q = supabase.from("client_service")
        .select('"Price","Cost","Currency","CostCurrency","PaidAt","StoreID","ClientName","DeviceName"')
        .eq('"Status"', "paid")
        .gte('"PaidAt"', range.startISO).lte('"PaidAt"', range.endISO).range(0, 49999);
      if (storeId) q = q.eq('"StoreID"', storeId);
      return q;
    })(),
    getStores(),
    getUsers(),
    getAdvanceCashRows({ storeIds: storeId ? [storeId] : null, from: range.startISO, to: range.endISO }),
  ]);

  const orders   = ordRes.data ?? [];
  const supplies = [...(supRes.data ?? []), ...advances]; // advances count when given, not when used
  const expenses = expRes.data ?? [];
  const returns_ = retRes.data ?? [];
  const bonuses  = bonRes.data ?? [];
  const services = svcRes.data ?? [];

  const storeMap = Object.fromEntries(stores.map((s) => [s.StoreID, s.StoreName]));
  const userMap  = Object.fromEntries(users.map((u) => [u.ID, u.Name]));

  const sumBy = (arr, field, cur, curField = "Currency") =>
    arr.filter((r) => r[curField] === cur).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);

  const revEUR = sumBy(orders,   "AmountPaid",  "EUR");
  const revALL = sumBy(orders,   "AmountPaid",  "ALL");
  const supEUR = sumBy(supplies, "AmountPaid", "EUR", "SupplyCurrency");
  const supALL = sumBy(supplies, "AmountPaid", "ALL", "SupplyCurrency");
  const expEUR = sumBy(expenses, "Amount",      "EUR");
  const expALL = sumBy(expenses, "Amount",      "ALL");
  const retEUR = sumBy(returns_, "RefundAmount","EUR");
  const retALL = sumBy(returns_, "RefundAmount","ALL");
  const bonEUR = sumBy(bonuses,  "BonusAmount", "EUR", "BonusCurrency");
  const bonALL = sumBy(bonuses,  "BonusAmount", "ALL", "BonusCurrency");
  const svcRevEUR  = sumBy(services, "Price", "EUR");
  const svcRevALL  = sumBy(services, "Price", "ALL");
  const svcCostEUR = sumBy(services, "Cost",  "EUR", "CostCurrency");
  const svcCostALL = sumBy(services, "Cost",  "ALL", "CostCurrency");
  const netEUR = revEUR + svcRevEUR - svcCostEUR - supEUR - expEUR - retEUR - bonEUR;
  const netALL = revALL + svcRevALL - svcCostALL - supALL - expALL - retALL - bonALL;

  const wb = await makeWorkbook();

  addCoverSheet(wb, {
    title: "Raport Financiar",
    range: range.label,
    filters: { Dyqani: storeName || "Të gjitha" },
    disclaimer:
      "Fitimi neto = Të ardhura − Kosto furnizimi − Shpenzime − Kthime − Bonuse. " +
      "COGS është agregate; kosto individuale per produkt nuk llogaritet automatikisht.",
  });

  // ── Summary ──
  const sumWs = addSheet(wb, "Përmbledhje", ["Zëri", "EUR", "ALL"]);
  setColumnWidths(sumWs, [30, 16, 16]);
  setEurFormat(sumWs, 2); setAllFormat(sumWs, 3);
  addDataRows(sumWs, [
    ["Të ardhura (shitje)", revEUR, revALL],
    ["Të ardhura (shërbime)", svcRevEUR, svcRevALL],
    ["Kosto shërbimesh", svcCostEUR, svcCostALL],
    ["Kosto furnizimi (pagesa + paradhënie)", supEUR, supALL],
    ["Shpenzime", expEUR, expALL],
    ["Kthime (refund)", retEUR, retALL],
    ["Bonuse të paguara", bonEUR, bonALL],
  ]);
  addTotalsRow(sumWs, ["Fitimi neto", netEUR, netALL]);

  // ── P&L by Month ──
  const byMonth = {};
  for (const o of orders) {
    const m = o.OrderDate?.slice(0, 7);
    if (!m) continue;
    if (!byMonth[m]) byMonth[m] = { month: m, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (o.Currency === "EUR") byMonth[m].rev_eur += parseFloat(o.AmountPaid) || 0;
    else byMonth[m].rev_all += parseFloat(o.AmountPaid) || 0;
  }
  for (const s of supplies) {
    const m = s.Date?.slice(0, 7);
    if (!m) continue;
    if (!byMonth[m]) byMonth[m] = { month: m, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (s.SupplyCurrency === "EUR") byMonth[m].cost_eur += parseFloat(s.AmountPaid) || 0;
    else byMonth[m].cost_all += parseFloat(s.AmountPaid) || 0;
  }
  for (const e of expenses) {
    const m = e.Date?.slice(0, 7);
    if (!m) continue;
    if (!byMonth[m]) byMonth[m] = { month: m, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (e.Currency === "EUR") byMonth[m].cost_eur += parseFloat(e.Amount) || 0;
    else byMonth[m].cost_all += parseFloat(e.Amount) || 0;
  }
  for (const b of bonuses) {
    const m = b.PaidAt?.slice(0, 7);
    if (!m) continue;
    if (!byMonth[m]) byMonth[m] = { month: m, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (b.BonusCurrency === "EUR") byMonth[m].cost_eur += parseFloat(b.BonusAmount) || 0;
    else byMonth[m].cost_all += parseFloat(b.BonusAmount) || 0;
  }
  for (const svc of services) {
    const m = svc.PaidAt?.slice(0, 7);
    if (!m) continue;
    if (!byMonth[m]) byMonth[m] = { month: m, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (svc.Currency === "EUR") byMonth[m].rev_eur += parseFloat(svc.Price) || 0;
    else byMonth[m].rev_all += parseFloat(svc.Price) || 0;
    if (svc.CostCurrency === "EUR") byMonth[m].cost_eur += parseFloat(svc.Cost) || 0;
    else byMonth[m].cost_all += parseFloat(svc.Cost) || 0;
  }
  const monthRows = Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month));
  const plWs = addSheet(wb, "P&L Mujore", ["Muaji", "Të ardhura EUR", "Të ardhura ALL", "Fitim neto EUR", "Fitim neto ALL"]);
  setColumnWidths(plWs, [12, 18, 18, 18, 18]);
  setEurFormat(plWs, 2); setAllFormat(plWs, 3); setEurFormat(plWs, 4); setAllFormat(plWs, 5);
  addDataRows(plWs, monthRows.map((m) => [
    m.month, m.rev_eur, m.rev_all,
    m.rev_eur - m.cost_eur, m.rev_all - m.cost_all,
  ]));
  addChartNote(plWs);

  // ── Expenses ──
  const expWs = addSheet(wb, "Shpenzime", ["Data", "Kategoria", "Përshkrimi", "EUR", "ALL", "Dyqani"]);
  setColumnWidths(expWs, [12, 18, 30, 14, 14, 20]);
  setEurFormat(expWs, 4); setAllFormat(expWs, 5);
  addDataRows(expWs, expenses.map((e) => [
    e.Date?.slice(0, 10) ?? "",
    e.Category ?? "",
    e.Description ?? "",
    e.Currency === "EUR" ? parseFloat(e.Amount) || 0 : 0,
    e.Currency === "ALL" ? parseFloat(e.Amount) || 0 : 0,
    storeMap[e.StoreID] ?? "",
  ]));
  addTotalsRow(expWs, ["TOTAL", "", "", expEUR, expALL, ""]);

  // ── Returns ──
  const retWs = addSheet(wb, "Kthime", ["Klienti", "Porosi #", "Kthim EUR", "Kthim ALL", "Arsyeja", "Dyqani"]);
  setColumnWidths(retWs, [22, 10, 14, 14, 30, 20]);
  setEurFormat(retWs, 3); setAllFormat(retWs, 4);
  addDataRows(retWs, returns_.map((r) => [
    r.ClientName ?? "",
    r.OrderID ?? "",
    r.Currency === "EUR" ? parseFloat(r.RefundAmount) || 0 : 0,
    r.Currency === "ALL" ? parseFloat(r.RefundAmount) || 0 : 0,
    r.Reason ?? "",
    storeMap[r.StoreID] ?? "",
  ]));
  addTotalsRow(retWs, ["TOTAL", "", retEUR, retALL, "", ""]);

  // ── Bonuses ──
  const bonWs = addSheet(wb, "Bonuset", ["Data pagese", "Agjenti", "Produkti", "Bonus EUR", "Bonus ALL", "Porosi #"]);
  setColumnWidths(bonWs, [14, 20, 25, 14, 14, 10]);
  setEurFormat(bonWs, 4); setAllFormat(bonWs, 5);
  addDataRows(bonWs, bonuses.map((b) => [
    b.PaidAt?.slice(0, 10) ?? "",
    userMap[b.AgentID] ?? `Agjent ${b.AgentID}`,
    b.ProductName ?? "",
    b.BonusCurrency === "EUR" ? parseFloat(b.BonusAmount) || 0 : 0,
    b.BonusCurrency === "ALL" ? parseFloat(b.BonusAmount) || 0 : 0,
    b.OrderID ?? "",
  ]));
  addTotalsRow(bonWs, ["TOTAL", "", "", bonEUR, bonALL, ""]);

  // ── By Store ──
  const storeP = {};
  for (const o of orders) {
    const sid = o.StoreID;
    if (!storeP[sid]) storeP[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (o.Currency === "EUR") storeP[sid].rev_eur += parseFloat(o.AmountPaid) || 0;
    else storeP[sid].rev_all += parseFloat(o.AmountPaid) || 0;
  }
  for (const s of supplies) {
    const sid = s.StoreID;
    if (!storeP[sid]) storeP[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (s.SupplyCurrency === "EUR") storeP[sid].cost_eur += parseFloat(s.AmountPaid) || 0;
    else storeP[sid].cost_all += parseFloat(s.AmountPaid) || 0;
  }
  for (const e of expenses) {
    const sid = e.StoreID;
    if (!storeP[sid]) storeP[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (e.Currency === "EUR") storeP[sid].cost_eur += parseFloat(e.Amount) || 0;
    else storeP[sid].cost_all += parseFloat(e.Amount) || 0;
  }
  for (const svc of services) {
    const sid = svc.StoreID;
    if (!storeP[sid]) storeP[sid] = { name: storeMap[sid] ?? `Dyqan ${sid}`, rev_eur: 0, rev_all: 0, cost_eur: 0, cost_all: 0 };
    if (svc.Currency === "EUR") storeP[sid].rev_eur += parseFloat(svc.Price) || 0;
    else storeP[sid].rev_all += parseFloat(svc.Price) || 0;
    if (svc.CostCurrency === "EUR") storeP[sid].cost_eur += parseFloat(svc.Cost) || 0;
    else storeP[sid].cost_all += parseFloat(svc.Cost) || 0;
  }
  const spWs = addSheet(wb, "Sipas Dyqanit", ["Dyqani", "Të ardhura EUR", "Të ardhura ALL", "Kosto EUR", "Kosto ALL", "Fitim neto EUR", "Fitim neto ALL"]);
  setColumnWidths(spWs, [22, 16, 16, 14, 14, 16, 16]);
  setEurFormat(spWs, 2); setAllFormat(spWs, 3); setEurFormat(spWs, 4); setAllFormat(spWs, 5); setEurFormat(spWs, 6); setAllFormat(spWs, 7);
  addDataRows(spWs, Object.values(storeP).map((s) => [
    s.name, s.rev_eur, s.rev_all, s.cost_eur, s.cost_all,
    s.rev_eur - s.cost_eur, s.rev_all - s.cost_all,
  ]));
  addChartNote(spWs);

  const label = range.label.replace(/[\s/–]+/g, "_").slice(0, 30);
  await saveWorkbook(wb, `raport_financiar_${label}.xlsx`);
}
