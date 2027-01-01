import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogTitle, Grid,
  IconButton, MenuItem, Snackbar, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Add, Delete, Build, Edit } from "@mui/icons-material";
import { fmtDateTime } from "../lib/date";
import {
  getClientServiceOrders, createClientServiceOrder,
  updateClientServiceStatus, updateClientServiceOrder, payClientServiceOrder,
  deleteClientServiceOrder, getStoreTurns, getOrOpenStoreTurn,
  getServiceParts, getEurToAllRate, FALLBACK_EUR_ALL_RATE,
} from "../services/api";
import PageHeader from "../components/PageHeader";

const CURRENCIES = ["ALL", "EUR"];

const STATUS_META = {
  pending:     { label: "Pritje",   color: "warning" },
  in_progress: { label: "Në punë",  color: "info"    },
  completed:   { label: "Gati",     color: "success" },
  paid:        { label: "Paguar",   color: "default" },
};

const FILTERS = [
  { value: "all",         label: "Të gjitha" },
  { value: "pending",     label: "Pritje"    },
  { value: "in_progress", label: "Në punë"   },
  { value: "completed",   label: "Gati"      },
  { value: "paid",        label: "Paguar"    },
];

const emptyForm = {
  clientName: "", deviceName: "", imei: "", problem: "",
  cost: "", costCurrency: "EUR", price: "", currency: "EUR", notes: "",
};

