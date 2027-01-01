import { useState, useEffect } from "react";
import dayjs from "dayjs";
import useSubmitLock from "../hooks/useSubmitLock";
import { dayTimeBounds, fmtDate } from "../lib/date";
import {
  Box, Card, CardContent, Grid, Typography, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Table, TableHead,
  TableRow, TableCell, TableBody, TableContainer, CircularProgress,
  Snackbar, Alert, IconButton, ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import { Add, Delete } from "@mui/icons-material";
import {
  getCurrencyExchanges, addCurrencyExchange, cancelCurrencyExchange, getStores,
  getEurToAllRate, FALLBACK_EUR_ALL_RATE, balanceInAll, fmtAll,
} from "../services/api";
import PageHeader from "../components/PageHeader";

const today = () => dayjs().format("YYYY-MM-DD");
const emptyForm = () => ({ storeId: "", direction: "ALL_TO_EUR", eur: "", all: "", date: today(), note: "" });
const fmtEur = (n) => `€ ${(parseFloat(n) || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtLek = (n) => fmtAll(parseFloat(n) || 0);

export default function CurrencyExchangePage() {
  const [exchanges, setExchanges] = useState([]);
  const [stores, setStores] = useState([]);
  const [rate, setRate] = useState(FALLBACK_EUR_ALL_RATE);
  const [loading, setLoading] = useState(true);
  const [filterStore, setFilterStore] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const notify = (message, severity = "success") => setSnackbar({ open: true, message, severity });

  const fetchAll = async () => {
    const [ex, sts] = await Promise.all([getCurrencyExchanges(), getStores()]);
    setExchanges(ex);
    setStores(sts);
  };

  useEffect(() => {
    getEurToAllRate().then(setRate).catch(console.error);
    fetchAll()
      .catch((err) => setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" }))
      .finally(() => setLoading(false));
  }, []);

  const toEur = form.direction === "ALL_TO_EUR";
  const eur = parseFloat(form.eur) || 0;
  const all = parseFloat(form.all) || 0;
  const formRate = eur > 0 && all > 0 ? all / eur : null;
  const rateInvalid = formRate !== null && (formRate < 50 || formRate > 200);
  const rateUnusual = formRate !== null && !rateInvalid && Math.abs(formRate - rate) / rate > 0.1;
  const store = stores.find((s) => s.StoreID === form.storeId);
  const sign = toEur ? 1 : -1;
  const canSave = form.storeId && formRate !== null && !rateInvalid && form.date && form.date <= today();

  const handleAdd = useSubmitLock(async () => {
    if (!canSave) return;
    try {
      await addCurrencyExchange({
        storeId: form.storeId, direction: form.direction, eur, all, note: form.note,
        // A past day is saved at noon, so it stays on that day in every time zone.
        exchangedAt: form.date === today() ? null : dayTimeBounds(form.date, "12:00").start,
      });
      setAddOpen(false);
      setForm(emptyForm());
      notify("Këmbimi u ruajt dhe balancat u përditësuan!");
      await fetchAll();
    } catch (err) {
      notify("Gabim: " + err.message, "error");
    }
  });

  const handleCancel = useSubmitLock(async () => {
    try {
      await cancelCurrencyExchange(cancelTarget.ID);
      notify("Këmbimi u fshi dhe balancat u kthyen.");
      setCancelTarget(null);
      await fetchAll();
    } catch (err) {
      notify("Gabim: " + err.message, "error");
    }
  });

  const shownStores = stores.filter((s) => !filterStore || s.StoreID === filterStore);
  const filtered = exchanges.filter((x) => !filterStore || x.StoreID === filterStore);

  const allField = (
    <TextField key="all" label={`${toEur ? "Dhamë" : "Morëm"} (ALL) *`} type="number" fullWidth value={form.all}
      onChange={(e) => setForm({ ...form, all: e.target.value })} slotProps={{ htmlInput: { min: 0, step: "1" } }} />
  );
  const eurField = (
    <TextField key="eur" label={`${toEur ? "Morëm" : "Dhamë"} (EUR) *`} type="number" fullWidth value={form.eur}
      onChange={(e) => setForm({ ...form, eur: e.target.value })} slotProps={{ htmlInput: { min: 0, step: "0.01" } }} />
  );

  return (
    <Box>
      <PageHeader title="Këmbim valute" subtitle="Regjistro këmbimet mes lekut dhe euros">
        <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>Shto Këmbim</Button>
      </PageHeader>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}><CircularProgress /></Box>
      ) : (
        <>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5, mb: 1 }}>
                <Box>
                  <Typography fontWeight={700} fontSize={15}>Balancat aktuale</Typography>
                  <Typography variant="caption" color="text.secondary">Gjithsej është me kursin e sotëm: 1 € = {rate.toFixed(2)} L</Typography>
                </Box>
                <TextField select size="small" label="Dyqani" value={filterStore}
                  onChange={(e) => setFilterStore(e.target.value)} sx={{ minWidth: 200 }}>
                  <MenuItem value="">Të gjitha</MenuItem>
                  {stores.map((s) => <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>)}
                </TextField>
              </Box>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Dyqani</TableCell>
                      <TableCell align="right">EUR</TableCell>
                      <TableCell align="right">ALL</TableCell>
                      <TableCell align="right">Gjithsej</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {shownStores.map((s) => (
                      <TableRow key={s.StoreID}>
                        <TableCell sx={{ fontWeight: 500 }}>{s.StoreName}</TableCell>
                        <TableCell align="right" sx={{ color: s.Balance < 0 ? "error.main" : "inherit" }}>{fmtEur(s.Balance)}</TableCell>
                        <TableCell align="right" sx={{ color: s.ALL_Balance < 0 ? "error.main" : "inherit" }}>{fmtLek(s.ALL_Balance)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{fmtAll(balanceInAll(s.Balance, s.ALL_Balance, rate))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 0 }}>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Data</TableCell>
                      <TableCell>Dyqani</TableCell>
                      <TableCell align="right">Dhamë</TableCell>
                      <TableCell align="right">Morëm</TableCell>
                      <TableCell align="right">Kursi</TableCell>
                      <TableCell>Shënim</TableCell>
                      <TableCell>Shtuar nga</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filtered.map((x) => {
                      const bought = x.Direction === "ALL_TO_EUR";
                      return (
                        <TableRow key={x.ID}>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{fmtDate(x.ExchangedAt)}</TableCell>
                          <TableCell>{x.stores?.StoreName ?? "—"}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "error.main", whiteSpace: "nowrap" }}>-{bought ? fmtLek(x.AmountALL) : fmtEur(x.AmountEUR)}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "success.main", whiteSpace: "nowrap" }}>+{bought ? fmtEur(x.AmountEUR) : fmtLek(x.AmountALL)}</TableCell>
                          <TableCell align="right">{(x.AmountALL / x.AmountEUR).toFixed(2)}</TableCell>
                          <TableCell sx={{ color: "text.secondary" }}>{x.Note || "—"}</TableCell>
                          <TableCell sx={{ color: "text.secondary" }}>{x.users?.Name ?? "—"}</TableCell>
                          <TableCell align="right">
                            <IconButton size="small" color="error" aria-label="Fshi këmbimin" onClick={() => setCancelTarget(x)}>
                              <Delete fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filtered.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} align="center" sx={{ py: 4, color: "text.secondary" }}>Nuk ka këmbime të regjistruara.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Këmbim</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
            <ToggleButtonGroup exclusive fullWidth size="small" color="primary" value={form.direction}
              onChange={(_, v) => v && setForm({ ...form, direction: v })}>
              <ToggleButton value="ALL_TO_EUR">Lekë → Euro</ToggleButton>
              <ToggleButton value="EUR_TO_ALL">Euro → Lekë</ToggleButton>
            </ToggleButtonGroup>
            <TextField label="Dyqani *" select fullWidth value={form.storeId}
              onChange={(e) => setForm({ ...form, storeId: e.target.value })}>
              {stores.map((s) => <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>)}
            </TextField>
            <Grid container spacing={1.5}>
              {(toEur ? [allField, eurField] : [eurField, allField]).map((f) => <Grid key={f.key} size={{ xs: 6 }}>{f}</Grid>)}
            </Grid>
            {formRate !== null && (
              <Alert severity={rateInvalid ? "error" : rateUnusual ? "warning" : "info"}>
                Kursi: 1 € = {formRate.toFixed(2)} L.
                {rateInvalid && " Duhet të jetë nga 50 deri në 200. Kontrolloni shumat."}
                {rateUnusual && ` Kursi i sotëm është ${rate.toFixed(2)}. Kontrolloni shumat para se t'i ruani.`}
              </Alert>
            )}
            <TextField label="Data *" type="date" fullWidth value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today() } }} />
            <TextField label="Shënim" fullWidth value={form.note} placeholder="p.sh. Zyra e këmbimit"
              onChange={(e) => setForm({ ...form, note: e.target.value })} />
            {store && canSave && (
              <Typography variant="body2" color="text.secondary">
                Balanca pas këmbimit: <b>{fmtEur(parseFloat(store.Balance) + sign * eur)}</b> dhe <b>{fmtLek(parseFloat(store.ALL_Balance) - sign * all)}</b>
              </Typography>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={handleAdd} disabled={!canSave}>Ruaj këmbimin</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!cancelTarget} onClose={() => setCancelTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Fshi këmbimin?</DialogTitle>
        <DialogContent>
          {cancelTarget && (
            <Typography>
              Këmbimi {fmtLek(cancelTarget.AmountALL)} / {fmtEur(cancelTarget.AmountEUR)} ({cancelTarget.stores?.StoreName}) do të fshihet dhe balancat do të kthehen si më parë.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setCancelTarget(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" onClick={handleCancel}>Fshi</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
}
