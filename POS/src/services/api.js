import { supabase } from "../lib/supabase";
import * as XLSX from "xlsx";

// ─── AUDIT LOG ────────────────────────────────────────────────────────────────

export async function logAudit(action, entity, entityId, details = {}) {
  const userId = parseInt(localStorage.getItem("ID")) || null;
  const { error } = await supabase.from("audit_log").insert({
    UserID: userId,
    Action: action,
    Entity: entity,
    EntityID: String(entityId || ""),
    Details: details,
    CreatedAt: new Date().toISOString(),
  });
  if (error) console.error("[audit_log] insert failed:", error.message, error);
}

// ─── EXCHANGE RATE ───────────────────────────────────────────────────────────

// Used only until the live rate loads, or when the rate service is down.
export const FALLBACK_EUR_ALL_RATE = 90;

let _rateCache = { value: null, ts: 0 };

export async function getEurToAllRate() {
  const now = Date.now();
  if (_rateCache.value && now - _rateCache.ts < 600000) return _rateCache.value;
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/EUR");
    const data = await res.json();
    const rate = data?.rates?.ALL ?? FALLBACK_EUR_ALL_RATE;
    _rateCache = { value: rate, ts: now };
    return rate;
  } catch {
    return _rateCache.value ?? FALLBACK_EUR_ALL_RATE;
  }
}

// ─── helpers ─────────────────────────────────────────────────────────────────