export default function ClientServicePage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const storeId = localStorage.getItem("StoreID");
  const turnId  = localStorage.getItem("Turn");

  const [orders,     setOrders]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [filter,     setFilter]     = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [form,       setForm]       = useState(emptyForm);
  const [saving,     setSaving]     = useState(false);
  const [payTarget,  setPayTarget]  = useState(null);
  const [paying,     setPaying]     = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget,   setEditTarget]   = useState(null);
  const [editForm,     setEditForm]     = useState(emptyForm);
  const [savingEdit,   setSavingEdit]   = useState(false);
  const [snackbar,   setSnackbar]   = useState({ open: false, message: "", severity: "success" });
  const [availableParts, setAvailableParts] = useState([]);
  const [selectedParts,  setSelectedParts]  = useState([]);
  const [partSelectorKey, setPartSelectorKey] = useState(0);
  const [eurRate, setEurRate] = useState(FALLBACK_EUR_ALL_RATE);

  const load = () =>
    getClientServiceOrders(isAdmin ? null : storeId)
      .then(setOrders)
      .catch(console.error)
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  useEffect(() => {
    getServiceParts(isAdmin ? null : storeId)
      .then((parts) => {
        const seen = new Set();
        setAvailableParts(parts.filter((p) => {
          const key = `${p.Name}||${p.Currency}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }));
      })
      .catch(console.error);
    getEurToAllRate().then(setEurRate).catch(console.error);
  }, []);

  const convertPrice = (price, from, to, rate) => {
    const val = parseFloat(price) || 0;
    if (from === to) return val;
    if (from === "EUR" && to === "ALL") return val * rate;
    if (from === "ALL" && to === "EUR") return val / rate;
    return val;
  };

  const computePartsCost = (parts, toCurrency, rate) =>
    parts.reduce((sum, p) => sum + convertPrice(p.Price, p.Currency, toCurrency, rate), 0);

  const addSelectedPart = (part) => {
    const newParts = [...selectedParts, part];
    setSelectedParts(newParts);
    setPartSelectorKey((k) => k + 1);
    const total = computePartsCost(newParts, form.costCurrency, eurRate);
    setForm((prev) => ({ ...prev, cost: total.toFixed(2) }));
  };

  const removeSelectedPart = (idx) => {
    const newParts = selectedParts.filter((_, i) => i !== idx);
    setSelectedParts(newParts);
    if (newParts.length === 0) {
      setForm((prev) => ({ ...prev, cost: "" }));
    } else {
      const total = computePartsCost(newParts, form.costCurrency, eurRate);
      setForm((prev) => ({ ...prev, cost: total.toFixed(2) }));
    }
  };

  // Recalculate cost whenever the currency changes and parts are selected
  useEffect(() => {
    if (selectedParts.length === 0) return;
    const total = computePartsCost(selectedParts, form.costCurrency, eurRate);
    setForm((prev) => ({ ...prev, cost: total.toFixed(2) }));
  }, [form.costCurrency]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (message, severity = "success") =>
    setSnackbar({ open: true, message, severity });

  const handleCreate = useSubmitLock(async () => {
    if (!form.clientName.trim() || !form.deviceName.trim()) return;
    setSaving(true);
    try {
      await createClientServiceOrder({ ...form, storeId });
      show("Shërbimi u shtua!");
      setCreateOpen(false);
      setForm(emptyForm);
      setSelectedParts([]);
      load();
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSaving(false);
    }
  });

  const openEdit = (o) => {
    setEditForm({
      clientName: o.ClientName || "", deviceName: o.DeviceName || "", imei: o.IMEI || "",
      problem: o.Problem || "", cost: o.Cost ?? "", costCurrency: o.CostCurrency || "EUR",
      price: o.Price ?? "", currency: o.Currency || "EUR", notes: o.Notes || "",
    });
    setEditTarget(o);
  };

  const handleEditSave = useSubmitLock(async () => {
    if (!editTarget || !editForm.clientName.trim() || !editForm.deviceName.trim()) return;
    setSavingEdit(true);
    try {
      const updated = await updateClientServiceOrder(editTarget.ID, editForm);
      setOrders((prev) => prev.map((o) => o.ID === updated.ID ? updated : o));
      show("Shërbimi u ndryshua!");
      setEditTarget(null);
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSavingEdit(false);
    }
  });

  const handleStatus = useSubmitLock(async (id, status) => {
    try {
      await updateClientServiceStatus(id, status);
      setOrders((prev) => prev.map((o) => o.ID === id ? { ...o, Status: status } : o));
    } catch (err) {
      show("Gabim: " + err.message, "error");
    }
  });

  const handlePay = useSubmitLock(async () => {
    if (!payTarget) return;
    setPaying(true);
    try {
      await payClientServiceOrder(payTarget.ID, turnId || null);
      show("Shërbimi u pagua!");
      setPayTarget(null);
      load();
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setPaying(false);
    }
  });

  const handleDelete = useSubmitLock(async () => {
    if (!deleteTarget) return;
    try {
      await deleteClientServiceOrder(deleteTarget.ID);
      show("U fshi.");
      setDeleteTarget(null);
      load();
    } catch (err) {
      show("Gabim: " + err.message, "error");
    }
  });

  const visible = filter === "all" ? orders : orders.filter((o) => o.Status === filter);

  const counts = Object.fromEntries(
    ["pending", "in_progress", "completed", "paid"].map((s) => [s, orders.filter((o) => o.Status === s).length])
  );

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <PageHeader title="Shërbime Klientësh">
        <Button variant="contained" startIcon={<Add />} onClick={() => setCreateOpen(true)}>
          Shërbim i ri
        </Button>
      </PageHeader>

      {/* Status filter chips */}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2.5 }}>
        {FILTERS.map((f) => {
          const count = f.value === "all" ? orders.length : counts[f.value];
          return (
            <Chip
              key={f.value}
              label={`${f.label}${count !== undefined ? ` (${count})` : ""}`}
              onClick={() => setFilter(f.value)}
              color={filter === f.value ? (f.value === "all" ? "primary" : STATUS_META[f.value]?.color ?? "primary") : "default"}
              variant={filter === f.value ? "filled" : "outlined"}
              sx={{ cursor: "pointer" }}
            />
          );
        })}
      </Box>

      {/* Table */}
      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  <TableCell>Klienti</TableCell>
                  <TableCell>Pajisja</TableCell>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Problemi</TableCell>
                  {isAdmin && <TableCell>Kosto</TableCell>}
                  <TableCell>Çmimi</TableCell>
                  <TableCell>Statusi</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={isAdmin ? 10 : 9} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka shërbime.
                    </TableCell>
                  </TableRow>
                )}
                {visible.map((o) => {
                  const meta = STATUS_META[o.Status] ?? STATUS_META.pending;
                  const margin = o.Currency === o.CostCurrency
                    ? (parseFloat(o.Price) || 0) - (parseFloat(o.Cost) || 0)
                    : null;
                  return (
                    <TableRow key={o.ID}>
                      <TableCell sx={{ color: "text.secondary", fontSize: 12 }}>#{o.ID}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{o.ClientName}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{o.DeviceName}</TableCell>
                      <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>
                        {o.IMEI || "—"}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 180 }}>
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {o.Problem || "—"}
                        </Typography>
                      </TableCell>
                      {isAdmin && (
                        <TableCell sx={{ color: "error.main", fontWeight: 500 }}>
                          {parseFloat(o.Cost || 0).toFixed(2)} {o.CostCurrency}
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography fontWeight={700} color="success.main">
                          {parseFloat(o.Price || 0).toFixed(2)} {o.Currency}
                        </Typography>
                        {isAdmin && margin !== null && (
                          <Typography variant="caption" color={margin >= 0 ? "success.main" : "error.main"}>
                            fitim: {margin >= 0 ? "+" : ""}{margin.toFixed(2)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip label={meta.label} size="small" color={meta.color} variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {o.CreatedAt ? fmtDateTime(o.CreatedAt) : "—"}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                          {isAdmin && (
                            <IconButton size="small" onClick={() => openEdit(o)}>
                              <Edit fontSize="small" />
                            </IconButton>
                          )}
                          {o.Status === "pending" && (
                            <>
                              <Button size="small" variant="outlined" color="info"
                                onClick={() => handleStatus(o.ID, "in_progress")}>
                                Fillo
                              </Button>
                              {isAdmin && (
                                <IconButton size="small" color="error" onClick={() => setDeleteTarget(o)}>
                                  <Delete fontSize="small" />
                                </IconButton>
                              )}
                            </>
                          )}
                          {o.Status === "in_progress" && (
                            <Button size="small" variant="outlined" color="success"
                              onClick={() => handleStatus(o.ID, "completed")}>
                              Gati
                            </Button>
                          )}
                          {o.Status === "completed" && (
                            <Button size="small" variant="contained" color="success"
                              onClick={() => setPayTarget(o)}>
                              Paguaj
                            </Button>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Create dialog */}
      <Dialog open={createOpen} onClose={() => { setCreateOpen(false); setForm(emptyForm); setSelectedParts([]); }} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Shërbim i ri</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5 }}>
            <Grid container spacing={1.5}>
              <Grid item xs={6}>
                <TextField label="Emri i klientit *" fullWidth value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Pajisja *" fullWidth placeholder="p.sh. iPhone 13, Samsung S21"
                  value={form.deviceName} onChange={(e) => setForm({ ...form, deviceName: e.target.value })} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="IMEI (opsionale)" fullWidth value={form.imei}
                  onChange={(e) => setForm({ ...form, imei: e.target.value })}
                  inputProps={{ maxLength: 15 }} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Problemi / Përshkrimi" fullWidth multiline rows={2}
                  value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} />
              </Grid>
              {availableParts.length > 0 && (
                <Grid item xs={12}>
                  <Autocomplete
                    key={partSelectorKey}
                    options={availableParts}
                    getOptionLabel={(opt) => `${opt.Name} — ${opt.Price} ${opt.Currency}`}
                    onChange={(_, val) => { if (val) addSelectedPart(val); }}
                    renderInput={(params) => (
                      <TextField {...params} label="Shto pjesë nga furnizimi (opsionale)" size="small" fullWidth />
                    )}
                  />
                  {selectedParts.length > 0 && (
                    <Box sx={{ mt: 1, p: 1.5, bgcolor: "rgba(234,88,12,0.09)", border: "1px solid rgba(234,88,12,0.30)", borderRadius: 2 }}>
                      {selectedParts.map((p, i) => {
                        const converted = convertPrice(p.Price, p.Currency, form.costCurrency, eurRate);
                        const differs = p.Currency !== form.costCurrency;
                        return (
                          <Box key={i} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", py: 0.25 }}>
                            <Typography variant="body2">{p.Name}</Typography>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                              <Box sx={{ textAlign: "right" }}>
                                <Typography variant="body2" color="text.secondary">
                                  {p.Price} {p.Currency}
                                </Typography>
                                {differs && (
                                  <Typography variant="caption" color="warning.main">
                                    ≈ {converted.toFixed(2)} {form.costCurrency}
                                  </Typography>
                                )}
                              </Box>
                              <IconButton size="small" color="error" onClick={() => removeSelectedPart(i)}>
                                <Delete fontSize="small" />
                              </IconButton>
                            </Box>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Grid>
              )}
              <Grid item xs={6}>
                <TextField label="Kosto (pjesë, etj.)" fullWidth type="number" value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Çmimi i shërbimit *" fullWidth type="number" value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Monedha" fullWidth value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value, costCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <TextField label="Shënime (opsionale)" fullWidth multiline rows={2}
                  value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => { setCreateOpen(false); setForm(emptyForm); setSelectedParts([]); }} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            onClick={handleCreate}
            disabled={saving || !form.clientName.trim() || !form.deviceName.trim()}
            startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <Add />}
          >
            Shto
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit dialog (admin only) */}
      <Dialog open={!!editTarget} onClose={() => setEditTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Ndrysho Shërbimin</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5 }}>
            {editTarget?.Status === "paid" && (
              <Alert severity="info" sx={{ fontSize: 13 }}>
                {editTarget?.TurnID
                  ? `Ky shërbim është paguar. Ndryshimi i çmimit ose monedhës do të përditësojë automatikisht bilancin e Turn #${editTarget.TurnID}.`
                  : "Ky shërbim është paguar pa qenë i lidhur me ndonjë turn, ndaj ndryshimi i çmimit nuk prek asnjë bilanc."}
              </Alert>
            )}
            <Grid container spacing={1.5}>
              <Grid item xs={6}>
                <TextField label="Emri i klientit *" fullWidth value={editForm.clientName}
                  onChange={(e) => setEditForm({ ...editForm, clientName: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Pajisja *" fullWidth value={editForm.deviceName}
                  onChange={(e) => setEditForm({ ...editForm, deviceName: e.target.value })} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="IMEI (opsionale)" fullWidth value={editForm.imei}
                  onChange={(e) => setEditForm({ ...editForm, imei: e.target.value })}
                  inputProps={{ maxLength: 15 }} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Problemi / Përshkrimi" fullWidth multiline rows={2}
                  value={editForm.problem} onChange={(e) => setEditForm({ ...editForm, problem: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Kosto (pjesë, etj.)" fullWidth type="number" value={editForm.cost}
                  onChange={(e) => setEditForm({ ...editForm, cost: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Çmimi i shërbimit *" fullWidth type="number" value={editForm.price}
                  onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Monedha" fullWidth value={editForm.currency}
                  onChange={(e) => setEditForm({ ...editForm, currency: e.target.value, costCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <TextField label="Shënime (opsionale)" fullWidth multiline rows={2}
                  value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEditTarget(null)} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            onClick={handleEditSave}
            disabled={savingEdit || !editForm.clientName.trim() || !editForm.deviceName.trim()}
            startIcon={savingEdit ? <CircularProgress size={14} color="inherit" /> : <Edit />}
          >
            Ruaj
          </Button>
        </DialogActions>
      </Dialog>

      {/* Pay dialog */}
      <Dialog open={!!payTarget} onClose={() => setPayTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Konfirmo pagesën</DialogTitle>
        <DialogContent>
          {payTarget && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Box sx={{ p: 1.5, bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)", borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">Klienti</Typography>
                <Typography fontWeight={700}>{payTarget.ClientName}</Typography>
                <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>Pajisja</Typography>
                <Typography fontWeight={600}>{payTarget.DeviceName}</Typography>
                <Typography variant="h6" fontWeight={700} color="success.main" mt={1}>
                  {parseFloat(payTarget.Price || 0).toFixed(2)} {payTarget.Currency}
                </Typography>
              </Box>
              {turnId ? (
                <Typography variant="body2" color="text.secondary">
                  Do të shtohet në turnin aktual (Turn #{turnId}).
                </Typography>
              ) : (
                <Alert severity="warning" sx={{ fontSize: 13 }}>
                  Nuk ka turn aktiv. Pagesa do të regjistrohet pa lidhur me ndonjë turn.
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPayTarget(null)} color="inherit">Anulo</Button>
          <Button
            variant="contained" color="success"
            onClick={handlePay}
            disabled={paying}
            startIcon={paying ? <CircularProgress size={14} color="inherit" /> : null}
          >
            Konfirmo
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Fshi shërbimin?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {deleteTarget?.ClientName} — {deleteTarget?.DeviceName}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Fshi</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
