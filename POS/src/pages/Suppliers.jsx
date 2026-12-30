import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Add, Delete, Payment, Handshake, Savings,
} from "@mui/icons-material";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogTitle, IconButton, MenuItem,
  Snackbar, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead,
  TableRow, TextField, Tooltip, Typography,
} from "@mui/material";
import {
  getSuppliers, addSupplier, deleteSupplier,
  getSupplierSupplyRecords, paySupplyAmount, getStoresList,
  getSupplierAdvances, supplierCredit, giveSupplierAdvance, applySupplierAdvance, cancelSupplierAdvance,
} from "../services/api";
import { supabase } from "../lib/supabase";
import { fmtDateTime } from "../lib/date";
import PageHeader from "../components/PageHeader";

const fmt = (n) => Number(n ?? 0).toFixed(2);
const SYMBOL = { EUR: "€", ALL: "L" };
const emptyAdvance = { amount: "", currency: "EUR", storeId: "", note: "" };

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [supplyRecords, setSupplyRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: "", phone: "", email: "", notes: "" });
  const [adding, setAdding] = useState(false);

  const [payOpen, setPayOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [supplierRecords, setSupplierRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [payAmounts, setPayAmounts] = useState({});
  const [payingId, setPayingId] = useState(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [partialCurrency, setPartialCurrency] = useState("");
  const [payStoreId, setPayStoreId] = useState(""); // whose cash pays the part above the debt

  // Advances (paradhënie): money given to a supplier before goods arrive
  const [advances, setAdvances] = useState([]);
  const [stores, setStores] = useState([]);
  const [advanceSupplier, setAdvanceSupplier] = useState(null); // open dialog's supplier
  const [advanceForm, setAdvanceForm] = useState(emptyAdvance);
  const [advanceBusy, setAdvanceBusy] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(null);

  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const showSnack = (message, severity = "success") =>
    setSnackbar({ open: true, message, severity });

  const loadData = async () => {
    setLoading(true);
    try {
      const [sups, { data: allSupply }, advs, storeList] = await Promise.all([
        getSuppliers(),
        supabase.from("supply").select('"SupplierRefID","AmountDue","SupplyCurrency"').not('"SupplierRefID"', "is", null),
        getSupplierAdvances(),
        getStoresList(),
      ]);
      setAdvances(advs);
      setStores(storeList);
      setSuppliers(sups);
      setSupplyRecords(allSupply ?? []);
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const getBalance = (supplierId) => {
    const rows = supplyRecords.filter((r) => r.SupplierRefID === supplierId);
    const eurOwed = rows.filter((r) => r.SupplyCurrency === "EUR").reduce((s, r) => s + (r.AmountDue ?? 0), 0);
    const allOwed = rows.filter((r) => r.SupplyCurrency === "ALL").reduce((s, r) => s + (r.AmountDue ?? 0), 0);
    return { eurOwed, allOwed };
  };

  const totals = suppliers.reduce(
    (acc, s) => {
      const b = getBalance(s.SupplierID);
      acc.eur += b.eurOwed;
      acc.all += b.allOwed;
      const credit = supplierCredit(advances, s.SupplierID);
      acc.creditEur += credit.EUR;
      acc.creditAll += credit.ALL;
      return acc;
    },
    { eur: 0, all: 0, creditEur: 0, creditAll: 0 }
  );

  const handleAdd = useSubmitLock(async () => {
    if (!newSupplier.name.trim()) return;
    setAdding(true);
    try {
      await addSupplier(newSupplier);
      showSnack("Furnitori u shtua!");
      setAddOpen(false);
      setNewSupplier({ name: "", phone: "", email: "", notes: "" });
      await loadData();
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      setAdding(false);
    }
  });

  const handleDelete = useSubmitLock(async (id) => {
    try {
      await deleteSupplier(id);
      showSnack("Furnitori u fshi.");
      setDeleteConfirm(null);
      await loadData();
    } catch (e) {
      showSnack(e.message, "error");
    }
  });

  // The user's own store, or the only one there is; otherwise it must be chosen.
  const defaultStoreId = () => {
    const mine = stores.find((st) => String(st.StoreID) === localStorage.getItem("StoreID"));
    return (mine ?? (stores.length === 1 ? stores[0] : null))?.StoreID ?? "";
  };

  const handlePayOpen = async (supplier) => {
    setSelectedSupplier(supplier);
    setSupplierRecords([]);
    setPayStoreId(defaultStoreId());
    setPayAmounts({});
    setPartialAmount("");
    setPartialCurrency("");
    setPayOpen(true);
    setRecordsLoading(true);
    try {
      const records = await getSupplierSupplyRecords(supplier.SupplierID);
      setSupplierRecords(records.filter((r) => (r.AmountDue ?? 0) > 0));
    } catch (e) {
      // Without the debts, a payment would wrongly be taken as an advance
      setPayOpen(false);
      showSnack(e.message, "error");
    } finally {
      setRecordsLoading(false);
    }
  };

  const handlePay = useSubmitLock(async (record) => {
    const amount = parseFloat(payAmounts[record.ID] ?? 0);
    if (!amount || amount <= 0) return;
    setPayingId(record.ID);
    try {
      await paySupplyAmount(record.ID, record.StoreID, amount);
      showSnack("Pagesa u krye!");
      const updated = await getSupplierSupplyRecords(selectedSupplier.SupplierID);
      setSupplierRecords(updated.filter((r) => (r.AmountDue ?? 0) > 0));
      setPayAmounts((prev) => ({ ...prev, [record.ID]: "" }));
      await loadData();
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      setPayingId(null);
    }
  });

  const totalsByCurrency = supplierRecords.reduce((acc, r) => {
    const cur = r.SupplyCurrency || "";
    acc[cur] = (acc[cur] || 0) + (Number(r.AmountDue) || 0);
    return acc;
  }, {});

  const handlePayAll = useSubmitLock(async () => {
    if (!supplierRecords.length) return;
    setPayingId("all");
    try {
      for (const r of supplierRecords) {
        const due = Number(r.AmountDue) || 0;
        if (due > 0) await paySupplyAmount(r.ID, r.StoreID, due);
      }
      showSnack("Të gjitha borxhet u paguan!");
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      const updated = await getSupplierSupplyRecords(selectedSupplier.SupplierID);
      setSupplierRecords(updated.filter((r) => (r.AmountDue ?? 0) > 0));
      setPayAmounts({});
      await loadData();
      setPayingId(null);
    }
  });

  const currencies = Object.keys(totalsByCurrency);
  const activeCurrency = partialCurrency || currencies[0] || "EUR";
  const activeTotal = Math.round((totalsByCurrency[activeCurrency] || 0) * 100) / 100;
  const payTotal = Math.round((parseFloat(partialAmount) || 0) * 100) / 100;
  const payAsAdvance = Math.max(0, Math.round((payTotal - activeTotal) * 100) / 100);

  // Pays any amount to the supplier: the oldest debts are settled first, and
  // what is left above the debt is kept with the supplier as an advance.
  const handlePayPartial = useSubmitLock(async () => {
    if (payTotal <= 0 || (payAsAdvance > 0 && !payStoreId)) return;
    let remaining = payTotal;
    setPayingId("partial");
    try {
      const ordered = supplierRecords
        .filter((r) => (r.SupplyCurrency || "") === activeCurrency)
        .sort((a, b) => new Date(a.Date) - new Date(b.Date));
      for (const r of ordered) {
        if (remaining <= 0) break;
        const pay = Math.min(remaining, Number(r.AmountDue) || 0);
        if (pay > 0) {
          await paySupplyAmount(r.ID, r.StoreID, pay);
          remaining = Math.round((remaining - pay) * 100) / 100;
        }
      }
      if (remaining > 0) {
        await giveSupplierAdvance({
          supplierId: selectedSupplier.SupplierID,
          supplierName: selectedSupplier.Name,
          storeId: payStoreId,
          amount: remaining,
          currency: activeCurrency,
        });
      }
      showSnack(payAsAdvance > 0
        ? `Pagesa u krye! ${fmt(payAsAdvance)} ${activeCurrency} mbeten paradhënie te furnitori.`
        : "Pagesa u krye!");
      setPartialAmount("");
    } catch (e) {
      // Leave only the unpaid part, so trying again can't pay the rest twice
      setPartialAmount(String(remaining));
      setPartialCurrency(activeCurrency);
      showSnack(e.message, "error");
    } finally {
      const updated = await getSupplierSupplyRecords(selectedSupplier.SupplierID);
      setSupplierRecords(updated.filter((r) => (r.AmountDue ?? 0) > 0));
      setPayAmounts({});
      await loadData();
      setPayingId(null);
    }
  });

  // Currencies in which the supplier being paid has both a debt and an advance.
  const payCredit = supplierCredit(advances, selectedSupplier?.SupplierID);
  const usableCredit = currencies.filter((c) => payCredit[c] > 0);

  // Settles debts from the advance instead of cash, oldest supplies first.
  const handleUseAdvance = useSubmitLock(async (cur) => {
    setPayingId("advance");
    try {
      const ordered = supplierRecords
        .filter((r) => r.SupplyCurrency === cur)
        .sort((a, b) => new Date(a.Date) - new Date(b.Date));
      let used = 0;
      for (const r of ordered) {
        const applied = await applySupplierAdvance(r.ID);
        if (applied <= 0) break; // advance used up
        used += applied;
      }
      showSnack(`U përdorën ${fmt(used)} ${cur} nga paradhënia.`);
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      const updated = await getSupplierSupplyRecords(selectedSupplier.SupplierID);
      setSupplierRecords(updated.filter((r) => (r.AmountDue ?? 0) > 0));
      setPayAmounts({});
      await loadData();
      setPayingId(null);
    }
  });

  const handleAdvanceOpen = (supplier) => {
    setAdvanceForm({ ...emptyAdvance, storeId: defaultStoreId() });
    setAdvanceSupplier(supplier);
  };

  const advanceAmount = parseFloat(advanceForm.amount) || 0;
  const handleGiveAdvance = useSubmitLock(async () => {
    if (advanceAmount < 0.01 || !advanceForm.storeId) return;
    setAdvanceBusy(true);
    try {
      await giveSupplierAdvance({
        supplierId: advanceSupplier.SupplierID,
        supplierName: advanceSupplier.Name,
        storeId: advanceForm.storeId,
        amount: advanceAmount,
        currency: advanceForm.currency,
        note: advanceForm.note,
      });
      showSnack("Paradhënia u regjistrua!");
      setAdvanceSupplier(null);
      await loadData();
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      setAdvanceBusy(false);
    }
  });

  const handleCancelAdvance = useSubmitLock(async () => {
    setAdvanceBusy(true);
    try {
      await cancelSupplierAdvance(cancelConfirm);
      showSnack("Paradhënia u anulua, paratë u kthyen në arkë.");
      setCancelConfirm(null);
      setAdvanceSupplier(null);
      await loadData();
    } catch (e) {
      showSnack(e.message, "error");
    } finally {
      setAdvanceBusy(false);
    }
  });

  const openAdvances = advances.filter((a) => a.SupplierRefID === advanceSupplier?.SupplierID && a.Remaining > 0);
  const advanceDebt = advanceSupplier ? getBalance(advanceSupplier.SupplierID) : { eurOwed: 0, allOwed: 0 };
  const advanceDebtInCurrency = advanceForm.currency === "EUR" ? advanceDebt.eurOwed : advanceDebt.allOwed;
  const deleteCredit = supplierCredit(advances, deleteConfirm?.SupplierID);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Furnitorët"
        subtitle={`${suppliers.length} furnitor${suppliers.length !== 1 ? "ë" : ""} të regjistruar`}
        action={
          <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>
            Shto Furnitor
          </Button>
        }
      />

      {/* Summary cards */}
      <Box sx={{ display: "flex", gap: 2, mb: 3, flexWrap: "wrap" }}>
        <Card sx={{ flex: "1 1 160px" }}>
          <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              Borxh Total EUR
            </Typography>
            <Typography variant="h5" fontWeight={700} color={totals.eur > 0 ? "error.main" : "text.primary"}>
              {fmt(totals.eur)} €
            </Typography>
          </CardContent>
        </Card>
        <Card sx={{ flex: "1 1 160px" }}>
          <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              Borxh Total ALL
            </Typography>
            <Typography variant="h5" fontWeight={700} color={totals.all > 0 ? "error.main" : "text.primary"}>
              {fmt(totals.all)} L
            </Typography>
          </CardContent>
        </Card>
        <Card sx={{ flex: "1 1 160px" }}>
          <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              Paradhënie te furnitorët
            </Typography>
            <Typography variant="h5" fontWeight={700} color={totals.creditEur > 0 || totals.creditAll > 0 ? "info.main" : "text.primary"}>
              {fmt(totals.creditEur)} € · {fmt(totals.creditAll)} L
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {suppliers.length === 0 ? (
        <Box sx={{ textAlign: "center", py: 8 }}>
          <Handshake sx={{ fontSize: 48, color: "text.disabled", mb: 2 }} />
          <Typography color="text.secondary" fontWeight={600}>Nuk ka furnitorë të regjistruar</Typography>
          <Typography variant="body2" color="text.disabled" mt={0.5}>
            Shtoni furnitorët tuaj për të gjurmuar borxhet dhe pagesat.
          </Typography>
          <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)} sx={{ mt: 2 }}>
            Shto Furnitor
          </Button>
        </Box>
      ) : (
        <TableContainer component={Card}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Emri</TableCell>
                <TableCell>Telefon</TableCell>
                <TableCell>Email</TableCell>
                <TableCell align="right">Borxh EUR</TableCell>
                <TableCell align="right">Borxh ALL</TableCell>
                <TableCell align="right">Paradhënie</TableCell>
                <TableCell align="right">Veprimet</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {suppliers.map((s) => {
                const { eurOwed, allOwed } = getBalance(s.SupplierID);
                const hasDebt = eurOwed > 0 || allOwed > 0;
                const credit = Object.entries(supplierCredit(advances, s.SupplierID)).filter(([, v]) => v > 0);
                return (
                  <TableRow key={s.SupplierID}>
                    <TableCell>
                      <Typography fontWeight={600}>{s.Name}</Typography>
                      {s.Notes && (
                        <Typography variant="caption" color="text.secondary">{s.Notes}</Typography>
                      )}
                    </TableCell>
                    <TableCell>{s.Phone || "—"}</TableCell>
                    <TableCell>{s.Email || "—"}</TableCell>
                    <TableCell align="right">
                      {eurOwed > 0 ? (
                        <Chip label={`${fmt(eurOwed)} €`} size="small" color="warning" />
                      ) : (
                        <Typography variant="body2" color="text.disabled">—</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {allOwed > 0 ? (
                        <Chip label={`${fmt(allOwed)} L`} size="small" color="warning" />
                      ) : (
                        <Typography variant="body2" color="text.disabled">—</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {credit.length > 0 ? (
                        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 0.5, flexWrap: "wrap" }}>
                          {credit.map(([cur, v]) => (
                            <Chip key={cur} label={`${fmt(v)} ${SYMBOL[cur]}`} size="small" color="info" />
                          ))}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.disabled">—</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                        <Button size="small" variant="outlined" color="info" startIcon={<Savings />} onClick={() => handleAdvanceOpen(s)}>
                          Paradhënie
                        </Button>
                        <Button
                          size="small"
                          variant={hasDebt ? "contained" : "outlined"}
                          color={hasDebt ? "warning" : "inherit"}
                          startIcon={<Payment />}
                          onClick={() => handlePayOpen(s)}
                        >
                          Paguaj
                        </Button>
                        <Tooltip title="Fshi furnitorin">
                          <IconButton size="small" color="error" onClick={() => setDeleteConfirm(s)}>
                            <Delete fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Add Supplier Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnitor</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            <TextField
              label="Emri *"
              fullWidth
              value={newSupplier.name}
              onChange={(e) => setNewSupplier((p) => ({ ...p, name: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              autoFocus
            />
            <TextField
              label="Telefon"
              fullWidth
              value={newSupplier.phone}
              onChange={(e) => setNewSupplier((p) => ({ ...p, phone: e.target.value }))}
            />
            <TextField
              label="Email"
              fullWidth
              value={newSupplier.email}
              onChange={(e) => setNewSupplier((p) => ({ ...p, email: e.target.value }))}
            />
            <TextField
              label="Shënime"
              fullWidth
              multiline
              rows={2}
              value={newSupplier.notes}
              onChange={(e) => setNewSupplier((p) => ({ ...p, notes: e.target.value }))}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            onClick={handleAdd}
            disabled={!newSupplier.name.trim() || adding}
          >
            {adding ? <CircularProgress size={18} color="inherit" /> : "Shto"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Pay Dialog */}
      <Dialog open={payOpen} onClose={() => setPayOpen(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 600 }}>
          Pagesat — {selectedSupplier?.Name}
        </DialogTitle>
        <DialogContent>
          {!recordsLoading && usableCredit.map((cur) => (
            <Alert
              key={cur} severity="info" sx={{ mb: 2, alignItems: "center" }}
              action={
                <Button color="info" variant="contained" size="small" onClick={() => handleUseAdvance(cur)} disabled={payingId !== null}>
                  {payingId === "advance" ? <CircularProgress size={16} color="inherit" /> : "Përdor paradhënien"}
                </Button>
              }
            >
              Ky furnitor ka paradhënie <strong>{fmt(payCredit[cur])} {cur}</strong>. Përdoreni për borxhin pa nxjerrë para nga arka.
            </Alert>
          ))}
          {recordsLoading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress />
            </Box>
          ) : supplierRecords.length === 0 ? (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography color="text.secondary">Ky furnitor nuk ka borxhe të hapura.</Typography>
              {["EUR", "ALL"].filter((c) => payCredit[c] > 0).map((c) => (
                <Typography key={c} color="info.main" fontWeight={600}>Paradhënie: {fmt(payCredit[c])} {c}</Typography>
              ))}
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Data</TableCell>
                    <TableCell>Dyqani</TableCell>
                    <TableCell align="right">Vlera</TableCell>
                    <TableCell align="right">Paguar</TableCell>
                    <TableCell align="right">Mbetur</TableCell>
                    <TableCell>Monedha</TableCell>
                    <TableCell align="right">Paguaj</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {supplierRecords.map((r) => (
                    <TableRow key={r.ID}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.Date)}</TableCell>
                      <TableCell>{r.stores?.StoreName ?? r.StoreID}</TableCell>
                      <TableCell align="right">{fmt(r.SupplyValue)}</TableCell>
                      <TableCell align="right">{fmt(r.AmountPaid)}</TableCell>
                      <TableCell align="right">
                        <Chip label={fmt(r.AmountDue)} size="small" color="warning" />
                      </TableCell>
                      <TableCell>{r.SupplyCurrency}</TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", alignItems: "center" }}>
                          <TextField
                            size="small"
                            type="number"
                            placeholder={fmt(r.AmountDue)}
                            value={payAmounts[r.ID] ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              const due = Number(r.AmountDue) || 0;
                              setPayAmounts((p) => ({ ...p, [r.ID]: v !== "" && Number(v) > due ? String(due) : v }));
                            }}
                            sx={{ width: 100 }}
                            inputProps={{ min: 0, max: r.AmountDue }}
                          />
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => setPayAmounts((p) => ({ ...p, [r.ID]: String(r.AmountDue) }))}
                          >
                            Të gjitha
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            onClick={() => handlePay(r)}
                            disabled={payingId === r.ID || !payAmounts[r.ID] || parseFloat(payAmounts[r.ID]) <= 0}
                          >
                            {payingId === r.ID ? <CircularProgress size={16} color="inherit" /> : "Paguaj"}
                          </Button>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={4} sx={{ fontWeight: 700 }}>Totali i borxhit</TableCell>
                    <TableCell align="right" colSpan={2} sx={{ fontWeight: 700 }}>
                      {Object.entries(totalsByCurrency).map(([cur, v]) => `${fmt(v)} ${cur}`).join(" + ")}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        onClick={() => handlePayAll()}
                        disabled={payingId !== null}
                      >
                        {payingId === "all" ? <CircularProgress size={16} color="inherit" /> : "Paguaj të gjitha"}
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </TableContainer>
          )}

          {!recordsLoading && (
            <Box sx={{ mt: 2, p: 2, border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>Paguaj një shumë</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Mund të paguani edhe më shumë se borxhi: pjesa e tepërt mbetet paradhënie te furnitori.
              </Typography>
              <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
                <TextField
                  size="small" type="number" label="Shuma" value={partialAmount}
                  onChange={(e) => setPartialAmount(e.target.value)}
                  sx={{ flex: "1 1 120px" }} inputProps={{ min: 0, step: "0.01" }}
                />
                <TextField
                  select size="small" label="Monedha" value={activeCurrency}
                  onChange={(e) => setPartialCurrency(e.target.value)} sx={{ width: 100 }}
                >
                  {[...new Set(["EUR", "ALL", activeCurrency])].map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
                {payAsAdvance > 0 && (
                  <TextField
                    select size="small" label="Paradhënia nga arka e *" value={payStoreId}
                    onChange={(e) => setPayStoreId(e.target.value)} sx={{ flex: "1 1 200px" }}
                  >
                    {stores.map((st) => <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>)}
                  </TextField>
                )}
                <Button
                  variant="contained" onClick={() => handlePayPartial()}
                  disabled={payingId !== null || payTotal <= 0 || (payAsAdvance > 0 && !payStoreId)}
                >
                  {payingId === "partial" ? <CircularProgress size={20} color="inherit" /> : "Paguaj"}
                </Button>
              </Box>
              {payAsAdvance > 0 && (
                <Typography variant="body2" color="info.main" fontWeight={600} sx={{ mt: 1.5 }}>
                  {activeTotal > 0 && `${fmt(activeTotal)} ${activeCurrency} shlyejnë borxhin · `}
                  {fmt(payAsAdvance)} {activeCurrency} mbeten paradhënie
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPayOpen(false)} color="inherit">Mbyll</Button>
        </DialogActions>
      </Dialog>

      {/* Advance Dialog */}
      <Dialog open={!!advanceSupplier} onClose={() => !advanceBusy && setAdvanceSupplier(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Paradhënie — {advanceSupplier?.Name}</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              Paratë dalin nga arka tani dhe zbriten automatikisht nga furnizimet e ardhshme të këtij furnitori në të njëjtën monedhë.
            </Typography>
            {advanceDebtInCurrency > 0 && (
              <Alert severity="warning">
                Ky furnitor ka borxh {fmt(advanceDebtInCurrency)} {advanceForm.currency}. Për ta shlyer, përdorni butonin “Paguaj”.
              </Alert>
            )}
            <Box sx={{ display: "flex", gap: 2 }}>
              <TextField
                label="Shuma *" type="number" fullWidth autoFocus
                value={advanceForm.amount}
                onChange={(e) => setAdvanceForm((p) => ({ ...p, amount: e.target.value }))}
                inputProps={{ min: 0, step: "0.01" }}
              />
              <TextField
                select label="Monedha" value={advanceForm.currency} sx={{ width: 120 }}
                onChange={(e) => setAdvanceForm((p) => ({ ...p, currency: e.target.value }))}
              >
                {["EUR", "ALL"].map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Box>
            <TextField
              select label="Paguar nga arka e dyqanit *" fullWidth value={advanceForm.storeId}
              onChange={(e) => setAdvanceForm((p) => ({ ...p, storeId: e.target.value }))}
            >
              {stores.map((st) => <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>)}
            </TextField>
            <TextField
              label="Shënime" fullWidth value={advanceForm.note}
              onChange={(e) => setAdvanceForm((p) => ({ ...p, note: e.target.value }))}
            />
            {openAdvances.length > 0 && (
              <TableContainer>
                <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>Paradhënie të hapura</Typography>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Data</TableCell>
                      <TableCell>Dyqani</TableCell>
                      <TableCell align="right">Dhënë</TableCell>
                      <TableCell align="right">Mbetur</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openAdvances.map((a) => (
                      <TableRow key={a.AdvanceID}>
                        <TableCell>
                          {fmtDateTime(a.CreatedAt)}
                          {a.Note && <Typography variant="caption" color="text.secondary" display="block">{a.Note}</Typography>}
                        </TableCell>
                        <TableCell>{a.stores?.StoreName ?? "—"}</TableCell>
                        <TableCell align="right">{fmt(a.Amount)} {SYMBOL[a.Currency]}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{fmt(a.Remaining)} {SYMBOL[a.Currency]}</TableCell>
                        <TableCell align="right">
                          <Button size="small" color="error" onClick={() => setCancelConfirm(a)}>Anulo</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAdvanceSupplier(null)} color="inherit" disabled={advanceBusy}>Mbyll</Button>
          <Button variant="contained" onClick={() => handleGiveAdvance()} disabled={advanceBusy || advanceAmount < 0.01 || !advanceForm.storeId}>
            {advanceBusy ? <CircularProgress size={18} color="inherit" /> : "Jep paradhënien"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Cancel Advance Dialog */}
      <Dialog open={!!cancelConfirm} onClose={() => !advanceBusy && setCancelConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Anulo Paradhënien</DialogTitle>
        <DialogContent>
          <Typography>
            Pjesa e papërdorur, <strong>{fmt(cancelConfirm?.Remaining)} {cancelConfirm?.Currency}</strong>, kthehet
            në arkën e dyqanit {cancelConfirm?.stores?.StoreName}. Përdoreni kur shuma u shënua gabim ose furnitori i ktheu paratë.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setCancelConfirm(null)} color="inherit" disabled={advanceBusy}>Mbyll</Button>
          <Button variant="contained" color="error" onClick={() => handleCancelAdvance()} disabled={advanceBusy}>Anulo paradhënien</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Fshi Furnitorin</DialogTitle>
        <DialogContent>
          <Typography>
            A jeni të sigurt që dëshironi të fshini <strong>{deleteConfirm?.Name}</strong>?
            Furnizimet ekzistuese nuk do të preken.
          </Typography>
          {(deleteCredit.EUR > 0 || deleteCredit.ALL > 0) && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Ky furnitor ka ende paradhënie të papërdorur ({fmt(deleteCredit.EUR)} € · {fmt(deleteCredit.ALL)} L).
              Nëse e fshini, nuk mund ta përdorni më. Nëse ju ktheu paratë, anulojeni më parë paradhënien.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteConfirm(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" onClick={() => handleDelete(deleteConfirm?.SupplierID)}>
            Fshi
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3500}
        onClose={() => setSnackbar((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar((p) => ({ ...p, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
