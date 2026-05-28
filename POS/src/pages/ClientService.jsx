import { useEffect, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress,
  Dialog, DialogActions, DialogContent, DialogTitle, Grid,
  IconButton, MenuItem, Snackbar, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Add, Delete, Build } from "@mui/icons-material";
import { fmtDate } from "../lib/date";
import {
  getClientServiceOrders, createClientServiceOrder,
  updateClientServiceStatus, payClientServiceOrder,
  deleteClientServiceOrder, getStoreTurns, getOrOpenStoreTurn,
} from "../services/api";
import PageHeader from "../components/PageHeader";

const CURRENCIES = ["EUR", "ALL", "USD", "CHF", "GBP"];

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
  const [snackbar,   setSnackbar]   = useState({ open: false, message: "", severity: "success" });

  const load = () =>
    getClientServiceOrders(isAdmin ? null : storeId)
      .then(setOrders)
      .catch(console.error)
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const show = (message, severity = "success") =>
    setSnackbar({ open: true, message, severity });

  const handleCreate = async () => {
    if (!form.clientName.trim() || !form.deviceName.trim()) return;
    setSaving(true);
    try {
      await createClientServiceOrder({ ...form, storeId });
      show("Shërbimi u shtua!");
      setCreateOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id, status) => {
    try {
      await updateClientServiceStatus(id, status);
      setOrders((prev) => prev.map((o) => o.ID === id ? { ...o, Status: status } : o));
    } catch (err) {
      show("Gabim: " + err.message, "error");
    }
  };

  const handlePay = async () => {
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
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClientServiceOrder(deleteTarget.ID);
      show("U fshi.");
      setDeleteTarget(null);
      load();
    } catch (err) {
      show("Gabim: " + err.message, "error");
    }
  };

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
                  <TableCell>Problemi</TableCell>
                  <TableCell>Kosto</TableCell>
                  <TableCell>Çmimi</TableCell>
                  <TableCell>Statusi</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 4, color: "text.secondary" }}>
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
                      <TableCell>
                        <Typography variant="body2" fontWeight={500}>{o.DeviceName}</Typography>
                        {o.IMEI && (
                          <Typography variant="caption" sx={{ fontFamily: "monospace" }} color="text.secondary">
                            {o.IMEI}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 180 }}>
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {o.Problem || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ color: "error.main", fontWeight: 500 }}>
                        {parseFloat(o.Cost || 0).toFixed(2)} {o.CostCurrency}
                      </TableCell>
                      <TableCell>
                        <Typography fontWeight={700} color="success.main">
                          {parseFloat(o.Price || 0).toFixed(2)} {o.Currency}
                        </Typography>
                        {margin !== null && (
                          <Typography variant="caption" color={margin >= 0 ? "success.main" : "error.main"}>
                            fitim: {margin >= 0 ? "+" : ""}{margin.toFixed(2)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip label={meta.label} size="small" color={meta.color} variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {o.CreatedAt ? fmtDate(o.CreatedAt) : "—"}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                          {o.Status === "pending" && (
                            <>
                              <Button size="small" variant="outlined" color="info"
                                onClick={() => handleStatus(o.ID, "in_progress")}>
                                Fillo
                              </Button>
                              <IconButton size="small" color="error" onClick={() => setDeleteTarget(o)}>
                                <Delete fontSize="small" />
                              </IconButton>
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
      <Dialog open={createOpen} onClose={() => { setCreateOpen(false); setForm(emptyForm); }} fullWidth maxWidth="sm">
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
              <Grid item xs={6}>
                <TextField label="Kosto (pjesë, etj.)" fullWidth type="number" value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Monedha e kostos" fullWidth value={form.costCurrency}
                  onChange={(e) => setForm({ ...form, costCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={6}>
                <TextField label="Çmimi i shërbimit *" fullWidth type="number" value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Monedha" fullWidth value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}>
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
          <Button onClick={() => { setCreateOpen(false); setForm(emptyForm); }} color="inherit">Anulo</Button>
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

      {/* Pay dialog */}
      <Dialog open={!!payTarget} onClose={() => setPayTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Konfirmo pagesën</DialogTitle>
        <DialogContent>
          {payTarget && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Box sx={{ p: 1.5, bgcolor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 2 }}>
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
