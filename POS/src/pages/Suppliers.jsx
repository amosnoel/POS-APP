import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Add, Delete, Payment, Handshake,
} from "@mui/icons-material";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogTitle, IconButton, MenuItem,
  Snackbar, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead,
  TableRow, TextField, Tooltip, Typography,
} from "@mui/material";
import {
  getSuppliers, addSupplier, deleteSupplier,
  getSupplierSupplyRecords, paySupplyAmount,
} from "../services/api";
import { supabase } from "../lib/supabase";
import { fmtDateTime } from "../lib/date";
import PageHeader from "../components/PageHeader";

const fmt = (n) => Number(n ?? 0).toFixed(2);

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

  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const showSnack = (message, severity = "success") =>
    setSnackbar({ open: true, message, severity });

  const loadData = async () => {
    setLoading(true);
    try {
      const [sups, { data: allSupply }] = await Promise.all([
        getSuppliers(),
        supabase.from("supply").select('"SupplierRefID","AmountDue","SupplyCurrency"').not('"SupplierRefID"', "is", null),
      ]);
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
      return acc;
    },
    { eur: 0, all: 0 }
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

  const handlePayOpen = async (supplier) => {
    setSelectedSupplier(supplier);
    setPayAmounts({});
    setPartialAmount("");
    setPartialCurrency("");
    setPayOpen(true);
    setRecordsLoading(true);
    try {
      const records = await getSupplierSupplyRecords(supplier.SupplierID);
      setSupplierRecords(records.filter((r) => (r.AmountDue ?? 0) > 0));
    } catch (e) {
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
  const activeCurrency = currencies.includes(partialCurrency) ? partialCurrency : (currencies[0] ?? "");
  const activeTotal = totalsByCurrency[activeCurrency] || 0;

  // Pays a part of the whole debt, settling the oldest supplies first.
  const handlePayPartial = useSubmitLock(async () => {
    let remaining = Math.min(parseFloat(partialAmount) || 0, activeTotal);
    if (remaining <= 0) return;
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
      showSnack("Pagesa u krye!");
      setPartialAmount("");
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
                <TableCell align="right">Veprimet</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {suppliers.map((s) => {
                const { eurOwed, allOwed } = getBalance(s.SupplierID);
                const hasDebt = eurOwed > 0 || allOwed > 0;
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
                      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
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
          {recordsLoading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress />
            </Box>
          ) : supplierRecords.length === 0 ? (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography color="text.secondary">Ky furnitor nuk ka borxhe të hapura.</Typography>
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
                  <TableRow>
                    <TableCell colSpan={4} sx={{ fontWeight: 700 }}>Paguaj një pjesë të borxhit</TableCell>
                    <TableCell align="right" colSpan={3}>
                      <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", alignItems: "center" }}>
                        <TextField
                          size="small"
                          type="number"
                          placeholder="Shuma"
                          value={partialAmount}
                          onChange={(e) => {
                            const v = e.target.value;
                            setPartialAmount(v !== "" && Number(v) > activeTotal ? String(activeTotal) : v);
                          }}
                          sx={{ width: 110 }}
                          inputProps={{ min: 0, max: activeTotal }}
                        />
                        {currencies.length > 1 ? (
                          <TextField
                            select size="small" value={activeCurrency}
                            onChange={(e) => setPartialCurrency(e.target.value)}
                            sx={{ width: 90 }}
                          >
                            {currencies.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                          </TextField>
                        ) : (
                          <Typography variant="body2">{activeCurrency}</Typography>
                        )}
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => handlePayPartial()}
                          disabled={payingId !== null || !(parseFloat(partialAmount) > 0)}
                        >
                          {payingId === "partial" ? <CircularProgress size={16} color="inherit" /> : "Paguaj"}
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPayOpen(false)} color="inherit">Mbyll</Button>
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