// Returns the array of StoreIDs the current user can see, or null for superadmin (no filter).
function getMyStoreIds() {
  const role = localStorage.getItem("role")?.toLowerCase();
  if (role === "superadmin") return null;
  const raw = localStorage.getItem("storeIds");
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// Returns the BusinessID of the current user, or null for superadmin.
function getMyBusinessId() {
  const role = localStorage.getItem("role")?.toLowerCase();
  if (role === "superadmin") return null;
  const raw = localStorage.getItem("BusinessID");
  if (!raw) return null;
  const id = parseInt(raw);
  return isNaN(id) ? null : id;
}

function throwOnError({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

// Supabase caps each response (default 1000 rows), so page through all results.
// buildQuery(from, to) must return a fresh query with .range(from, to) applied.
async function fetchAllPages(buildQuery, PAGE = 1000) {
  let all = [];
  let from = 0;
  while (true) {
    const data = throwOnError(await buildQuery(from, from + PAGE - 1));
    all = all.concat(data ?? []);
    if (!data || data.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

function buildWorkbook(headers, rows, sheetName = "Sheet1") {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return wb;
}

function downloadWorkbook(wb, filename) {
  XLSX.writeFile(wb, filename);
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

export async function loginUser(username, password) {
  const { data, error } = await supabase.rpc("login_user", {
    p_username: username,
    p_password: password,
  });
  if (error) throw new Error(error.message);
  return data;
}

// ─── STORES ──────────────────────────────────────────────────────────────────

export async function getStores() {
  const businessId = getMyBusinessId();
  const storeIds   = getMyStoreIds();

  let storesQuery = supabase.from("stores").select("*").order('"StoreID"');
  if (businessId) storesQuery = storesQuery.eq('"BusinessID"', businessId);

  const applyStoreFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;

  const [storesRes, { data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    storesQuery,
    applyStoreFilter(supabase.from("orders").select('"StoreID","AmountPaid","Currency"').neq('"Status"', "Unpaid")),
    applyStoreFilter(supabase.from("supply").select('"StoreID","AmountPaid","SupplyCurrency"')),
    applyStoreFilter(supabase.from("expenses").select('"StoreID","Amount","Currency"')),
    applyStoreFilter(supabase.from("returns").select('"StoreID","RefundAmount","Currency"')),
    applyStoreFilter(supabase.from("client_service").select('"StoreID","Price","Currency"').eq('"Status"', "paid")),
    getAdvanceCashRows({ storeIds }),
  ]);
  const stores = throwOnError(storesRes);

  const bal = {};
  for (const o of orders ?? []) {
    if (!bal[o.StoreID]) bal[o.StoreID] = { eur: 0, all: 0 };
    o.Currency === "EUR" ? (bal[o.StoreID].eur += parseFloat(o.AmountPaid) || 0)
                         : (bal[o.StoreID].all += parseFloat(o.AmountPaid) || 0);
  }
  for (const svc of services ?? []) {
    if (!bal[svc.StoreID]) bal[svc.StoreID] = { eur: 0, all: 0 };
    svc.Currency === "EUR" ? (bal[svc.StoreID].eur += parseFloat(svc.Price) || 0)
                           : (bal[svc.StoreID].all += parseFloat(svc.Price) || 0);
  }
  for (const s of [...(supplies ?? []), ...advances]) {
    if (!bal[s.StoreID]) bal[s.StoreID] = { eur: 0, all: 0 };
    s.SupplyCurrency === "EUR" ? (bal[s.StoreID].eur -= parseFloat(s.AmountPaid) || 0)
                               : (bal[s.StoreID].all -= parseFloat(s.AmountPaid) || 0);
  }
  for (const e of expenses ?? []) {
    if (!bal[e.StoreID]) bal[e.StoreID] = { eur: 0, all: 0 };
    e.Currency === "EUR" ? (bal[e.StoreID].eur -= parseFloat(e.Amount) || 0)
                         : (bal[e.StoreID].all -= parseFloat(e.Amount) || 0);
  }
  for (const r of refunds ?? []) {
    if (!bal[r.StoreID]) bal[r.StoreID] = { eur: 0, all: 0 };
    r.Currency === "EUR" ? (bal[r.StoreID].eur -= parseFloat(r.RefundAmount) || 0)
                         : (bal[r.StoreID].all -= parseFloat(r.RefundAmount) || 0);
  }

  return stores.map((s) => ({
    ...s,
    Balance:     (bal[s.StoreID]?.eur ?? 0).toFixed(2),
    ALL_Balance: (bal[s.StoreID]?.all ?? 0).toFixed(2),
  }));
}

export async function addStore({ storeName, location, businessId }) {
  const bizId = businessId ?? getMyBusinessId();
  return throwOnError(
    await supabase
      .from("stores")
      .insert({ StoreName: storeName, Location: location, Balance: 0, ALL_Balance: 0, BusinessID: bizId })
      .select()
      .single()
  );
}

export async function deleteStore(storeId) {
  const { error } = await supabase.from("stores").delete().eq('"StoreID"', storeId);
  if (error) throw new Error(error.message);
}

export async function getTotalBalance() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const [{ data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    applyFilter(supabase.from("orders").select('"AmountPaid"').neq('"Status"', "Unpaid").eq('"Currency"', "EUR")),
    applyFilter(supabase.from("supply").select('"AmountPaid"').eq('"SupplyCurrency"', "EUR")),
    applyFilter(supabase.from("expenses").select('"Amount"').eq('"Currency"', "EUR")),
    applyFilter(supabase.from("returns").select('"RefundAmount"').eq('"Currency"', "EUR")),
    applyFilter(supabase.from("client_service").select('"Price"').eq('"Status"', "paid").eq('"Currency"', "EUR")),
    getAdvanceCashRows({ storeIds, currency: "EUR" }),
  ]);
  const sum = (arr, field) => (arr ?? []).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
  return sum(orders, "AmountPaid") + sum(services, "Price") - sum(supplies, "AmountPaid") - sum(advances, "AmountPaid") - sum(expenses, "Amount") - sum(refunds, "RefundAmount");
}

export async function getTotalALLBalance() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const [{ data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    applyFilter(supabase.from("orders").select('"AmountPaid"').neq('"Status"', "Unpaid").eq('"Currency"', "ALL")),
    applyFilter(supabase.from("supply").select('"AmountPaid"').eq('"SupplyCurrency"', "ALL")),
    applyFilter(supabase.from("expenses").select('"Amount"').eq('"Currency"', "ALL")),
    applyFilter(supabase.from("returns").select('"RefundAmount"').eq('"Currency"', "ALL")),
    applyFilter(supabase.from("client_service").select('"Price"').eq('"Status"', "paid").eq('"Currency"', "ALL")),
    getAdvanceCashRows({ storeIds, currency: "ALL" }),
  ]);
  const sum = (arr, field) => (arr ?? []).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
  return sum(orders, "AmountPaid") + sum(services, "Price") - sum(supplies, "AmountPaid") - sum(advances, "AmountPaid") - sum(expenses, "Amount") - sum(refunds, "RefundAmount");
}

export async function getTodayBalance() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const todayStr = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split("T")[0];
  const [{ data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    applyFilter(supabase.from("orders").select('"AmountPaid"').neq('"Status"', "Unpaid").eq('"Currency"', "EUR").gte('"OrderDate"', todayStr).lt('"OrderDate"', tomorrowStr)),
    applyFilter(supabase.from("supply").select('"AmountPaid"').eq('"SupplyCurrency"', "EUR").gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("expenses").select('"Amount"').eq('"Currency"', "EUR").gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("returns").select('"RefundAmount"').eq('"Currency"', "EUR").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    applyFilter(supabase.from("client_service").select('"Price"').eq('"Status"', "paid").eq('"Currency"', "EUR").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    getAdvanceCashRows({ storeIds, currency: "EUR", from: todayStr, to: tomorrowStr }),
  ]);
  const sum = (arr, field) => (arr ?? []).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
  return sum(orders, "AmountPaid") + sum(services, "Price") - sum(supplies, "AmountPaid") - sum(advances, "AmountPaid") - sum(expenses, "Amount") - sum(refunds, "RefundAmount");
}

export async function getTodayALLBalance() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const todayStr = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split("T")[0];
  const [{ data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    applyFilter(supabase.from("orders").select('"AmountPaid"').neq('"Status"', "Unpaid").eq('"Currency"', "ALL").gte('"OrderDate"', todayStr).lt('"OrderDate"', tomorrowStr)),
    applyFilter(supabase.from("supply").select('"AmountPaid"').eq('"SupplyCurrency"', "ALL").gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("expenses").select('"Amount"').eq('"Currency"', "ALL").gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("returns").select('"RefundAmount"').eq('"Currency"', "ALL").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    applyFilter(supabase.from("client_service").select('"Price"').eq('"Status"', "paid").eq('"Currency"', "ALL").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    getAdvanceCashRows({ storeIds, currency: "ALL", from: todayStr, to: tomorrowStr }),
  ]);
  const sum = (arr, field) => (arr ?? []).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
  return sum(orders, "AmountPaid") + sum(services, "Price") - sum(supplies, "AmountPaid") - sum(advances, "AmountPaid") - sum(expenses, "Amount") - sum(refunds, "RefundAmount");
}

// Same net formula as getTodayBalance/getTodayALLBalance (orders + paid
// services - supply payments - expenses - refunds) but grouped per store
// and both currencies at once, for the dashboard's per-store breakdown.
export async function getTodayBalanceByStore() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const todayStr = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split("T")[0];
  const [{ data: orders }, { data: supplies }, { data: expenses }, { data: refunds }, { data: services }, advances] = await Promise.all([
    applyFilter(supabase.from("orders").select('"StoreID","AmountPaid","Currency"').neq('"Status"', "Unpaid").gte('"OrderDate"', todayStr).lt('"OrderDate"', tomorrowStr)),
    applyFilter(supabase.from("supply").select('"StoreID","AmountPaid","SupplyCurrency"').gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("expenses").select('"StoreID","Amount","Currency"').gte('"Date"', todayStr).lt('"Date"', tomorrowStr)),
    applyFilter(supabase.from("returns").select('"StoreID","RefundAmount","Currency"').gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    applyFilter(supabase.from("client_service").select('"StoreID","Price","Currency"').eq('"Status"', "paid").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
    getAdvanceCashRows({ storeIds, from: todayStr, to: tomorrowStr }),
  ]);
  const bal = {};
  const ensure = (id) => (bal[id] ??= { eur: 0, all: 0 });
  for (const o of orders ?? []) {
    const b = ensure(o.StoreID);
    o.Currency === "EUR" ? (b.eur += parseFloat(o.AmountPaid) || 0) : (b.all += parseFloat(o.AmountPaid) || 0);
  }
  for (const svc of services ?? []) {
    const b = ensure(svc.StoreID);
    svc.Currency === "EUR" ? (b.eur += parseFloat(svc.Price) || 0) : (b.all += parseFloat(svc.Price) || 0);
  }
  for (const s of [...(supplies ?? []), ...advances]) {
    const b = ensure(s.StoreID);
    s.SupplyCurrency === "EUR" ? (b.eur -= parseFloat(s.AmountPaid) || 0) : (b.all -= parseFloat(s.AmountPaid) || 0);
  }
  for (const e of expenses ?? []) {
    const b = ensure(e.StoreID);
    e.Currency === "EUR" ? (b.eur -= parseFloat(e.Amount) || 0) : (b.all -= parseFloat(e.Amount) || 0);
  }
  for (const r of refunds ?? []) {
    const b = ensure(r.StoreID);
    r.Currency === "EUR" ? (b.eur -= parseFloat(r.RefundAmount) || 0) : (b.all -= parseFloat(r.RefundAmount) || 0);
  }
  return bal; // { [StoreID]: { eur, all } }
}

// ─── USERS ───────────────────────────────────────────────────────────────────

export async function getUsers() {
  const businessId = getMyBusinessId();
  let q = supabase.from("users").select('*, stores("StoreName", "Location")').order('"ID"');
  if (businessId) q = q.eq('"BusinessID"', businessId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data.map(({ stores: s, ...u }) => ({
    ...u,
    StoreName: s?.StoreName ?? null,
    Location: s?.Location ?? null,
  }));
}

export async function getUsersCount() {
  const businessId = getMyBusinessId();
  let q = supabase.from("users").select("*", { count: "exact", head: true });
  if (businessId) q = q.eq('"BusinessID"', businessId);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count;
}

export async function addUser({ name, username, phone, email, role, password, StoreID, businessId }) {
  const bizId = businessId ?? getMyBusinessId();
  return throwOnError(
    await supabase
      .from("users")
      .insert({ Name: name, Username: username || null, Phone: phone, Email: email, Role: role, Password: password, StoreID: StoreID || null, BusinessID: bizId })
      .select()
      .single()
  );
}

export async function deleteUser(userId) {
  const { error } = await supabase.from("users").delete().eq('"ID"', userId);
  if (error) throw new Error(error.message);
}

// ─── SUPPLIERS ────────────────────────────────────────────────────────────────

export async function getSuppliers() {
  const businessId = getMyBusinessId();
  let q = supabase.from("suppliers").select("*").order('"Name"', { ascending: true });
  if (businessId) q = q.eq('"BusinessID"', businessId);
  return throwOnError(await q);
}

export async function addSupplier({ name, phone, email, notes }) {
  const businessId = getMyBusinessId();
  const data = throwOnError(
    await supabase.from("suppliers").insert({
      Name: name.trim(),
      Phone: phone?.trim() || null,
      Email: email?.trim() || null,
      Notes: notes?.trim() || null,
      BusinessID: businessId,
    }).select().single()
  );
  logAudit("add_supplier", "suppliers", data.SupplierID, { name });
  return data;
}

export async function deleteSupplier(id) {
  logAudit("delete_supplier", "suppliers", id, {});
  return throwOnError(
    await supabase.from("suppliers").delete().eq('"SupplierID"', id)
  );
}

export async function getSupplierSupplyRecords(supplierRefId) {
  return throwOnError(
    await supabase.from("supply")
      .select('*, stores("StoreName")')
      .eq('"SupplierRefID"', supplierRefId)
      .order('"Date"', { ascending: true })
  );
}

// ─── SUPPLIER ADVANCES (paradhënie) ───────────────────────────────────────────
// Money given to a supplier before goods arrive. The cash leaves the store when
// the advance is given; using it later on a supply only lowers that debt.

// True when supplier_advances_migration.sql has not been run yet: the rest of
// the app must keep working as if there were no advances.
const advancesNotInstalled = (error) =>
  ["PGRST200", "PGRST202", "PGRST205", "42P01", "42883"].includes(error?.code);

const advanceSum = (rows) => (rows ?? []).reduce((sum, r) => sum + (parseFloat(r.Amount) || 0), 0);
const round2 = (n) => Math.round(n * 100) / 100;

async function callAdvanceRpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (advancesNotInstalled(error)) {
    throw new Error("Paradhëniet nuk janë aktivizuar: ekzekutoni supplier_advances_migration.sql në Supabase.");
  }
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

// Corrections that turn supply.AmountPaid into real cash out, shaped like
// supply rows so balances and reports can simply add them to the supplies:
// every advance counts in full for the store and day that paid it, and the
// part of a supply's AmountPaid that came from an advance is taken off again.
export async function getAdvanceCashRows({ storeIds, currency, from, to } = {}) {
  const [given, used] = await Promise.all([
    fetchAdvancePages((a, b) => {
      let q = supabase.from("supplier_advances")
        .select('"StoreID","Amount","Currency","CreatedAt"').order('"AdvanceID"').range(a, b);
      if (storeIds) q = q.in('"StoreID"', storeIds);
      if (currency) q = q.eq('"Currency"', currency);
      if (from) q = q.gte('"CreatedAt"', from);
      if (to) q = q.lt('"CreatedAt"', to);
      return q;
    }),
    fetchAdvancePages((a, b) => {
      let q = supabase.from("supplier_advance_uses")
        .select('"Amount",supply!inner("StoreID","SupplyCurrency","Date")').order('"UseID"').range(a, b);
      if (storeIds) q = q.in("supply.StoreID", storeIds);
      if (currency) q = q.eq("supply.SupplyCurrency", currency);
      if (from) q = q.gte("supply.Date", from);
      if (to) q = q.lt("supply.Date", to);
      return q;
    }),
  ]);
  return [
    ...given.map((a) => ({ StoreID: a.StoreID, SupplyCurrency: a.Currency, AmountPaid: parseFloat(a.Amount) || 0, Date: a.CreatedAt })),
    ...used.map((u) => ({ ...u.supply, AmountPaid: -(parseFloat(u.Amount) || 0) })),
  ];
}

// fetchAllPages, but empty while the advances tables do not exist yet.
async function fetchAdvancePages(buildQuery) {
  return fetchAllPages(async (from, to) => {
    const res = await buildQuery(from, to);
    return advancesNotInstalled(res.error) ? { data: [] } : res;
  });
}

// Every advance given to this business's suppliers, oldest first, with how
// much of it is used and what is left. Not limited to the user's own stores:
// an advance paid by one store can be used by a supply of another.
export async function getSupplierAdvances() {
  const businessId = getMyBusinessId();
  const rows = await fetchAdvancePages((from, to) => {
    let q = supabase.from("supplier_advances")
      .select('*, suppliers!inner("BusinessID"), stores("StoreName"), users("Name"), supplier_advance_uses("Amount")')
      .order('"CreatedAt"', { ascending: true }).order('"AdvanceID"', { ascending: true })
      .range(from, to);
    if (businessId) q = q.eq("suppliers.BusinessID", businessId);
    return q;
  });
  return rows.map((a) => {
    const used = round2(advanceSum(a.supplier_advance_uses));
    return { ...a, Used: used, Remaining: round2((parseFloat(a.Amount) || 0) - used) };
  });
}

// What is left with one supplier, per currency.
export function supplierCredit(advances, supplierId) {
  const credit = { EUR: 0, ALL: 0 };
  if (!supplierId) return credit;
  for (const a of advances) {
    if (a.SupplierRefID === supplierId) credit[a.Currency] = round2(credit[a.Currency] + a.Remaining);
  }
  return credit;
}

export async function giveSupplierAdvance({ supplierId, supplierName, storeId, amount, currency, note }) {
  const data = await callAdvanceRpc("give_supplier_advance", {
    p_supplier_id: supplierId,
    p_store_id: storeId,
    p_amount: amount,
    p_currency: currency,
    p_user_id: parseInt(localStorage.getItem("ID")) || null,
    p_note: note || null,
  });
  logAudit("give_supplier_advance", "supplier_advances", data.advance_id, { supplierName, amount, currency, storeId });
  return data;
}

// Pays a supply's debt from its supplier's open advances. Returns the amount used.
export async function applySupplierAdvance(supplyId) {
  const data = await callAdvanceRpc("apply_supplier_advance", {
    p_supply_id: supplyId,
    p_user_id: parseInt(localStorage.getItem("ID")) || null,
  });
  const applied = parseFloat(data?.applied) || 0;
  if (applied > 0) logAudit("apply_supplier_advance", "supply", supplyId, { amount: applied });
  return applied;
}

export async function cancelSupplierAdvance(advance) {
  const data = await callAdvanceRpc("cancel_supplier_advance", { p_advance_id: advance.AdvanceID });
  logAudit("cancel_supplier_advance", "supplier_advances", advance.AdvanceID, {
    supplierName: advance.SupplierName, amount: data.returned, currency: advance.Currency,
  });
  return data;
}

// How much of a supply's AmountPaid came from advances.
async function getSupplyAdvanceUsed(supplyId) {
  const { data, error } = await supabase.from("supplier_advance_uses").select('"Amount"').eq('"SupplyID"', supplyId);
  if (advancesNotInstalled(error)) return 0;
  if (error) throw new Error(error.message);
  return round2(advanceSum(data));
}

// ─── SUPPLY ───────────────────────────────────────────────────────────────────

export async function getSupply() {
  const storeIds = getMyStoreIds();
  return fetchAllPages((from, to) => {
    let q = supabase.from("supply").select("*")
      .order('"Date"', { ascending: false }).order('"ID"', { ascending: false })
      .range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
}

// Saves one supply per currency, so a total never mixes EUR and ALL.
// Returns the saved supplies as an array.
export async function addSupply(formData) {
  if (!formData.products.length) throw new Error("Shto të paktën një produkt.");
  const groups = {};
  for (const p of formData.products) {
    const currency = String(p.currency || p.Currency || formData.supplyCurrency || "").trim().toUpperCase();
    if (currency !== "EUR" && currency !== "ALL") {
      throw new Error(`Monedhë e pavlefshme "${currency}" për produktin ${p.name}. Përdor EUR ose ALL.`);
    }
    (groups[currency] ??= []).push({ ...p, currency });
  }

  // Service parts never enter live stock; everything else must have unique IMEIs
  if (formData.supplyType !== "service_parts") {
    await assertImeisAvailable(formData.products.map((p) => p.imei));
  }

  const saved = [];
  for (const [supplyCurrency, products] of Object.entries(groups)) {
    try {
      saved.push(await saveSupply({ ...formData, supplyCurrency, products }));
    } catch (e) {
      if (!saved.length) throw e;
      const done = saved.map((s) => s.SupplyCurrency).join(", ");
      throw new Error(`Produktet në ${done} u ruajtën, por ato në ${supplyCurrency} jo: ${e.message} Mos i regjistro përsëri produktet në ${done}.`);
    }
  }
  return saved;
}

// Every product must be in supplyCurrency; addSupply takes care of that.
async function saveSupply(formData) {
  const { supplierName, supplyCurrency, storeSupplied, products, turnId, paid, supplyType, supplierRefId } = formData;
  const total = products.reduce((s, p) => s + (parseFloat(p.price) || 0), 0);
  const isServiceParts = supplyType === "service_parts";

  // Insert supply record
  const supply = throwOnError(
    await supabase
      .from("supply")
      .insert({
        SupplierName: supplierName,
        SupplierRefID: supplierRefId ?? null,
        SupplyValue: total.toFixed(2),
        SupplyCurrency: supplyCurrency,
        StoreID: storeSupplied,
        Date: new Date().toISOString(),
        AmountDue: paid ? 0 : total.toFixed(2),
        AmountPaid: paid ? total.toFixed(2) : 0,
        SupplyStat: paid ? "Paid" : "unpaid",
        TurnID: turnId ? parseInt(turnId) : null,
        Type: supplyType ?? null,
      })
      .select()
      .single()
  );

  const resolvedType = isServiceParts ? "Pjesë Shërbimi" : null;

  const supplyProductRows = products.map((p) => ({
    Name: p.name,
    Price: p.price,
    Currency: p.currency ?? p.Currency,
    Color: p.color ?? "",
    Storage: p.storage ?? "",
    IMEI: p.imei ?? null,
    StoreID: storeSupplied,
    SupplierID: supply.ID,
    Condition: p.condition ?? "I ri",
    Type: resolvedType ?? p.type ?? p.Type ?? "Telefon",
  }));

  // Service parts go only in supply_products, not in live inventory
  if (!isServiceParts) {
    const productRows = products.map((p) => ({
      Name: p.name,
      Price: p.price,
      Currency: p.currency ?? p.Currency,
      Color: p.color,
      Storage: p.storage,
      IMEI: p.imei ?? null,
      StoreID: storeSupplied,
      SupplierID: supply.ID,
      SalePrice: p.sale_price ?? p.salePrice ?? 0,
      Condition: p.condition ?? "I ri",
      Type: p.type ?? p.Type ?? "Telefon",
    }));
    const { error: pe } = await supabase.from("products").insert(productRows);
    if (pe) throw new Error(pe.message);
  }

  const { error: spe } = await supabase.from("supply_products").insert(supplyProductRows);
  if (spe) throw new Error(spe.message);

  logAudit("add_supply", "supply", supply.ID, { supplierName, total });

  // Money already given to this supplier up front pays for the goods first.
  // The supply is saved by now, so a failure here must not look like the whole
  // supply failed (it would be entered twice): it is reported alongside.
  let advanceApplied = 0;
  let advanceError = null;
  if (!paid && supplierRefId) {
    try {
      const credit = supplierCredit(await getSupplierAdvances(), supplierRefId);
      if (credit[supplyCurrency] > 0) advanceApplied = await applySupplierAdvance(supply.ID);
    } catch (e) {
      advanceError = e.message;
    }
  }
  return { ...supply, advanceApplied, advanceError };
}

export async function getServiceParts(storeId) {
  let query = supabase
    .from("supply_products")
    .select("*")
    .eq('"Type"', "Pjesë Shërbimi")
    .order('"Name"', { ascending: true });
  if (storeId) query = query.eq('"StoreID"', storeId);
  return throwOnError(await query);
}

export async function getSupplyProducts(supplierId) {
  return throwOnError(
    await supabase
      .from("supply_products")
      .select("*")
      .eq('"SupplierID"', supplierId)
  );
}

// Admin-only correction of a supply batch's header fields. AmountDue and
// SupplyStat are always recalculated from the resulting value and amount
// paid. Supply payments come out of the store's stored balance, so a change
// to the amount paid or the currency is carried into that balance too: the
// old payment is given back in the old currency and the new one deducted
// in the new currency.
export async function updateSupply(supplyId, fields) {
  if (fields.SupplyValue != null || fields.AmountPaid != null || fields.SupplyCurrency != null) {
    const before = throwOnError(
      await supabase.from("supply").select('"SupplyValue","AmountPaid","SupplyCurrency","StoreID","Type","TurnID"').eq('"ID"', supplyId).single()
    );
    const oldPaid  = parseFloat(before.AmountPaid) || 0;
    const newPaid  = fields.AmountPaid != null ? parseFloat(fields.AmountPaid) || 0 : oldPaid;
    const newValue = fields.SupplyValue != null ? parseFloat(fields.SupplyValue) || 0 : parseFloat(before.SupplyValue) || 0;
    const oldCur   = before.SupplyCurrency;
    const newCur   = fields.SupplyCurrency ?? oldCur;

    if (newPaid < 0) throw new Error("Shuma e paguar nuk mund të jetë negative.");

    // The part paid from an advance is tied to that advance's amount and currency.
    const fromAdvance = await getSupplyAdvanceUsed(supplyId);
    if (fromAdvance > 0 && oldCur !== newCur) {
      throw new Error(`Monedha nuk mund të ndryshohet: ${fromAdvance.toFixed(2)} ${oldCur} janë paguar nga paradhënia.`);
    }
    if (newPaid < fromAdvance) {
      throw new Error(`Shuma e paguar nuk mund të jetë më e vogël se ${fromAdvance.toFixed(2)} ${oldCur}, të paguara nga paradhënia.`);
    }

    if (before.StoreID && (oldPaid !== newPaid || oldCur !== newCur)) {
      const delta = { EUR: 0, ALL: 0 };
      delta[oldCur === "EUR" ? "EUR" : "ALL"] += oldPaid;
      delta[newCur === "EUR" ? "EUR" : "ALL"] -= newPaid;
      await adjustStoredBalance("stores", "StoreID", before.StoreID, delta);
    }

    // A supply created by an exchange order took its full value out of that
    // order's turn (in the supply's currency), so a currency change moves that
    // deduction from the old currency to the new one — and into the store's
    // balance too when the turn is already closed (closing rolls it into the store).
    if (before.Type === "Exchange" && before.TurnID && oldCur !== newCur) {
      const oldValue = parseFloat(before.SupplyValue) || 0;
      const delta = { EUR: 0, ALL: 0 };
      delta[oldCur === "EUR" ? "EUR" : "ALL"] += oldValue;
      delta[newCur === "EUR" ? "EUR" : "ALL"] -= newValue;
      await adjustStoredBalance("sales_turns", "TurnID", before.TurnID, delta);
      const turn = throwOnError(
        await supabase.from("sales_turns").select('"ClosedAt","StoreID"').eq('"TurnID"', before.TurnID).single()
      );
      if (turn.ClosedAt && turn.StoreID) {
        await adjustStoredBalance("stores", "StoreID", turn.StoreID, delta);
      }
    }

    const amountDue = Math.max(0, newValue - newPaid);
    fields = { ...fields, AmountDue: amountDue.toFixed(2), SupplyStat: amountDue <= 0 ? "Paid" : "unpaid" };
  }
  const { error } = await supabase.from("supply").update(fields).eq('"ID"', supplyId);
  if (error) throw new Error(error.message);
  logAudit("update_supply", "supply", supplyId, fields);
}

// Admin-only correction of a single supply-batch product row. Cascades the
// same correction to the live stock row (if that unit is still in stock),
// matched by its IMEI as it was before this edit — supply_products and
// products share identical column names (Name/Color/Storage/Price/Currency/IMEI).
export async function updateSupplyProduct(productId, fields) {
  const { data: current } = await supabase.from("supply_products").select('"IMEI"').eq('"ID"', productId).single();
  if (fields.IMEI && normImei(fields.IMEI) !== normImei(current?.IMEI)) {
    await assertImeisAvailable([fields.IMEI]);
  }
  const { error } = await supabase.from("supply_products").update(fields).eq('"ID"', productId);
  if (error) throw new Error(error.message);

  if (current?.IMEI) {
    const { error: pe } = await supabase.from("products").update(fields).eq('"IMEI"', current.IMEI);
    if (pe) throw new Error(pe.message);
  }
  logAudit("update_supply_product", "supply_products", productId, fields);
}

export async function searchSupplyByImei(imei) {
  const { data: products, error } = await supabase
    .from("supply_products")
    .select("*")
    .ilike('"IMEI"', `%${imei.trim()}%`);
  if (error) throw error;
  if (!products?.length) return [];

  const supplyIds = [...new Set(products.map((p) => p.SupplierID).filter(Boolean))];
  const { data: supplies } = await supabase
    .from("supply")
    .select('"ID","SupplierName","Date","SupplyCurrency","SupplyValue","SupplyStat"')
    .in('"ID"', supplyIds);

  const supplyMap = Object.fromEntries((supplies ?? []).map((s) => [s.ID, s]));
  return products.map((p) => ({ ...p, supply: supplyMap[p.SupplierID] ?? null }));
}

export async function lookupImei(imei) {
  const q = `%${imei.trim()}%`;
  const [
    { data: inStock },
    { data: rawSupplyRows },
    { data: orderItems },
  ] = await Promise.all([
    supabase.from("products").select("*").ilike('"IMEI"', q),
    supabase.from("supply_products").select("*").ilike('"IMEI"', q),
    supabase.from("order_item").select("*").ilike('"IMEI"', q),
  ]);

  let supplyRows = rawSupplyRows ?? [];
  if (supplyRows.length) {
    const supplyIds = [...new Set(supplyRows.map((p) => p.SupplierID).filter(Boolean))];
    const [{ data: supplies }, { data: storeData }] = await Promise.all([
      supabase.from("supply").select('"ID","SupplierName","Date","SupplyCurrency"').in('"ID"', supplyIds),
      supabase.from("stores").select('"StoreID","StoreName"'),
    ]);
    const supplyMap = Object.fromEntries((supplies ?? []).map((s) => [s.ID, s]));
    const storeMap = Object.fromEntries((storeData ?? []).map((s) => [s.StoreID, s]));
    supplyRows = supplyRows.map((p) => ({
      ...p,
      supply: supplyMap[p.SupplierID] ?? null,
      stores: storeMap[p.StoreID] ?? null,
    }));
  }

  let orders = [];
  if (orderItems?.length) {
    const ids = [...new Set(orderItems.map((i) => i.OrderID))];
    const { data: ordersData } = await supabase
      .from("orders")
      .select('*, stores("StoreName")')
      .in('"ID"', ids);
    orders = ordersData ?? [];
  }

  return {
    inStock:    inStock    ?? [],
    supplyRows: supplyRows ?? [],
    orderItems: orderItems ?? [],
    orders,
  };
}

// Full cross-table IMEI history lookup: current stock, sale history, supply
// origin, in-house service records and client-repair records — used by the
// dedicated "Historiku i Produktit" page.
export async function getImeiHistory(imei) {
  const q = `%${imei.trim()}%`;
  const [
    { data: stock },
    { data: soldItems },
    { data: serviceRows },
    { data: rawSupplyRows },
    { data: clientServiceRows },
  ] = await Promise.all([
    supabase.from("products").select('*, stores("StoreName")').ilike('"IMEI"', q),
    supabase.from("order_item").select('*, orders("ID","ClientName","OrderDate","Status","Currency", stores("StoreName"))').ilike('"IMEI"', q),
    supabase.from("service").select('*, stores("StoreName")').ilike('"IMEI"', q),
    supabase.from("supply_products").select('*, stores("StoreName")').ilike('"IMEI"', q),
    supabase.from("client_service").select('*, stores("StoreName")').ilike('"IMEI"', q),
  ]);

  let supplyRows = rawSupplyRows ?? [];
  if (supplyRows.length) {
    const supplyIds = [...new Set(supplyRows.map((p) => p.SupplierID).filter(Boolean))];
    const { data: supplies } = await supabase
      .from("supply")
      .select('"ID","SupplierName","Date","SupplyCurrency"')
      .in('"ID"', supplyIds);
    const supplyMap = Object.fromEntries((supplies ?? []).map((s) => [s.ID, s]));
    supplyRows = supplyRows.map((p) => ({ ...p, supply: supplyMap[p.SupplierID] ?? null }));
  }

  return {
    stock:         stock            ?? [],
    sold:          soldItems        ?? [],
    service:       serviceRows      ?? [],
    supply:        supplyRows,
    clientService: clientServiceRows ?? [],
  };
}

export async function paySupplyAmount(supplierId, storeId, amount) {
  const { data, error } = await supabase.rpc("pay_supply_amount", {
    p_supplier_id: supplierId,
    p_store_id: storeId,
    p_amount: amount,
    p_user_id: parseInt(localStorage.getItem("ID")) || null,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

// Money paid to suppliers, newest first: payments on supplies, and advances
// (IsAdvance). Using an advance on a supply is not listed, no money moves then.
export async function getSupplierPayments() {
  const storeIds = getMyStoreIds();
  const advancesQuery = fetchAdvancePages((from, to) => {
    let q = supabase
      .from("supplier_advances")
      .select('*, stores("StoreName"), users("Name")')
      .order('"AdvanceID"').range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
  const paymentsQuery = fetchAllPages((from, to) => {
    let q = supabase
      .from("supply_payments")
      .select('*, stores("StoreName"), users("Name")')
      .order('"PaidAt"', { ascending: false }).order('"PaymentID"', { ascending: false })
      .range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
  const [payments, advances] = await Promise.all([paymentsQuery, advancesQuery]);
  return [
    ...payments,
    ...advances.map((a) => ({ ...a, PaymentID: `advance-${a.AdvanceID}`, PaidAt: a.CreatedAt, IsAdvance: true })),
  ].sort((a, b) => new Date(b.PaidAt) - new Date(a.PaidAt));
}

export async function returnSupplyProduct(imei, supplyId, price) {
  // Fetch current supply record
  const supply = throwOnError(
    await supabase.from("supply").select("*").eq('"ID"', supplyId).single()
  );

  // Remove from active stock
  const { error: delError } = await supabase.from("products").delete().eq('"IMEI"', imei);
  if (delError) throw new Error(delError.message);

  // Recalculate supply totals — subtract price from both value and amount paid
  const newValue = Math.max(0, parseFloat(supply.SupplyValue) - parseFloat(price));
  const newAmountPaid = Math.max(0, parseFloat(supply.AmountPaid || 0) - parseFloat(price));
  const newAmountDue = Math.max(0, newValue - newAmountPaid);
  const newStat = newAmountDue <= 0 ? "Paid" : "unpaid";

  const { error: supError } = await supabase.from("supply").update({
    SupplyValue: newValue.toFixed(2),
    AmountPaid: newAmountPaid.toFixed(2),
    AmountDue: newAmountDue.toFixed(2),
    SupplyStat: newStat,
  }).eq('"ID"', supplyId);
  if (supError) throw new Error(supError.message);

  // Goods paid from an advance: what the supply no longer needs is credit again.
  if ((await getSupplyAdvanceUsed(supplyId)) > newAmountPaid) {
    await callAdvanceRpc("release_supplier_advance", { p_supply_id: supplyId, p_keep: newAmountPaid });
  }

  logAudit("return_supply_product", "supply", supplyId, { imei, price });
}

export async function checkImeiExists(imei) {
  const { data, error } = await supabase
    .from("products")
    .select('"ID","Name","StoreID"')
    .eq('"IMEI"', imei.trim())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data; // null = not found, object = duplicate exists
}

const normImei = (v) => String(v ?? "").trim().toUpperCase();

// Throws if any of these IMEIs is repeated in the list or already belongs to
// a product in live stock. Empty values are ignored. The products-table
// trigger is the hard guarantee; this gives a clear message up front and
// stops a half-saved supply (supply row written, product insert rejected).
export async function assertImeisAvailable(imeis) {
  const list = imeis.map((v) => String(v ?? "").trim()).filter(Boolean);
  const seen = new Set();
  for (const imei of list) {
    const key = normImei(imei);
    if (seen.has(key)) throw new Error(`IMEI i përsëritur: ${imei}`);
    seen.add(key);
  }
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const { data, error } = await supabase
      .from("products").select('"IMEI","Name"').in('"IMEI"', chunk);
    if (error) throw new Error(error.message);
    if (data?.length) {
      throw new Error(`IMEI ${data[0].IMEI} ekziston tashmë në stok (${data[0].Name})`);
    }
  }
}

export async function transferProduct(productId, targetStoreId) {
  const { error } = await supabase.from("products").update({ StoreID: targetStoreId }).eq('"ID"', productId);
  if (error) throw new Error(error.message);
  logAudit("transfer_product", "products", productId, { targetStoreId });
}

// Orders that sold units from this supply. Matches order items linked to the
// supply, or unlinked (older) items whose IMEI this supply brought in. Orders
// that were returned (or have a return on record) are left alone: their refund
// is already booked, so removing the sale would unbalance the books.
async function findSupplySoldItems(supplyId, imeis) {
  const items = [];
  const seen = new Set();
  const add = (rows) => { for (const r of rows ?? []) if (!seen.has(r.ID)) { seen.add(r.ID); items.push(r); } };
  add(throwOnError(
    await supabase.from("order_item").select('"ID","OrderID","Price","SupplierID"').eq('"SupplierID"', supplyId)
  ));
  for (let i = 0; i < imeis.length; i += 100) {
    add(throwOnError(
      await supabase.from("order_item").select('"ID","OrderID","Price","SupplierID"')
        .in('"IMEI"', imeis.slice(i, i + 100)).is('"SupplierID"', null)
    ));
  }
  const orderIds = [...new Set(items.map((i) => i.OrderID).filter((id) => id != null))];
  if (orderIds.length === 0) return { items: [], orders: [] };

  const orders = [];
  const returned = new Set();
  for (let i = 0; i < orderIds.length; i += 100) {
    const chunk = orderIds.slice(i, i + 100);
    orders.push(...throwOnError(
      await supabase.from("orders").select('"ID","Status","AmountPaid","Currency","TurnID"').in('"ID"', chunk)
    ));
    for (const r of throwOnError(await supabase.from("returns").select('"OrderID"').in('"OrderID"', chunk))) {
      returned.add(r.OrderID);
    }
  }
  const eligible = orders.filter((o) => o.Status !== "Returned" && !returned.has(o.ID));
  const eligibleIds = new Set(eligible.map((o) => o.ID));
  return { items: items.filter((i) => eligibleIds.has(i.OrderID)), orders: eligible };
}

async function getSupplyImeis(supplyId) {
  return throwOnError(
    await supabase.from("supply_products").select('"IMEI"').eq('"SupplierID"', supplyId)
  ).map((r) => r.IMEI).filter(Boolean);
}

// How many orders deleting this supply would remove or change (for the confirm dialog).
export async function getSupplyDeleteImpact(supplyId) {
  const { items, orders } = await findSupplySoldItems(supplyId, await getSupplyImeis(supplyId));
  const touched = new Set(items.map((i) => i.OrderID));
  let removed = 0;
  for (const o of orders) {
    const { count } = await supabase.from("order_item").select("*", { count: "exact", head: true }).eq('"OrderID"', o.ID);
    const mine = items.filter((i) => i.OrderID === o.ID).length;
    if ((count ?? 0) <= mine) removed++;
  }
  return { orders: touched.size, removed, items: items.length };
}

export async function deleteSupply(supplyId) {
  // Units that were sold and then came back to stock (e.g. the order was
  // returned) may no longer carry this supply's ID, so also find them by the
  // IMEIs this supply brought in. Only unlinked rows or rows still tied to
  // this supply are taken, never a unit re-supplied under a newer supply.
  const imeis = await getSupplyImeis(supplyId);

  // Remove the sold units' order items, and orders left with nothing in them.
  const { items: soldItems, orders: soldOrders } = await findSupplySoldItems(supplyId, imeis);
  let deletedOrders = 0;
  for (const order of soldOrders) {
    const mine = soldItems.filter((i) => i.OrderID === order.ID);
    const { error: de } = await supabase.from("order_item").delete().in('"ID"', mine.map((i) => i.ID));
    if (de) throw new Error(de.message);

    const left = throwOnError(await supabase.from("order_item").select('"Price"').eq('"OrderID"', order.ID));
    const oldPaid = parseFloat(order.AmountPaid) || 0;
    let newPaid = 0;
    if (left.length === 0) {
      const { error: oe } = await supabase.from("orders").delete().eq('"ID"', order.ID);
      if (oe) throw new Error(oe.message);
      deletedOrders++;
    } else {
      // Keep the order, drop the removed units' value (and the part of the
      // payment that covered them) from it.
      const newTotal = left.reduce((sum, i) => sum + (parseFloat(i.Price) || 0), 0);
      newPaid = Math.min(oldPaid, newTotal);
      const newStatus = newPaid >= newTotal ? "Paid" : newPaid > 0 ? "Partial" : "Unpaid";
      const { error: ue } = await supabase.from("orders").update({
        TotalValue: newTotal.toFixed(2), AmountPaid: newPaid.toFixed(2), Status: newStatus,
      }).eq('"ID"', order.ID);
      if (ue) throw new Error(ue.message);
    }
    // Stored balances must lose the money these sales had brought in: the
    // turn's, and the store's too when the turn is already closed (closing a
    // turn rolls its balance into the store).
    const paidDelta = newPaid - oldPaid;
    if (paidDelta !== 0 && order.TurnID) {
      const cur = order.Currency === "EUR" ? "EUR" : "ALL";
      const delta = { EUR: 0, ALL: 0, [cur]: paidDelta };
      await adjustStoredBalance("sales_turns", "TurnID", order.TurnID, delta);
      const { data: turn } = await supabase.from("sales_turns")
        .select('"ClosedAt","StoreID"').eq('"TurnID"', order.TurnID).single();
      if (turn?.ClosedAt && turn.StoreID) {
        await adjustStoredBalance("stores", "StoreID", turn.StoreID, delta);
      }
    }
  }

  const strayIds = [];
  for (let i = 0; i < imeis.length; i += 100) {
    const rows = throwOnError(
      await supabase.from("products").select('"ID","SupplierID"').in('"IMEI"', imeis.slice(i, i + 100))
    );
    for (const r of rows) if (r.SupplierID == null || r.SupplierID === supplyId) strayIds.push(r.ID);
  }
  for (let i = 0; i < strayIds.length; i += 100) {
    const { error: se } = await supabase.from("products").delete().in('"ID"', strayIds.slice(i, i + 100));
    if (se) throw new Error(se.message);
  }

  // Remove from live inventory
  const { error: pe } = await supabase.from("products").delete().eq('"SupplierID"', supplyId);
  if (pe) throw new Error(pe.message);
  // Remove supply product records
  const { error: spe } = await supabase.from("supply_products").delete().eq('"SupplierID"', supplyId);
  if (spe) throw new Error(spe.message);
  // Everything paid on this supply is given back to the store balance.
  // Read it before the supply, and with it its payment rows, is deleted.
  const supplyRow = throwOnError(
    await supabase.from("supply").select('"StoreID","AmountPaid","SupplyCurrency","Type"').eq('"ID"', supplyId).single()
  );
  const payments = throwOnError(
    await supabase.from("supply_payments").select('"StoreID","Amount","Currency"').eq('"SupplyID"', supplyId)
  );
  // supply.AmountPaid = what was paid at creation + the recorded payments +
  // what came from advances. That last part is not given back as cash: the
  // advance's uses are deleted with the supply, so it becomes credit again.
  // Exchange supplies took their value from the order's turn instead, so
  // their paid amount is not a store payment.
  if (supplyRow.Type !== "Exchange") {
    const recorded = payments.reduce((sum, p) => sum + (parseFloat(p.Amount) || 0), 0);
    const atCreation = (parseFloat(supplyRow.AmountPaid) || 0) - recorded - (await getSupplyAdvanceUsed(supplyId));
    if (atCreation > 0.005) {
      payments.push({ StoreID: supplyRow.StoreID, Amount: atCreation, Currency: supplyRow.SupplyCurrency });
    }
  }
  // Order items that survive (e.g. orders with a return) must not keep a link
  // to the deleted supply: process_return copies it onto the product it puts
  // back in stock, and that fails with a foreign-key error.
  const { error: ue } = await supabase.from("order_item").update({ SupplierID: null }).eq('"SupplierID"', supplyId);
  if (ue) throw new Error(ue.message);
  // Delete the supply record itself
  const { error } = await supabase.from("supply").delete().eq('"ID"', supplyId);
  if (error) throw new Error(error.message);

  // Give those payments back to the store balance, per store and currency.
  const refunds = new Map();
  for (const pay of payments) {
    if (!pay.StoreID) continue;
    const r = refunds.get(pay.StoreID) ?? { EUR: 0, ALL: 0 };
    r[pay.Currency === "EUR" ? "EUR" : "ALL"] += parseFloat(pay.Amount) || 0;
    refunds.set(pay.StoreID, r);
  }
  for (const [storeId, delta] of refunds) {
    await adjustStoredBalance("stores", "StoreID", storeId, delta);
  }
  logAudit("delete_supply", "supply", supplyId, { deletedOrders, deletedOrderItems: soldItems.length, refunded: Object.fromEntries(refunds) });
  return { deletedOrders, deletedOrderItems: soldItems.length };
}

export async function getTotalSupply() {
  const { data, error } = await supabase.from("supply").select('"SupplyValue"');
  if (error) throw new Error(error.message);
  return data.reduce((s, r) => s + (parseFloat(r.SupplyValue) || 0), 0);
}

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

export async function getProducts() {
  const storeIds = getMyStoreIds();
  const PAGE = 1000;
  let all = [];
  let from = 0;
  while (true) {
    let q = supabase.from("products").select("*").order('"ID"').range(from, from + PAGE - 1);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    all = all.concat(data ?? []);
    if (!data || data.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

// Returns products from ALL stores in the same chain (for the cross-business swap picker).
export async function getChainProducts() {
  const chainId = localStorage.getItem("ChainID");
  const role    = localStorage.getItem("role")?.toLowerCase();
  if (role === "superadmin" || !chainId) return getProducts();

  const { data: businesses } = await supabase
    .from("businesses")
    .select('"BusinessID"')
    .eq('"ChainID"', parseInt(chainId));

  if (!businesses?.length) return getProducts();

  const bizIds = businesses.map((b) => b.BusinessID);
  const { data: stores } = await supabase
    .from("stores")
    .select('"StoreID"')
    .in('"BusinessID"', bizIds);

  const chainStoreIds = (stores ?? []).map((s) => s.StoreID);
  if (!chainStoreIds.length) return getProducts();

  const PAGE = 1000;
  let all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase.from("products").select("*").in('"StoreID"', chainStoreIds).order('"ID"').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all = all.concat(data ?? []);
    if (!data || data.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

export async function searchProducts(query) {
  const storeIds = getMyStoreIds();
  let q = supabase
    .from("products")
    .select('*, stores("StoreName"), supply("SupplierName")')
    .or(`"Name".ilike.%${query}%,"IMEI".ilike.%${query}%`);
  if (storeIds) q = q.in('"StoreID"', storeIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data.map(({ stores: s, supply: sup, ...p }) => ({
    ...p,
    StoreName: s?.StoreName ?? null,
    SupplierName: sup?.SupplierName ?? null,
  }));
}

export async function updateProduct(productId, fields) {
  return throwOnError(
    await supabase
      .from("products")
      .update({
        Name: fields.Name,
        Price: fields.Price,
        Currency: fields.Currency,
        Color: fields.Color,
        Storage: fields.Storage,
        SalePrice: fields.SalePrice,
      })
      .eq('"ID"', productId)
      .select()
      .single()
  );
}

export async function swapProducts(product1Id, product2Id) {
  // Fetch store IDs
  const { data: p1 } = await supabase.from("products").select('"StoreID"').eq('"ID"', product1Id).single();
  const { data: p2 } = await supabase.from("products").select('"StoreID"').eq('"ID"', product2Id).single();
  if (!p1 || !p2) throw new Error("One or both products not found");

  const { error: e1 } = await supabase.from("products").update({ StoreID: p2.StoreID }).eq('"ID"', product1Id);
  const { error: e2 } = await supabase.from("products").update({ StoreID: p1.StoreID }).eq('"ID"', product2Id);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);
}

// ─── REQUESTS ─────────────────────────────────────────────────────────────────

export async function getRequests() {
  return throwOnError(
    await supabase.from("requests").select("*").order('"RequestID"', { ascending: false })
  );
}

export async function createRequest({ admin_id, user_id, product1_id, product2_id, product1_name, product1_imei, product2_name, product2_imei }) {
  const result = throwOnError(
    await supabase
      .from("requests")
      .insert({
        AdminID: admin_id,
        UserID: user_id,
        Product1ID: product1_id,
        Product2ID: product2_id,
        Product1Name: product1_name ?? null,
        Product1IMEI: product1_imei ?? null,
        Product2Name: product2_name ?? null,
        Product2IMEI: product2_imei ?? null,
        Status: "Pending",
        RequestDate: new Date().toISOString(),
      })
      .select()
      .single()
  );
  supabase.functions.invoke("send-push", {
    body: {
      title: "Kërkesë e re!",
      body: `Kërkesë #${result.RequestID} pret aprovimin tuaj.`,
      tag: `request-${result.RequestID}`,
    },
  }).then(({ data, error }) => {
    console.log("[push] edge fn response:", data, error);
  }).catch((e) => console.error("[push] edge fn failed:", e));
  return result;
}

export async function updateRequest(requestId, status) {
  const { data, error } = await supabase.rpc("update_request_status", {
    p_request_id: requestId,
    p_status: status,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  logAudit("update_request", "requests", requestId, { status });
  return data;
}

// ─── ORDERS ───────────────────────────────────────────────────────────────────

// Makes typed text safe to use inside an ILIKE pattern (% and _ are wildcards).
const likeTerm = (s) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;

// One page of the Clients list, searched in the database.
export async function searchCustomers(term = "", from = 0, size = 100) {
  let q = supabase.from("customers").select("*", { count: "exact" })
    .order('"ID"')
    .range(from, from + size - 1);
  const t = term.trim();
  if (t) {
    // Quoted so commas and brackets in the text don't break the or() filter.
    const value = `"${likeTerm(t).replace(/[\\"]/g, "\\$&")}"`;
    q = q.or(`Name.ilike.${value},Phone.ilike.${value}`);
  }
  const { data, error, count } = await q;
  if (error) throw new Error(error.message);
  return { rows: data ?? [], total: count ?? 0 };
}

// One page of the Orders list, filtered in the database.
export async function getOrdersPage({ from = 0, size = 100, clientName, storeId, storeIds: onlyStoreIds, status, agentIds, start, end, imei } = {}) {
  const storeIds = getMyStoreIds();
  const columns = '"ID","ClientName","TotalValue","Currency","AgentID","StoreID","AmountPaid","Status","OrderDate","TurnID","Notes"';
  // Find matching items first: joining them into the orders query times out.
  let imeiOrderIds = null;
  if (imei?.trim()) {
    const items = throwOnError(
      await supabase.from("order_item").select('"OrderID"')
        .ilike('"IMEI"', likeTerm(imei.trim()))
        .order('"OrderID"', { ascending: false })
        .limit(500) // newest matches; keeps the request URL a sensible size
    );
    imeiOrderIds = [...new Set(items.map((i) => i.OrderID))];
    if (!imeiOrderIds.length) return { rows: [], total: 0 };
  }
  let q = supabase
    .from("orders")
    .select(columns, { count: "exact" })
    .neq('"Status"', "Returned")
    .order('"OrderDate"', { ascending: false })
    .order('"ID"', { ascending: false })
    .range(from, from + size - 1);
  if (storeIds) q = q.in('"StoreID"', storeIds);
  if (storeId) q = q.eq('"StoreID"', storeId);
  if (onlyStoreIds) q = q.in('"StoreID"', onlyStoreIds);
  if (clientName) q = q.ilike('"ClientName"', likeTerm(clientName));
  if (status) q = q.ilike('"Status"', status);
  if (agentIds) q = q.in('"AgentID"', agentIds);
  if (start) q = q.gte('"OrderDate"', start);
  if (end) q = q.lt('"OrderDate"', end);
  if (imeiOrderIds) q = q.in('"ID"', imeiOrderIds);
  const { data, error, count } = await q;
  if (error) throw new Error(error.message);
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getOrders() {
  const storeIds = getMyStoreIds();
  return fetchAllPages((from, to) => {
    let q = supabase
      .from("orders")
      .select('"ID","ClientName","TotalValue","Currency","AgentID","StoreID","AmountPaid","Status","OrderDate","TurnID","Notes"')
      .neq('"Status"', "Returned")
      .order('"OrderDate"', { ascending: false })
      .order('"ID"', { ascending: false })
      .range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
}

export async function getOrder(orderId) {
  return throwOnError(
    await supabase.from("orders").select("*").eq('"ID"', orderId).single()
  );
}

export async function createOrder(orderData) {
  await assertImeisAvailable((orderData.ExchangedProducts ?? []).map((p) => p.IMEI));
  const { data, error } = await supabase.rpc("create_order_transaction", {
    p_client_name:        orderData.ClientName,
    p_total_value:        orderData.TotalValue,
    p_currency:           orderData.Currency,
    p_agent_id:           parseInt(orderData.AgentID),
    p_store_id:           parseInt(orderData.StoreID),
    p_turn_id:            parseInt(orderData.TurnID),
    p_amount_paid:        parseFloat(orderData.AmountPaid),
    p_status:             orderData.Status,
    p_order_type:         orderData.Type,
    p_order_items:        orderData.OrderItems,
    p_exchanged_products: orderData.ExchangedProducts,
    p_notes:              orderData.Notes || null,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  logAudit("create_order", "orders", data?.ID, { clientName: orderData.ClientName, total: orderData.TotalValue });
  return data;
}

// Adds signed per-currency deltas ({ EUR, ALL }) to a stored balance row.
async function adjustStoredBalance(table, keyCol, keyVal, delta) {
  if (!delta.EUR && !delta.ALL) return;
  const row = throwOnError(
    await supabase.from(table).select('"Balance","ALL_Balance"').eq(`"${keyCol}"`, keyVal).single()
  );
  const { error } = await supabase.from(table).update({
    Balance:     ((parseFloat(row.Balance) || 0) + delta.EUR).toFixed(2),
    ALL_Balance: ((parseFloat(row.ALL_Balance) || 0) + delta.ALL).toFixed(2),
  }).eq(`"${keyCol}"`, keyVal);
  if (error) throw new Error(error.message);
}

// Moves `amount` out of one currency's stored balance and into another's on
// a sales_turns / stores row (both use Balance for EUR and ALL_Balance for ALL).
async function moveStoredBalance(table, keyCol, keyVal, amount, fromCur, toCur) {
  if (!amount || fromCur === toCur) return;
  const row = throwOnError(
    await supabase.from(table).select('"Balance","ALL_Balance"').eq(`"${keyCol}"`, keyVal).single()
  );
  let balance = parseFloat(row.Balance) || 0;
  let allBalance = parseFloat(row.ALL_Balance) || 0;
  if (fromCur === "EUR") balance -= amount; else allBalance -= amount;
  if (toCur === "EUR") balance += amount; else allBalance += amount;
  const { error } = await supabase.from(table).update({
    Balance:     balance.toFixed(2),
    ALL_Balance: allBalance.toFixed(2),
  }).eq(`"${keyCol}"`, keyVal);
  if (error) throw new Error(error.message);
}

// Admin-only correction of order header fields (client name / notes / currency).
// A currency change is a relabel, not a conversion — line items follow the
// order's currency, and every stored balance that counted the payment in the
// old currency is moved to the new one (the store/dashboard totals are
// computed live from orders, so they follow on their own):
//   - the turn's balance, unless the order was returned (the return already
//     took the payment back out of the turn);
//   - the store's balance too, when that turn is already closed (closing a
//     turn rolls its balance into the store);
//   - the linked return's currency, so its refund keeps cancelling the sale.
export async function updateOrder(orderId, fields) {
  let before = null;
  if (fields.Currency != null) {
    before = throwOnError(
      await supabase.from("orders").select('"Currency","AmountPaid","TurnID","StoreID","Status"').eq('"ID"', orderId).single()
    );
  }

  const { error } = await supabase.from("orders").update(fields).eq('"ID"', orderId);
  if (error) throw new Error(error.message);

  if (before && before.Currency !== fields.Currency) {
    if (before.Status === "Returned") {
      const { error: re } = await supabase.from("returns").update({ Currency: fields.Currency }).eq('"OrderID"', orderId);
      if (re) throw new Error(re.message);
    } else {
      const paid = parseFloat(before.AmountPaid) || 0;
      if (before.TurnID && paid > 0) {
        await moveStoredBalance("sales_turns", "TurnID", before.TurnID, paid, before.Currency, fields.Currency);
        const turn = throwOnError(
          await supabase.from("sales_turns").select('"ClosedAt","StoreID"').eq('"TurnID"', before.TurnID).single()
        );
        if (turn.ClosedAt && turn.StoreID) {
          await moveStoredBalance("stores", "StoreID", turn.StoreID, paid, before.Currency, fields.Currency);
        }
      }
    }
  }
  logAudit("update_order", "orders", orderId, fields);
}

export async function payOrder(orderId, amount) {
  const { data, error } = await supabase.rpc("pay_order_amount", {
    p_order_id: parseInt(orderId),
    p_amount:   parseFloat(amount),
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function getOrderItems(orderId) {
  const items = throwOnError(
    await supabase.from("order_item").select("*").eq('"OrderID"', orderId)
  );
  const missing = items.filter((i) => !i.Storage && i.IMEI);
  if (missing.length > 0) {
    const { data: spData } = await supabase
      .from("supply_products")
      .select('"IMEI","Storage"')
      .in('"IMEI"', missing.map((i) => i.IMEI));
    if (spData?.length) {
      const byImei = Object.fromEntries(spData.map((p) => [p.IMEI, p.Storage]));
      return items.map((i) => ({ ...i, Storage: i.Storage || byImei[i.IMEI] || null }));
    }
  }
  return items;
}

// Products taken in from the client on an exchange order. There is no order ID
// on the supply: create_order_transaction writes both rows in one transaction,
// so they share the turn and the exact NOW() timestamp.
export async function getExchangedProducts(order) {
  if (!order?.TurnID || !order.OrderDate) return [];
  const supplies = throwOnError(
    await supabase.from("supply").select('"ID"')
      .eq('"Type"', "Exchange")
      .eq('"TurnID"', order.TurnID)
      .eq('"Date"', order.OrderDate)
  );
  if (!supplies.length) return [];
  return throwOnError(
    await supabase.from("supply_products").select("*").in('"SupplierID"', supplies.map((s) => s.ID))
  );
}

// All line items across a batch of orders in one query — used by the admin
// dashboard's "Produktet e Shitura Sot" card to list everything sold today.
export async function getOrderItemsByIds(orderIds) {
  if (!orderIds?.length) return [];
  return throwOnError(
    await supabase.from("order_item").select("*").in('"OrderID"', orderIds)
  );
}

// Admin-only correction of a single order line item. Recalculates the
// parent order's TotalValue so it stays consistent with item prices.
export async function updateOrderItem(itemId, fields) {
  const { data: current } = await supabase.from("order_item").select('"OrderID","IMEI"').eq('"ID"', itemId).single();
  if (fields.IMEI && current?.IMEI && normImei(fields.IMEI) !== normImei(current.IMEI)) {
    // The correction also renames the stock row when this unit is back in stock
    const inStock = await checkImeiExists(current.IMEI);
    if (inStock) await assertImeisAvailable([fields.IMEI]);
  }
  const { error } = await supabase.from("order_item").update(fields).eq('"ID"', itemId);
  if (error) throw new Error(error.message);

  // If this exact unit is currently back in live stock (e.g. an order that
  // was later returned), keep the products row in sync with the correction.
  // order_item / products don't share column names, so map them explicitly;
  // order_item.Price is what the client paid, i.e. products.SalePrice.
  if (current?.IMEI) {
    const productFields = {};
    if (fields.ProductName != null) productFields.Name = fields.ProductName;
    if (fields.IMEI != null)        productFields.IMEI = fields.IMEI;
    if (fields.Color != null)       productFields.Color = fields.Color;
    if (fields.ProductSpec != null) productFields.Storage = fields.ProductSpec;
    if (fields.Price != null)       productFields.SalePrice = fields.Price;
    if (Object.keys(productFields).length) {
      await supabase.from("products").update(productFields).eq('"IMEI"', current.IMEI);
    }
  }

  if (fields.Price != null && current?.OrderID) {
    const order = await supabase.from("orders")
      .select('"TotalValue","AmountPaid","Currency","TurnID","Status"')
      .eq('"ID"', current.OrderID).single()
      .then(({ data }) => data);

    const { data: items } = await supabase.from("order_item").select('"Price"').eq('"OrderID"', current.OrderID);
    const newTotal = (items ?? []).reduce((sum, i) => sum + parseFloat(i.Price || 0), 0);

    if (order) {
      // A price correction shifts both the total and what's considered
      // paid by the same amount it moved — the order's own paid/due state
      // stays internally consistent, and only the *actual* change in
      // AmountPaid (after clamping to a sane [0, newTotal] range) is what
      // reaches the turn's balance below.
      const oldTotal = parseFloat(order.TotalValue) || 0;
      const oldPaid = parseFloat(order.AmountPaid) || 0;
      const delta = newTotal - oldTotal;
      const newPaid = Math.max(0, Math.min(oldPaid + delta, newTotal));
      const paidDelta = newPaid - oldPaid;
      const newStatus = newPaid >= newTotal ? "Paid" : newPaid > 0 ? "Partial" : "Unpaid";

      await supabase.from("orders").update({
        TotalValue: newTotal.toFixed(2),
        AmountPaid: newPaid.toFixed(2),
        Status:     newStatus,
      }).eq('"ID"', current.OrderID);

      if (paidDelta !== 0 && order.TurnID) {
        const turn = await supabase.from("sales_turns")
          .select('"Balance","ALL_Balance"').eq('"TurnID"', order.TurnID).single()
          .then(({ data }) => data);
        if (turn) {
          const field = order.Currency === "EUR" ? "Balance" : "ALL_Balance";
          const updated = (parseFloat(turn[field]) || 0) + paidDelta;
          await supabase.from("sales_turns").update({ [field]: updated.toFixed(2) }).eq('"TurnID"', order.TurnID);
        }
      }
    } else {
      await supabase.from("orders").update({ TotalValue: newTotal.toFixed(2) }).eq('"ID"', current.OrderID);
    }
  }
  logAudit("update_order_item", "order_item", itemId, fields);
}

export async function getReturns() {
  const storeIds = getMyStoreIds();
  return fetchAllPages((from, to) => {
    let q = supabase.from("returns").select("*").order('"ID"', { ascending: false }).range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
}

export async function processReturn(returnData) {
  const { data, error } = await supabase.rpc("process_return", {
    p_order_id:     parseInt(returnData.OrderID),
    p_client_name:  returnData.ClientName,
    p_refund_amount: parseFloat(returnData.RefundAmount),
    p_currency:     returnData.Currency,
    p_reason:       returnData.Reason,
    p_store_id:     parseInt(returnData.StoreID),
    p_agent_id:     parseInt(returnData.AgentID),
    p_turn_id:      returnData.TurnID ? parseInt(returnData.TurnID) : null,
    p_items:        returnData.items,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  logAudit("process_return", "returns", null, { orderId: returnData.OrderID });
  return data;
}

// ─── SALES TURNS ──────────────────────────────────────────────────────────────

export async function getCurrentTurn(userId) {
  const { data, error } = await supabase
    .from("sales_turns")
    .select('*, stores("StoreName")')
    .eq('"UserID"', userId)
    .is('"ClosedAt"', null)
    .order('"OpenedAt"', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getAllTurns(userId) {
  return throwOnError(
    await supabase
      .from("sales_turns")
      .select('*, stores("StoreName")')
      .eq('"UserID"', userId)
      .order('"OpenedAt"', { ascending: false })
  );
}

export async function closeTurn(userId) {
  const { data, error } = await supabase.rpc("close_turn_for_user", {
    p_user_id: parseInt(userId),
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

// ─── STORE-LEVEL SHARED TURNS ────────────────────────────────────────────────

export async function getOpenStoreTurn(storeId) {
  const { data, error } = await supabase
    .from("sales_turns")
    .select('*, stores("StoreName")')
    .eq('"StoreID"', storeId)
    .is('"ClosedAt"', null)
    .order('"OpenedAt"', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getOrOpenStoreTurn(storeId, userId) {
  const { data, error } = await supabase.rpc("get_or_open_store_turn", {
    p_store_id: parseInt(storeId),
    p_user_id:  parseInt(userId),
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function closeStoreTurn(storeId) {
  // Grab the open turn ID before the RPC closes it
  const { data: openTurn } = await supabase
    .from("sales_turns")
    .select('"TurnID"')
    .eq('"StoreID"', storeId)
    .is('"ClosedAt"', null)
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase.rpc("close_store_turn", {
    p_store_id: parseInt(storeId),
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);

  // Recalculate final balance including client services (which the RPC doesn't know about)
  if (openTurn?.TurnID) {
    const [{ data: orders }, { data: services }] = await Promise.all([
      supabase.from("orders").select('"AmountPaid","Currency"').eq('"TurnID"', openTurn.TurnID).neq('"Status"', "Unpaid"),
      supabase.from("client_service").select('"Price","Currency"').eq('"TurnID"', openTurn.TurnID).eq('"Status"', "paid"),
    ]);
    const sumCur = (arr, field, cur) =>
      (arr ?? []).filter((r) => r.Currency === cur).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
    const balEur = sumCur(orders, "AmountPaid", "EUR") + sumCur(services, "Price", "EUR");
    const balAll = sumCur(orders, "AmountPaid", "ALL") + sumCur(services, "Price", "ALL");
    await supabase.from("sales_turns").update({
      Balance:     balEur.toFixed(2),
      ALL_Balance: balAll.toFixed(2),
    }).eq('"TurnID"', openTurn.TurnID);
  }

  return data;
}

export async function getStoreTurns(storeId) {
  return throwOnError(
    await supabase
      .from("sales_turns")
      .select('*, stores("StoreName")')
      .eq('"StoreID"', storeId)
      .order('"OpenedAt"', { ascending: false })
  );
}

export async function getAllOpenTurns() {
  return throwOnError(
    await supabase
      .from("sales_turns")
      .select('*, stores("StoreName")')
      .is('"ClosedAt"', null)
      .order('"OpenedAt"', { ascending: false })
  );
}

export async function getAllTurnsAdmin() {
  return throwOnError(
    await supabase
      .from("sales_turns")
      .select('*, stores("StoreName")')
      .order('"OpenedAt"', { ascending: false })
      .limit(100)
  );
}

export async function getTurnSales(turnId) {
  const { data: orders, error: oe } = await supabase
    .from("orders")
    .select("*")
    .eq('"TurnID"', turnId)
    .neq('"Status"', "Returned");
  if (oe) throw new Error(oe.message);

  if (!orders.length) return orders;

  const orderIds = orders.map((o) => o.ID);
  const { data: items, error: ie } = await supabase
    .from("order_item")
    .select('"OrderID","ProductName","Price","CostPrice","CostCurrency"')
    .in('"OrderID"', orderIds);
  if (ie) throw new Error(ie.message);

  const byOrder = {};
  for (const item of items) {
    if (!byOrder[item.OrderID]) byOrder[item.OrderID] = { items: [], totalCost: 0, totalSale: 0 };
    byOrder[item.OrderID].items.push(item);
    byOrder[item.OrderID].totalCost += parseFloat(item.CostPrice) || 0;
    byOrder[item.OrderID].totalSale += parseFloat(item.Price) || 0;
  }

  return orders.map((o) => ({
    ...o,
    Products: (byOrder[o.ID]?.items ?? []).map((i) => i.ProductName).filter(Boolean),
    Items:     byOrder[o.ID]?.items ?? [],
    TotalCost: byOrder[o.ID]?.totalCost ?? 0,
    TotalSale: byOrder[o.ID]?.totalSale ?? 0,
  }));
}

export async function getTurnSupplies(turnId) {
  const { data: supplies, error: se } = await supabase
    .from("supply")
    .select("*")
    .eq('"TurnID"', turnId);
  if (se) throw new Error(se.message);

  if (!supplies.length) return supplies;

  const supplyIds = supplies.map((s) => s.ID);
  const { data: prods, error: pe } = await supabase
    .from("supply_products")
    .select('"SupplierID","Name"')
    .in('"SupplierID"', supplyIds);
  if (pe) throw new Error(pe.message);

  const bySupply = {};
  for (const p of prods) {
    if (!bySupply[p.SupplierID]) bySupply[p.SupplierID] = [];
    if (p.Name) bySupply[p.SupplierID].push(p.Name);
  }

  return supplies.map((s) => ({ ...s, Products: bySupply[s.ID] ?? [] }));
}

export async function getPaidOrderMargins() {
  const storeIds = getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  const [{ data: paidOrders, error: oe }, { data: services, error: se }] = await Promise.all([
    applyFilter(supabase.from("orders").select('"ID","Currency"').eq('"Status"', "Paid")),
    applyFilter(supabase.from("client_service").select('"Price","Cost","Currency","CostCurrency"').eq('"Status"', "paid")),
  ]);
  if (oe) throw new Error(oe.message);
  if (se) throw new Error(se.message);

  let totalCostEur = 0, totalCostAll = 0, revenueEur = 0, revenueAll = 0;

  if (paidOrders?.length) {
    const ids = paidOrders.map((o) => o.ID);
    const { data: items, error: ie } = await supabase
      .from("order_item")
      .select('"OrderID","Price","CostPrice","CostCurrency"')
      .in('"OrderID"', ids);
    if (ie) throw new Error(ie.message);

    const currencyByOrder = {};
    for (const o of paidOrders) currencyByOrder[o.ID] = o.Currency;

    for (const item of items ?? []) {
      const cost = parseFloat(item.CostPrice) || 0;
      if ((item.CostCurrency || 'EUR') === 'ALL') totalCostAll += cost;
      else totalCostEur += cost;
      const sale = parseFloat(item.Price) || 0;
      if (currencyByOrder[item.OrderID] === "EUR") revenueEur += sale;
      else revenueAll += sale;
    }
  }

  for (const svc of services ?? []) {
    const price = parseFloat(svc.Price) || 0;
    const cost  = parseFloat(svc.Cost)  || 0;
    if (svc.Currency     === "ALL") revenueAll  += price; else revenueEur  += price;
    if (svc.CostCurrency === "ALL") totalCostAll += cost;  else totalCostEur += cost;
  }

  return { totalCostEur, totalCostAll, revenueEur, revenueAll };
}

export async function getTodayOrderMargins(storeId) {
  const storeIds = storeId ? [storeId] : getMyStoreIds();
  const applyFilter = (q) => storeIds ? q.in('"StoreID"', storeIds) : q;
  // Local-day boundaries, so late-night sales aren't pushed onto the wrong UTC day
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
  const todayStr = dayStart.toISOString();
  const tomorrowStr = dayEnd.toISOString();

  const [{ data: paidOrders, error: oe }, { data: services, error: se }] = await Promise.all([
    applyFilter(supabase.from("orders").select('"ID","Currency"').neq('"Status"', "Returned").gte('"OrderDate"', todayStr).lt('"OrderDate"', tomorrowStr)),
    applyFilter(supabase.from("client_service").select('"Price","Cost","Currency","CostCurrency"').eq('"Status"', "paid").gte('"CreatedAt"', todayStr).lt('"CreatedAt"', tomorrowStr)),
  ]);
  if (oe) throw new Error(oe.message);
  if (se) throw new Error(se.message);

  let totalCostEur = 0, totalCostAll = 0, revenueEur = 0, revenueAll = 0;

  if (paidOrders?.length) {
    const ids = paidOrders.map((o) => o.ID);
    const { data: items, error: ie } = await supabase
      .from("order_item")
      .select('"OrderID","Price","CostPrice","CostCurrency"')
      .in('"OrderID"', ids);
    if (ie) throw new Error(ie.message);

    const currencyByOrder = {};
    for (const o of paidOrders) currencyByOrder[o.ID] = o.Currency;

    for (const item of items ?? []) {
      const cost = parseFloat(item.CostPrice) || 0;
      if ((item.CostCurrency || 'EUR') === 'ALL') totalCostAll += cost;
      else totalCostEur += cost;
      const sale = parseFloat(item.Price) || 0;
      if (currencyByOrder[item.OrderID] === "EUR") revenueEur += sale;
      else revenueAll += sale;
    }
  }

  for (const svc of services ?? []) {
    const price = parseFloat(svc.Price) || 0;
    const cost  = parseFloat(svc.Cost)  || 0;
    if (svc.Currency     === "ALL") revenueAll  += price; else revenueEur  += price;
    if (svc.CostCurrency === "ALL") totalCostAll += cost;  else totalCostEur += cost;
  }

  return { totalCostEur, totalCostAll, revenueEur, revenueAll };
}

// Every non-returned order line from the last `months` months, flattened with its
// order's store/currency/date, so callers can bucket profit by store and period.
export async function getOrderLinesForProfit(months = 6) {
  const storeIds = getMyStoreIds();
  const since = new Date();
  since.setMonth(since.getMonth() - months + 1, 1);
  since.setHours(0, 0, 0, 0);

  const orders = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from("orders").select('"ID","StoreID","Currency","OrderDate"')
      .neq('"Status"', "Returned").gte('"OrderDate"', since.toISOString())
      .order('"ID"').range(from, from + 999);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    orders.push(...data);
    if (data.length < 1000) break;
  }

  const byId = Object.fromEntries(orders.map((o) => [o.ID, o]));
  const ids = orders.map((o) => o.ID);
  const lines = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from("order_item")
      .select('"OrderID","Price","CostPrice","CostCurrency"')
      .in('"OrderID"', ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const it of data) {
      const o = byId[it.OrderID];
      lines.push({ ...it, StoreID: o.StoreID, OrderCurrency: o.Currency, OrderDate: o.OrderDate });
    }
  }
  return lines;
}

// ─── ANALYTICS ────────────────────────────────────────────────────────────────

export async function getDailySales() {
  const storeIds = getMyStoreIds();
  let q = supabase.from("sales_turns").select('"OpenedAt","Balance","ALL_Balance"');
  if (storeIds) q = q.in('"StoreID"', storeIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const byDay = {};
  for (const t of data) {
    const day = t.OpenedAt?.slice(0, 10);
    if (!day) continue;
    if (!byDay[day]) byDay[day] = { day, total_eur: 0, total_all: 0 };
    byDay[day].total_eur += parseFloat(t.Balance) || 0;
    byDay[day].total_all += parseFloat(t.ALL_Balance) || 0;
  }
  return Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day));
}

export async function getDailySalesByStore() {
  const myStoreIds = getMyStoreIds();
  let q = supabase.from("sales_turns").select('"OpenedAt","Balance","ALL_Balance","StoreID"');
  if (myStoreIds) q = q.in('"StoreID"', myStoreIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const byDayStore = {};
  const allDays = new Set();
  const allStoreIds = new Set();

  for (const t of data) {
    const day = t.OpenedAt?.slice(0, 10);
    if (!day || !t.StoreID) continue;
    allDays.add(day);
    allStoreIds.add(t.StoreID);
    if (!byDayStore[day]) byDayStore[day] = {};
    if (!byDayStore[day][t.StoreID]) byDayStore[day][t.StoreID] = { eur: 0, all: 0 };
    byDayStore[day][t.StoreID].eur += parseFloat(t.Balance) || 0;
    byDayStore[day][t.StoreID].all += parseFloat(t.ALL_Balance) || 0;
  }

  const days = [...allDays].sort();
  const storeIds = [...allStoreIds];
  const eurByStore = {};
  const allByStore = {};
  for (const sid of storeIds) {
    eurByStore[sid] = days.map((d) => byDayStore[d]?.[sid]?.eur ?? 0);
    allByStore[sid] = days.map((d) => byDayStore[d]?.[sid]?.all ?? 0);
  }

  return { days, storeIds, eurByStore, allByStore };
}

export async function getWeeklySales() {
  const storeIds = getMyStoreIds();
  let q = supabase.from("sales_turns").select('"OpenedAt","Balance","ALL_Balance"');
  if (storeIds) q = q.in('"StoreID"', storeIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const byWeek = {};
  for (const t of data) {
    if (!t.OpenedAt) continue;
    const [yr, mo, dy] = t.OpenedAt.slice(0, 10).split("-").map(Number);
    const d = new Date(yr, mo - 1, dy);
    const jan4 = new Date(yr, 0, 4);
    const weekNum = Math.ceil(((d - jan4) / 86400000 + jan4.getDay() + 1) / 7);
    const key = `${yr}${String(weekNum).padStart(2, "0")}`;
    if (!byWeek[key]) byWeek[key] = { week: parseInt(key), total_eur: 0, total_all: 0 };
    byWeek[key].total_eur += parseFloat(t.Balance) || 0;
    byWeek[key].total_all += parseFloat(t.ALL_Balance) || 0;
  }
  return Object.values(byWeek).sort((a, b) => a.week - b.week);
}

// ─── EXPENSES ─────────────────────────────────────────────────────────────────

export async function getExpenses() {
  const storeIds = getMyStoreIds();
  return fetchAllPages((from, to) => {
    let q = supabase
      .from("expenses")
      .select('*, stores("StoreName"), users("Name")')
      .order('"Date"', { ascending: false })
      .range(from, to);
    if (storeIds) q = q.in('"StoreID"', storeIds);
    return q;
  });
}

export async function addExpense({ category, description, amount, currency, storeId }) {
  const addedBy = parseInt(localStorage.getItem("ID"));
  const { data, error } = await supabase.rpc("add_expense", {
    p_category:    category,
    p_description: description || "",
    p_amount:      parseFloat(amount),
    p_currency:    currency,
    p_store_id:    parseInt(storeId),
    p_added_by:    addedBy,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  logAudit("add_expense", "expenses", null, { category, amount });
  return data;
}

// ─── SERVICE ──────────────────────────────────────────────────────────────────

export async function getServiceItems(storeId) {
  let query = supabase
    .from("service")
    .select("*")
    .eq('"Status"', "at_service")
    .order('"SentDate"', { ascending: false });
  if (storeId) query = query.eq('"StoreID"', storeId);
  return throwOnError(await query);
}

export async function searchProductByIMEI(imei, storeId) {
  const term = String(imei).replace(/\s+/g, "");
  let query = supabase
    .from("products")
    .select("*")
    .ilike('"IMEI"', `%${term}%`)
    .limit(20);
  if (storeId) query = query.eq('"StoreID"', storeId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export async function sendToService({ productId, reason, sentBy }) {
  // Fetch full product details
  const product = throwOnError(
    await supabase.from("products").select("*").eq('"ID"', productId).single()
  );

  // Insert into service table
  const serviceRecord = throwOnError(
    await supabase
      .from("service")
      .insert({
        ProductID:   product.ID,
        ProductName: product.Name,
        IMEI:        product.IMEI,
        Color:       product.Color,
        Storage:     product.Storage,
        Price:       product.Price,
        SalePrice:   product.SalePrice,
        Currency:    product.Currency,
        StoreID:     product.StoreID,
        SupplierID:  product.SupplierID,
        SentDate:    new Date().toISOString(),
        SentBy:      sentBy,
        Reason:      reason,
        Status:      "at_service",
      })
      .select()
      .single()
  );

  // Remove from active stock
  const { error } = await supabase.from("products").delete().eq('"ID"', productId);
  if (error) throw new Error(error.message);

  return serviceRecord;
}

export async function returnFromService(serviceId) {
  // Fetch service record
  const record = throwOnError(
    await supabase.from("service").select("*").eq('"ID"', serviceId).single()
  );

  // Put product back in stock
  const { error: pe } = await supabase.from("products").insert({
    Name:       record.ProductName,
    IMEI:       record.IMEI,
    Color:      record.Color,
    Storage:    record.Storage,
    Price:      record.Price,
    SalePrice:  record.SalePrice,
    Currency:   record.Currency,
    StoreID:    record.StoreID,
    SupplierID: record.SupplierID,
  });
  if (pe) throw new Error(pe.message);

  // Mark service record as returned
  const { error: se } = await supabase
    .from("service")
    .update({ Status: "returned", ReturnDate: new Date().toISOString() })
    .eq('"ID"', serviceId);
  if (se) throw new Error(se.message);
}

// ─── CLIENT SERVICE ORDERS ────────────────────────────────────────────────────

export async function getClientServiceOrders(storeId) {
  let q = supabase.from("client_service").select("*").order('"CreatedAt"', { ascending: false });
  if (storeId) q = q.eq('"StoreID"', storeId);
  return throwOnError(await q);
}

export async function createClientServiceOrder({ clientName, deviceName, imei, problem, cost, costCurrency, price, currency, notes, storeId }) {
  const record = throwOnError(
    await supabase.from("client_service").insert({
      ClientName:   clientName,
      DeviceName:   deviceName,
      IMEI:         imei || null,
      Problem:      problem || null,
      Cost:         parseFloat(cost) || 0,
      CostCurrency: costCurrency || "EUR",
      Price:        parseFloat(price) || 0,
      Currency:     currency || "EUR",
      Notes:        notes || null,
      StoreID:      storeId,
      Status:       "pending",
      CreatedAt:    new Date().toISOString(),
    }).select().single()
  );
  logAudit("create_client_service", "client_service", record.ID, { clientName, deviceName });
  return record;
}

export async function updateClientServiceOrder(id, { clientName, deviceName, imei, problem, cost, costCurrency, price, currency, notes }) {
  // Snapshot the pre-edit price/currency/turn so a paid ticket's turn
  // balance can be reconciled if the price or currency changes below.
  const existing = throwOnError(
    await supabase.from("client_service").select('"Price","Currency","Status","TurnID"').eq('"ID"', id).single()
  );

  const record = throwOnError(
    await supabase.from("client_service").update({
      ClientName:   clientName,
      DeviceName:   deviceName,
      IMEI:         imei || null,
      Problem:      problem || null,
      Cost:         parseFloat(cost) || 0,
      CostCurrency: costCurrency || "EUR",
      Price:        parseFloat(price) || 0,
      Currency:     currency || "EUR",
      Notes:        notes || null,
    }).eq('"ID"', id).select().single()
  );

  // Already paid and counted toward a turn's balance — move the old amount
  // out of its currency bucket and the new amount into its currency bucket
  // (handles both a plain price change and a currency change).
  if (existing.Status === "paid" && existing.TurnID) {
    const oldPrice = parseFloat(existing.Price) || 0;
    const newPrice = parseFloat(record.Price) || 0;
    const oldCurrency = existing.Currency;
    const newCurrency = record.Currency;
    if (oldPrice !== newPrice || oldCurrency !== newCurrency) {
      const turn = throwOnError(
        await supabase.from("sales_turns").select('"Balance","ALL_Balance"').eq('"TurnID"', existing.TurnID).single()
      );
      let balance = parseFloat(turn.Balance) || 0;
      let allBalance = parseFloat(turn.ALL_Balance) || 0;
      if (oldCurrency === "EUR") balance -= oldPrice; else allBalance -= oldPrice;
      if (newCurrency === "EUR") balance += newPrice; else allBalance += newPrice;
      const { error } = await supabase.from("sales_turns").update({
        Balance:     balance.toFixed(2),
        ALL_Balance: allBalance.toFixed(2),
      }).eq('"TurnID"', existing.TurnID);
      if (error) throw new Error(error.message);
    }
  }

  logAudit("update_client_service", "client_service", id, { clientName, deviceName, price, oldPrice: existing.Price, oldCurrency: existing.Currency });
  return record;
}

export async function updateClientServiceStatus(id, status) {
  return throwOnError(
    await supabase.from("client_service").update({ Status: status }).eq('"ID"', id).select().single()
  );
}

export async function payClientServiceOrder(id, turnId) {
  const record = throwOnError(
    await supabase.from("client_service").select("*").eq('"ID"', id).single()
  );

  throwOnError(
    await supabase.from("client_service").update({
      Status:  "paid",
      TurnID:  turnId ? parseInt(turnId) : null,
      PaidAt:  new Date().toISOString(),
    }).eq('"ID"', id)
  );

  if (turnId) {
    const turn = throwOnError(
      await supabase.from("sales_turns").select('"Balance","ALL_Balance"').eq('"TurnID"', turnId).single()
    );
    const price = parseFloat(record.Price) || 0;
    const isEur = record.Currency === "EUR";
    const { error } = await supabase.from("sales_turns").update({
      Balance:     isEur  ? (parseFloat(turn.Balance     || 0) + price).toFixed(2) : turn.Balance,
      ALL_Balance: !isEur ? (parseFloat(turn.ALL_Balance || 0) + price).toFixed(2) : turn.ALL_Balance,
    }).eq('"TurnID"', turnId);
    if (error) throw new Error(error.message);
  }

  logAudit("pay_client_service", "client_service", id, { turnId, price: record.Price });
}

export async function getTurnClientServices(turnId) {
  return throwOnError(
    await supabase.from("client_service").select("*").eq('"TurnID"', turnId)
  );
}

export async function deleteClientServiceOrder(id) {
  const { error } = await supabase.from("client_service").delete().eq('"ID"', id);
  if (error) throw new Error(error.message);
}

// ─── PHONE MODELS ─────────────────────────────────────────────────────────────

export async function getStoresList() {
  const businessId = getMyBusinessId();
  let q = supabase.from("stores").select('"StoreID","StoreName"').order('"StoreID"');
  if (businessId) q = q.eq('"BusinessID"', businessId);
  return throwOnError(await q);
}

export async function getPhoneModels() {
  return throwOnError(
    await supabase.from("phone_models").select("*").order('"id"')
  );
}

export async function addPhoneModel({ brand, model_name }) {
  return throwOnError(
    await supabase
      .from("phone_models")
      .insert({ brand, model_name })
      .select()
      .single()
  );
}

export async function getAccessoryModels() {
  return throwOnError(
    await supabase.from("accessory_models").select("*").order("category").order("name")
  );
}

export async function addAccessoryModel({ category, name }) {
  return throwOnError(
    await supabase
      .from("accessory_models")
      .insert({ category, name })
      .select()
      .single()
  );
}

// ─── CLIENT-SIDE EXCEL EXPORTS ────────────────────────────────────────────────

function buildSuppliesGroupedExcel(supplies, filename) {
  const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);

  const phoneHeaders = ["Furnizimi #", "Furnitori", "Data", "Modeli", "Kapaciteti", "Sasia", "Çmimi/njësi", "Total", "Monedha"];
  const accHeaders   = ["Furnizimi #", "Furnitori", "Data", "Emri", "Ngjyra", "Sasia", "Çmimi/njësi", "Total", "Monedha"];

  const phoneRows = [];
  const accRows   = [];
  let totalALL = 0, totalEUR = 0;

  for (const s of supplies) {
    const products = s.supply_products ?? [];
    const date = s.Date ? new Date(s.Date).toLocaleDateString("en-GB", { timeZone: "Europe/Rome" }) : "";
    const cur = s.SupplyCurrency || "EUR";
    if (cur === "ALL") totalALL += parseFloat(s.SupplyValue) || 0;
    else totalEUR += parseFloat(s.SupplyValue) || 0;

    const phones = products.filter(isPhone);
    const accessories = products.filter((p) => !isPhone(p));

    // Group phones by Name + Storage
    const phoneGroups = {};
    for (const p of phones) {
      const key = `${p.Name}||${p.Storage || ""}`;
      if (!phoneGroups[key]) phoneGroups[key] = { name: p.Name, storage: p.Storage || "", price: parseFloat(p.Price || 0), items: 0 };
      phoneGroups[key].items++;
    }
    for (const g of Object.values(phoneGroups).sort((a, b) => a.name.localeCompare(b.name))) {
      phoneRows.push([s.ID, s.SupplierName, date, g.name, g.storage, g.items, g.price, +(g.price * g.items).toFixed(2), cur]);
    }

    // Group accessories by Name + Color
    const accGroups = {};
    for (const p of accessories) {
      const key = `${p.Name}||${p.Color || ""}`;
      if (!accGroups[key]) accGroups[key] = { name: p.Name, color: p.Color || "", price: parseFloat(p.Price || 0), items: 0 };
      accGroups[key].items++;
    }
    for (const g of Object.values(accGroups).sort((a, b) => a.name.localeCompare(b.name))) {
      accRows.push([s.ID, s.SupplierName, date, g.name, g.color, g.items, g.price, +(g.price * g.items).toFixed(2), cur]);
    }
  }

  // Totals
  phoneRows.push([], ["TOTAL ALL", Math.round(totalALL), "", "", "", "", "", "", "ALL"]);
  if (totalEUR > 0) phoneRows.push(["TOTAL EUR", +totalEUR.toFixed(2), "", "", "", "", "", "", "EUR"]);
  accRows.push([], ["TOTAL ALL", Math.round(totalALL), "", "", "", "", "", "", "ALL"]);
  if (totalEUR > 0) accRows.push(["TOTAL EUR", +totalEUR.toFixed(2), "", "", "", "", "", "", "EUR"]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([phoneHeaders, ...phoneRows]), "Telefona");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([accHeaders,   ...accRows]),   "Aksesorë");
  downloadWorkbook(wb, filename);
}

export async function downloadPaidSuppliesExcel() {
  const { data: rows, error } = await supabase
    .from("supply")
    .select('*, supply_products("Name","Price","Currency","Color","Storage","IMEI","Type")')
    .eq('"SupplyStat"', "Paid")
    .order('"ID"');
  if (error) throw new Error(error.message);
  buildSuppliesGroupedExcel(rows, "paid_supplies.xlsx");
}

export async function downloadUnpaidSuppliesExcel() {
  const { data: rows, error } = await supabase
    .from("supply")
    .select('*, supply_products("Name","Price","Currency","Color","Storage","IMEI","Type")')
    .eq('"SupplyStat"', "unpaid")
    .order('"ID"');
  if (error) throw new Error(error.message);
  buildSuppliesGroupedExcel(rows, "unpaid_supplies.xlsx");
}

export async function downloadStockExcel(onlyStoreId) {
  const storeId = localStorage.getItem("StoreID") || onlyStoreId;
  let q = supabase.from("products").select('*, stores("StoreName"), supply("SupplierName")').order('"Name"');
  if (storeId) q = q.eq('"StoreID"', storeId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
  const phones      = data.filter(isPhone);
  const accessories = data.filter((p) => !isPhone(p));

  // Group phones by Name + Storage
  const groups = {};
  for (const p of phones) {
    const key = `${p.Name}||${p.Storage || ""}`;
    if (!groups[key]) groups[key] = { Name: p.Name, Storage: p.Storage || "", items: [] };
    groups[key].items.push(p);
  }

  const phoneHeaders = ["Modeli", "Kapaciteti", "Sasia", "Ngjyrat", "Çmimi Shitje", "Monedha", "Dyqani"];
  const phoneRows = Object.values(groups)
    .sort((a, b) => a.Name.localeCompare(b.Name) || a.Storage.localeCompare(b.Storage))
    .map((g) => {
      const colors   = [...new Set(g.items.map((p) => p.Color).filter(Boolean))].join(", ");
      const stores   = [...new Set(g.items.map((p) => p.stores?.StoreName).filter(Boolean))].join(", ");
      const sale     = g.items[0]?.SalePrice || g.items[0]?.Price || 0;
      const currency = g.items[0]?.Currency || "EUR";
      return [g.Name, g.Storage, g.items.length, colors, sale, currency, stores];
    });
  phoneRows.push(["", "", "", "", "", "", ""]);
  phoneRows.push(["TOTAL TELEFONA", "", phones.length, "", "", "", ""]);

  // Group accessories by Name + Color
  const accGroups = {};
  for (const p of accessories) {
    const key = `${p.Name}||${p.Color || ""}`;
    if (!accGroups[key]) accGroups[key] = { Name: p.Name, Color: p.Color || "", items: [] };
    accGroups[key].items.push(p);
  }

  const accHeaders = ["Emri", "Ngjyra", "Sasia", "Çmimi Shitje", "Monedha", "Dyqani"];
  const accRows = Object.values(accGroups)
    .sort((a, b) => a.Name.localeCompare(b.Name) || a.Color.localeCompare(b.Color))
    .map((g) => {
      const stores   = [...new Set(g.items.map((p) => p.stores?.StoreName).filter(Boolean))].join(", ");
      const sale     = g.items[0]?.SalePrice || g.items[0]?.Price || 0;
      const currency = g.items[0]?.Currency || "EUR";
      return [g.Name, g.Color, g.items.length, sale, currency, stores];
    });
  accRows.push(["", "", "", "", "", ""]);
  accRows.push(["TOTAL AKSESORË", "", accessories.length, "", "", ""]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([phoneHeaders, ...phoneRows]), "Telefona");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([accHeaders,   ...accRows]),   "Aksesorë");
  downloadWorkbook(wb, "stock.xlsx");
}

export async function downloadStoreReport(reportType, storeId) {
  if (reportType === "paid_orders") {
    const { data, error } = await supabase
      .from("orders")
      .select('"ID","ClientName","AmountPaid","Currency"')
      .eq('"StoreID"', storeId)
      .eq('"Status"', "Paid");
    if (error) throw new Error(error.message);

    const rows = data.map((o) => [o.ID, o.ClientName, o.AmountPaid, o.Currency]);
    const allTotal = data.filter((o) => o.Currency === "ALL").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
    const eurTotal = data.filter((o) => o.Currency === "EUR").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
    rows.push(["TOTAL ALL", allTotal, "", ""]);
    rows.push(["TOTAL EUR", eurTotal, "", ""]);

    const wb = buildWorkbook(["ID", "ClientName", "AmountPaid", "Currency"], rows, "Paid Orders");
    downloadWorkbook(wb, `paid_orders_store_${storeId}.xlsx`);

  } else if (reportType === "paid_supplies") {
    const { data, error } = await supabase
      .from("supply")
      .select('"ID","SupplierName","Date","SupplyCurrency","SupplyValue"')
      .eq('"StoreID"', storeId)
      .eq('"SupplyStat"', "Paid");
    if (error) throw new Error(error.message);

    const rows = data.map((s) => [s.ID, s.SupplierName, s.Date, s.SupplyCurrency, s.SupplyValue]);
    const allTotal = data.filter((s) => s.SupplyCurrency === "ALL").reduce((a, s) => a + (parseFloat(s.SupplyValue) || 0), 0);
    const eurTotal = data.filter((s) => s.SupplyCurrency === "EUR").reduce((a, s) => a + (parseFloat(s.SupplyValue) || 0), 0);
    rows.push(["TOTAL ALL", allTotal, "", "", ""]);
    rows.push(["TOTAL EUR", eurTotal, "", "", ""]);

    const wb = buildWorkbook(["SupplyID", "SupplierName", "Date", "Currency", "AmountPaid"], rows, "Paid Supplies");
    downloadWorkbook(wb, `paid_supplies_store_${storeId}.xlsx`);

  } else if (reportType === "balance") {
    const [
      { data: ordersAll }, { data: ordersEUR },
      { data: suppAll },   { data: suppEUR },
      { data: expAll },    { data: expEUR },
    ] = await Promise.all([
      supabase.from("orders").select('"AmountPaid"').eq('"StoreID"', storeId).eq('"Status"', "Paid").eq('"Currency"', "ALL"),
      supabase.from("orders").select('"AmountPaid"').eq('"StoreID"', storeId).eq('"Status"', "Paid").eq('"Currency"', "EUR"),
      supabase.from("supply").select('"SupplyValue"').eq('"StoreID"', storeId).eq('"SupplyStat"', "Paid").eq('"SupplyCurrency"', "ALL"),
      supabase.from("supply").select('"SupplyValue"').eq('"StoreID"', storeId).eq('"SupplyStat"', "Paid").eq('"SupplyCurrency"', "EUR"),
      supabase.from("expenses").select('"Amount"').eq('"StoreID"', storeId).eq('"Currency"', "ALL"),
      supabase.from("expenses").select('"Amount"').eq('"StoreID"', storeId).eq('"Currency"', "EUR"),
    ]);

    const toTotal = (arr, field) => (arr ?? []).reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
    const totalOrdersAll   = toTotal(ordersAll, "AmountPaid");
    const totalOrdersEUR   = toTotal(ordersEUR, "AmountPaid");
    const totalSuppliesAll = toTotal(suppAll, "SupplyValue");
    const totalSuppliesEUR = toTotal(suppEUR, "SupplyValue");
    const totalExpensesAll = toTotal(expAll, "Amount");
    const totalExpensesEUR = toTotal(expEUR, "Amount");

    const rows = [[
      storeId,
      totalOrdersAll, totalSuppliesAll, totalExpensesAll,
      (totalOrdersAll - totalSuppliesAll - totalExpensesAll).toFixed(2),
      totalOrdersEUR, totalSuppliesEUR, totalExpensesEUR,
      (totalOrdersEUR - totalSuppliesEUR - totalExpensesEUR).toFixed(2),
    ]];

    const wb = buildWorkbook(
      [
        "StoreID",
        "TotalPaidOrders(ALL)", "TotalPaidSupplies(ALL)", "TotalExpenses(ALL)", "Balance(ALL)",
        "TotalPaidOrders(EUR)", "TotalPaidSupplies(EUR)", "TotalExpenses(EUR)", "Balance(EUR)",
      ],
      rows, "Balance"
    );
    downloadWorkbook(wb, `balance_store_${storeId}.xlsx`);
  } else {
    throw new Error("Invalid report type");
  }
}

// ─── BONUSES ──────────────────────────────────────────────────────────────────

// Flat bonus label for staff-recorded online orders; kept out of the
// per-turn accessory bonus progression (see getTurnBonusCount).
export const ONLINE_BONUS_LABEL = "Porosi online";

export async function createBonuses(bonusList) {
  return throwOnError(await supabase.from("bonuses").insert(bonusList).select());
}

export async function getTurnBonusCount(turnId) {
  const { data: orders, error: oe } = await supabase
    .from("orders")
    .select('"ID"')
    .eq('"TurnID"', turnId);
  if (oe || !orders?.length) return 0;
  const ids = orders.map((o) => o.ID);
  const { count, error: be } = await supabase
    .from("bonuses")
    .select("*", { count: "exact", head: true })
    .in('"OrderID"', ids)
    .neq('"ProductName"', ONLINE_BONUS_LABEL);
  return be ? 0 : (count ?? 0);
}

export async function getBonuses(agentId) {
  const storeIds = getMyStoreIds();
  return fetchAllPages((from, to) => {
    let query = supabase
      .from("bonuses")
      .select("*")
      .order('"ID"', { ascending: false })
      .range(from, to);
    if (agentId) query = query.eq('"AgentID"', agentId);
    if (!agentId && storeIds) query = query.in('"StoreID"', storeIds);
    return query;
  });
}

export async function payBonus(bonusId, storeId) {
  const { data: bonus, error: be } = await supabase
    .from("bonuses").select("*").eq('"ID"', bonusId).single();
  if (be) throw new Error(be.message);

  const { error: ue } = await supabase
    .from("bonuses")
    .update({ Status: "Paid", PaidAt: new Date().toISOString() })
    .eq('"ID"', bonusId);
  if (ue) throw new Error(ue.message);

  await addExpense({
    category: "Bonus",
    description: `Bonus - Porosi #${bonus.OrderID} - ${bonus.ProductName}`,
    amount: bonus.BonusAmount,
    currency: bonus.BonusCurrency,
    storeId: storeId || bonus.StoreID,
  });
}

// ─── CHAINS (superadmin) ──────────────────────────────────────────────────────

export async function getChains() {
  return throwOnError(
    await supabase.from("chains").select("*").order('"ChainID"')
  );
}

export async function addChain({ chainName }) {
  return throwOnError(
    await supabase
      .from("chains")
      .insert({ ChainName: chainName, CreatedAt: new Date().toISOString() })
      .select()
      .single()
  );
}

export async function deleteChain(chainId) {
  const { error } = await supabase.from("chains").delete().eq('"ChainID"', chainId);
  if (error) throw new Error(error.message);
}

// ─── BUSINESSES (superadmin) ──────────────────────────────────────────────────

export async function getBusinesses() {
  return throwOnError(
    await supabase
      .from("businesses")
      .select('*, chains("ChainName")')
      .order('"BusinessID"')
  );
}

export async function addBusiness({ businessName, chainId }) {
  return throwOnError(
    await supabase
      .from("businesses")
      .insert({
        BusinessName: businessName,
        ChainID: chainId ? parseInt(chainId) : null,
        CreatedAt: new Date().toISOString(),
      })
      .select()
      .single()
  );
}

export async function deleteBusiness(businessId) {
  const { error } = await supabase.from("businesses").delete().eq('"BusinessID"', businessId);
  if (error) throw new Error(error.message);
}

export async function getBusinessStores(businessId) {
  return throwOnError(
    await supabase.from("stores").select("*").eq('"BusinessID"', businessId).order('"StoreID"')
  );
}

export async function getBusinessUsers(businessId) {
  const { data, error } = await supabase
    .from("users")
    .select('*, stores("StoreName")')
    .eq('"BusinessID"', businessId)
    .order('"ID"');
  if (error) throw new Error(error.message);
  return data.map(({ stores: s, ...u }) => ({
    ...u,
    StoreName: s?.StoreName ?? null,
  }));
}

// ─── WORKER SCHEDULE ────────────────────────────────────────────────────────
// Weekly recurring off-day pattern per worker (worker_weekly_pattern),
// per-date overrides that take precedence over it (schedule_overrides),
// and worker-submitted change requests an admin approves/rejects
// (schedule_requests — approving one upserts a schedule_overrides row).

// One row per worker in the same business, with their weekly pattern
// already attached (null when a worker has no pattern set yet).
export async function getWorkersWithPattern() {
  const users = await getUsers();
  const workers = users.filter((u) => u.Role?.toLowerCase() !== "superadmin");
  if (workers.length === 0) return [];
  const { data, error } = await supabase
    .from("worker_weekly_pattern")
    .select('"UserID","OffWeekdays"')
    .in('"UserID"', workers.map((w) => w.ID));
  if (error) throw new Error(error.message);
  const patternByUser = Object.fromEntries((data ?? []).map((p) => [p.UserID, p.OffWeekdays ?? []]));
  return workers.map((w) => ({ ...w, OffWeekdays: patternByUser[w.ID] ?? [] }));
}

export async function getWeeklyPattern(userId) {
  const { data, error } = await supabase
    .from("worker_weekly_pattern")
    .select('"UserID","OffWeekdays"')
    .eq('"UserID"', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.OffWeekdays ?? [];
}

export async function setWeeklyPattern(userId, offWeekdays) {
  const { error } = await supabase
    .from("worker_weekly_pattern")
    .upsert({ UserID: userId, OffWeekdays: offWeekdays, UpdatedAt: new Date().toISOString() }, { onConflict: "UserID" });
  if (error) throw new Error(error.message);
  logAudit("update_weekly_pattern", "worker_weekly_pattern", userId, { offWeekdays });
}

// Per-date overrides for one worker within [fromDate, toDate] (inclusive, "YYYY-MM-DD").
export async function getScheduleOverrides(userId, fromDate, toDate) {
  return throwOnError(
    await supabase
      .from("schedule_overrides")
      .select("*")
      .eq('"UserID"', userId)
      .gte('"Date"', fromDate)
      .lte('"Date"', toDate)
  );
}

// Overrides for every worker passed, within range — used to render the
// admin's whole-business month view without one query per worker.
export async function getScheduleOverridesForUsers(userIds, fromDate, toDate) {
  if (!userIds || userIds.length === 0) return [];
  return throwOnError(
    await supabase
      .from("schedule_overrides")
      .select("*")
      .in('"UserID"', userIds)
      .gte('"Date"', fromDate)
      .lte('"Date"', toDate)
  );
}

export async function setScheduleOverride(userId, date, status, note) {
  const setBy = parseInt(localStorage.getItem("ID")) || null;
  const record = throwOnError(
    await supabase
      .from("schedule_overrides")
      .upsert(
        { UserID: userId, Date: date, Status: status, Note: note || null, SetBy: setBy, CreatedAt: new Date().toISOString() },
        { onConflict: "UserID,Date" }
      )
      .select()
      .single()
  );
  logAudit("set_schedule_override", "schedule_overrides", record.ID, { userId, date, status });
  return record;
}

export async function deleteScheduleOverride(id) {
  const { error } = await supabase.from("schedule_overrides").delete().eq('"ID"', id);
  if (error) throw new Error(error.message);
}

export async function getMyScheduleRequests(userId) {
  return throwOnError(
    await supabase
      .from("schedule_requests")
      .select("*")
      .eq('"UserID"', userId)
      .order('"CreatedAt"', { ascending: false })
  );
}

// All requests for workers in the given business (admin view). Pass
// userIds (from getWorkersWithPattern) since schedule_requests has no
// BusinessID column of its own.
export async function getScheduleRequestsForUsers(userIds) {
  if (!userIds || userIds.length === 0) return [];
  return throwOnError(
    await supabase
      .from("schedule_requests")
      .select("*")
      .in('"UserID"', userIds)
      .order('"CreatedAt"', { ascending: false })
  );
}

export async function createScheduleRequest(userId, date, requestedStatus, reason) {
  const record = throwOnError(
    await supabase
      .from("schedule_requests")
      .insert({ UserID: userId, Date: date, RequestedStatus: requestedStatus, Reason: reason || null, Status: "pending", CreatedAt: new Date().toISOString() })
      .select()
      .single()
  );
  logAudit("create_schedule_request", "schedule_requests", record.ID, { userId, date, requestedStatus });
  return record;
}

// decision: "approved" | "rejected". Approving upserts a schedule_overrides
// row for that worker/date so it immediately shows on their calendar.
export async function reviewScheduleRequest(requestId, decision) {
  const reviewerId = parseInt(localStorage.getItem("ID")) || null;
  const request = throwOnError(
    await supabase.from("schedule_requests").select("*").eq('"ID"', requestId).single()
  );

  const updated = throwOnError(
    await supabase
      .from("schedule_requests")
      .update({ Status: decision, ReviewedBy: reviewerId, ReviewedAt: new Date().toISOString() })
      .eq('"ID"', requestId)
      .select()
      .single()
  );

  if (decision === "approved") {
    await setScheduleOverride(request.UserID, request.Date, request.RequestedStatus, "Aprovuar nga kërkesa e punonjësit");
  }

  logAudit("review_schedule_request", "schedule_requests", requestId, { decision, userId: request.UserID, date: request.Date });
  return updated;
}

// ─── ONLINE ORDERS ──────────────────────────────────────────────────────────
// Orders submitted from the public website land in online_orders (inserted
// server-side by the website, not by this app) and stay separate from real
// stock-deducting orders until a staff member reviews and accepts one.

export async function getOnlineOrders() {
  return throwOnError(
    await supabase.from("online_orders").select("*").order('"CreatedAt"', { ascending: false })
  );
}

export async function getPendingOnlineOrdersCount() {
  const { count, error } = await supabase
    .from("online_orders")
    .select("*", { count: "exact", head: true })
    .eq('"Status"', "pending");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function acceptOnlineOrder(id, note) {
  const userId = parseInt(localStorage.getItem("ID")) || null;
  const record = throwOnError(
    await supabase.from("online_orders").update({
      Status:      "accepted",
      AcceptedBy:  userId,
      AcceptedAt:  new Date().toISOString(),
      Notes:       note || null,
    }).eq('"ID"', id).select().single()
  );
  logAudit("accept_online_order", "online_orders", id, { customer: record.CustomerName });
  return record;
}

export async function rejectOnlineOrder(id, note) {
  const userId = parseInt(localStorage.getItem("ID")) || null;
  const record = throwOnError(
    await supabase.from("online_orders").update({
      Status:      "rejected",
      AcceptedBy:  userId,
      AcceptedAt:  new Date().toISOString(),
      Notes:       note || null,
    }).eq('"ID"', id).select().single()
  );
  logAudit("reject_online_order", "online_orders", id, { customer: record.CustomerName, note });
  return record;
}

// Records an online order taken by staff inside the POS: it is saved already
// accepted and linked to the real (unpaid) order created alongside it, so it
// shows on both the Online Orders and Orders pages.
export async function createOnlineOrderRecord({ customerName, phone, items, total, currency, storeName, orderId, notes }) {
  const userId = parseInt(localStorage.getItem("ID")) || null;
  const record = throwOnError(
    await supabase.from("online_orders").insert({
      CustomerName: customerName,
      Phone:        phone || null,
      Items:        items,
      Total:        total,
      Currency:     currency,
      StoreName:    storeName || null,
      Status:       "accepted",
      Notes:        notes || null,
      AcceptedBy:   userId,
      AcceptedAt:   new Date().toISOString(),
      OrderID:      orderId,
    }).select().single()
  );
  logAudit("create_online_order", "online_orders", record.ID, { customer: customerName, orderId });
  return record;
}
