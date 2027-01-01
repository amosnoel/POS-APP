import { useState, useEffect } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Button,
  IconButton, TableContainer, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, DialogContentText, Box, Card, CardContent,
  Snackbar, Alert, Typography, ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import { Add, Delete as DeleteIcon } from "@mui/icons-material";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { getStores, addStore, deleteStore, downloadStoreReport, getDailySalesByStore, getOrderLinesForProfit, getEurToAllRate, FALLBACK_EUR_ALL_RATE, balanceInAll, fmtAll } from "../services/api";
import { itemCostProfit, fmtProfit } from "../lib/profit";
import PageHeader from "../components/PageHeader";

export default function StoresPage() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newStore, setNewStore] = useState({ storeName: "", location: "" });
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [selectedStore, setSelectedStore] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dailyByStore, setDailyByStore] = useState(null);
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const [profitLines, setProfitLines] = useState([]);
  const [eurAllRate, setEurAllRate] = useState(FALLBACK_EUR_ALL_RATE);
  const [period, setPeriod] = useState("today");

  useEffect(() => {
    Promise.all([getStores(), getDailySalesByStore()])
      .then(([s, d]) => { setStores(s); setDailyByStore(d); })
      .catch(console.error)
      .finally(() => setLoading(false));
    getEurToAllRate().then(setEurAllRate).catch(console.error);
    if (isAdmin) {
      getOrderLinesForProfit(6).then(setProfitLines).catch(console.error);
    }
  }, [isAdmin]);

  // Last 6 calendar months, newest first, as { key: "2026-10", label: "Tet 2026" }
  const monthOptions = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("sq-AL", { month: "long", year: "numeric" }) };
  });

  const inPeriod = (dateStr) => {
    const d = new Date(dateStr);
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    if (period === "today") return d >= startOfToday;
    if (period === "7d" || period === "30d") {
      const from = new Date(startOfToday);
      from.setDate(from.getDate() - (period === "7d" ? 6 : 29));
      return d >= from;
    }
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === period;
  };

  // Profit per store, kept in the currency the order was sold in (no EUR/ALL mixing)
  const profitByStore = (() => {
    const out = {};
    for (const l of profitLines) {
      if (!inPeriod(l.OrderDate)) continue;
      const cp = itemCostProfit(l, l.OrderCurrency, eurAllRate);
      if (!cp) continue;
      const row = (out[l.StoreID] ??= { eur: 0, all: 0 });
      if (l.OrderCurrency === "EUR") row.eur += cp.profit; else row.all += cp.profit;
    }
    return out;
  })();
  const profitTotals = Object.values(profitByStore).reduce(
    (t, r) => ({ eur: t.eur + r.eur, all: t.all + r.all }), { eur: 0, all: 0 });

  const handleExcelDownload = async (storeId, reportType) => {
    try {
      await downloadStoreReport(reportType, storeId);
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë shkarkimit.", severity: "error" });
    }
  };

  const handleAddStore = useSubmitLock(async () => {
    try {
      const created = await addStore({ storeName: newStore.storeName, location: newStore.location });
      setStores((prev) => [...prev, created]);
      setSnackbar({ open: true, message: "Dyqan i shtuar!", severity: "success" });
      setAddOpen(false);
      setNewStore({ storeName: "", location: "" });
    } catch {
      setSnackbar({ open: true, message: "Gabim gjatë shtimit.", severity: "error" });
    }
  });

  const handleDeleteStore = useSubmitLock(async (id) => {
    try {
      await deleteStore(id);
      setStores((prev) => prev.filter((s) => s.StoreID !== id));
      setSnackbar({ open: true, message: "Dyqan u fshi.", severity: "success" });
    } catch {
      setSnackbar({ open: true, message: "Gabim gjatë fshirjes.", severity: "error" });
    } finally {
      setConfirmOpen(false);
      setSelectedStore(null);
    }
  });

  return (
    <Box>
      <PageHeader title="Dyqanet" subtitle={`${stores.length} dyqane gjithsej`}>
        <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>
          Shto
        </Button>
      </PageHeader>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>NR</TableCell>
                    <TableCell>Emri</TableCell>
                    <TableCell>Vendndodhja</TableCell>
                    <TableCell>Balanca EUR</TableCell>
                    <TableCell>Balanca ALL</TableCell>
                    <TableCell>Gjithsej (1 € = {eurAllRate.toFixed(2)} L)</TableCell>
                    <TableCell>Shkarko</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {stores.map((store) => (
                    <TableRow key={store.StoreID}>
                      <TableCell sx={{ color: "text.secondary" }}>{store.StoreID}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{store.StoreName}</TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{store.Location}</TableCell>
                      <TableCell>€ {store.Balance}</TableCell>
                      <TableCell>{store.ALL_Balance} L</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>{fmtAll(balanceInAll(store.Balance, store.ALL_Balance, eurAllRate))}</TableCell>
                      <TableCell>
                        <TextField
                          select size="small" label="Raporti" sx={{ minWidth: 160 }}
                          value=""
                          onChange={(e) => handleExcelDownload(store.StoreID, e.target.value)}
                        >
                          <MenuItem value="paid_orders">Porositë e Paguar</MenuItem>
                          <MenuItem value="paid_supplies">Furnizimet e Paguar</MenuItem>
                          <MenuItem value="balance">Balanca</MenuItem>
                        </TextField>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small" color="error" onClick={() => { setSelectedStore(store.StoreID); setConfirmOpen(true); }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {isAdmin && (
        <Card sx={{ mb: 3 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
            <Typography fontWeight={700} fontSize={15} sx={{ flex: 1 }}>Fitimi sipas dyqanit</Typography>
            <ToggleButtonGroup size="small" exclusive value={["today", "7d", "30d"].includes(period) ? period : null}
              onChange={(_, v) => v && setPeriod(v)}>
              <ToggleButton value="today">Sot</ToggleButton>
              <ToggleButton value="7d">7 ditë</ToggleButton>
              <ToggleButton value="30d">30 ditë</ToggleButton>
            </ToggleButtonGroup>
            <TextField select size="small" label="Muaji" sx={{ minWidth: 160 }}
              value={["today", "7d", "30d"].includes(period) ? "" : period}
              onChange={(e) => setPeriod(e.target.value)}>
              {monthOptions.map((m) => <MenuItem key={m.key} value={m.key}>{m.label}</MenuItem>)}
            </TextField>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Dyqani</TableCell>
                  <TableCell align="right">Fitimi EUR</TableCell>
                  <TableCell align="right">Fitimi ALL</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {stores.map((s) => {
                  const r = profitByStore[s.StoreID] ?? { eur: 0, all: 0 };
                  return (
                    <TableRow key={s.StoreID}>
                      <TableCell sx={{ fontWeight: 500 }}>{s.StoreName}</TableCell>
                      <TableCell align="right" sx={{ color: r.eur < 0 ? "error.main" : "success.main", fontWeight: 600 }}>€ {fmtProfit(r.eur)}</TableCell>
                      <TableCell align="right" sx={{ color: r.all < 0 ? "error.main" : "success.main", fontWeight: 600 }}>{fmtProfit(r.all)} L</TableCell>
                    </TableRow>
                  );
                })}
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Gjithsej</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>€ {fmtProfit(profitTotals.eur)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>{fmtProfit(profitTotals.all)} L</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 3, py: 1.5 }}>
            Fitimi = çmimi i shitjes − çmimi i blerjes, sipas monedhës së shitjes. Porositë e kthyera dhe artikujt pa çmim blerjeje nuk llogariten.
          </Typography>
        </Card>
      )}

      {/* Per-store daily line charts */}
      {!loading && dailyByStore && dailyByStore.days.length > 0 && (() => {
        const COLORS = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed", "#0891b2"];
        const storeNameMap = Object.fromEntries(stores.map((s) => [s.StoreID, s.StoreName]));
        const eurSeries = dailyByStore.storeIds.map((sid, i) => ({
          data: dailyByStore.eurByStore[sid],
          label: storeNameMap[sid] ?? `Dyqan ${sid}`,
          color: COLORS[i % COLORS.length],
          curve: "linear",
          showMark: false,
        }));
        const allSeries = dailyByStore.storeIds.map((sid, i) => ({
          data: dailyByStore.allByStore[sid],
          label: storeNameMap[sid] ?? `Dyqan ${sid}`,
          color: COLORS[i % COLORS.length],
          curve: "linear",
          showMark: false,
        }));
        return (
          <Box sx={{ display: "flex", gap: 2.5, flexWrap: "wrap", mb: 2.5 }}>
            <Card sx={{ flex: "1 1 380px" }}>
              <CardContent>
                <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Shitjet Ditore EUR — sipas dyqanit</Typography>
                <Typography variant="caption" color="text.secondary">Të ardhura neto në Euro çdo ditë, nga çdo dyqan</Typography>
                <Box sx={{ overflowX: "auto" }}>
                  <LineChart
                    xAxis={[{ scaleType: "point", data: dailyByStore.days, tickLabelStyle: { fontSize: 10, fill: "#94a3b8" } }]}
                    yAxis={[{ tickLabelStyle: { fontSize: 11, fill: "#94a3b8" } }]}
                    series={eurSeries}
                    height={280}
                    margin={{ top: 20, right: 20, bottom: 50, left: 70 }}
                    sx={{ "& .MuiChartsAxis-line": { stroke: "#e2e8f0" }, "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" } }}
                  />
                </Box>
              </CardContent>
            </Card>

            <Card sx={{ flex: "1 1 380px" }}>
              <CardContent>
                <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Shitjet Ditore ALL — sipas dyqanit</Typography>
                <Typography variant="caption" color="text.secondary">Të ardhura neto në Lekë çdo ditë, nga çdo dyqan</Typography>
                <Box sx={{ overflowX: "auto" }}>
                  <LineChart
                    xAxis={[{ scaleType: "point", data: dailyByStore.days, tickLabelStyle: { fontSize: 10, fill: "#94a3b8" } }]}
                    yAxis={[{ tickLabelStyle: { fontSize: 11, fill: "#94a3b8" } }]}
                    series={allSeries}
                    height={280}
                    margin={{ top: 20, right: 20, bottom: 50, left: 80 }}
                    sx={{ "& .MuiChartsAxis-line": { stroke: "#e2e8f0" }, "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" } }}
                  />
                </Box>
              </CardContent>
            </Card>
          </Box>
        );
      })()}

      {/* Per-store comparison charts */}
      {!loading && stores.length > 0 && (
        <Box sx={{ display: "flex", gap: 2.5, flexWrap: "wrap" }}>
          <Card sx={{ flex: "1 1 380px" }}>
            <CardContent>
              <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Balanca EUR sipas dyqanit</Typography>
              <Typography variant="caption" color="text.secondary">Të ardhura neto në Euro (shitje − furnizime − shpenzime)</Typography>
              <BarChart
                xAxis={[{ scaleType: "band", data: stores.map((s) => s.StoreName), tickLabelStyle: { fontSize: 12 } }]}
                series={[{
                  data: stores.map((s) => parseFloat(s.Balance) || 0),
                  label: "EUR",
                  color: "#2563eb",
                }]}
                height={280}
                margin={{ top: 20, right: 20, bottom: 50, left: 70 }}
                sx={{
                  "& .MuiChartsAxis-line": { stroke: "#e2e8f0" },
                  "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" },
                }}
              />
            </CardContent>
          </Card>

          <Card sx={{ flex: "1 1 380px" }}>
            <CardContent>
              <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Balanca ALL sipas dyqanit</Typography>
              <Typography variant="caption" color="text.secondary">Të ardhura neto në Lekë (shitje − furnizime − shpenzime)</Typography>
              <BarChart
                xAxis={[{ scaleType: "band", data: stores.map((s) => s.StoreName), tickLabelStyle: { fontSize: 12 } }]}
                series={[{
                  data: stores.map((s) => parseFloat(s.ALL_Balance) || 0),
                  label: "ALL",
                  color: "#7c3aed",
                }]}
                height={280}
                margin={{ top: 20, right: 20, bottom: 50, left: 80 }}
                sx={{
                  "& .MuiChartsAxis-line": { stroke: "#e2e8f0" },
                  "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" },
                }}
              />
            </CardContent>
          </Card>
        </Box>
      )}

      {/* Add Store Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Dyqan të Ri</DialogTitle>
        <DialogContent>
          <TextField label="Emri i dyqanit" fullWidth margin="dense" value={newStore.storeName} onChange={(e) => setNewStore({ ...newStore, storeName: e.target.value })} />
          <TextField label="Vendndodhja" fullWidth margin="dense" value={newStore.location} onChange={(e) => setNewStore({ ...newStore, location: e.target.value })} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button onClick={handleAddStore} variant="contained">Shto</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Konfirmo Fshirjen</DialogTitle>
        <DialogContent>
          <DialogContentText>A jeni i sigurt që doni të fshini këtë dyqan?</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmOpen(false)} color="inherit">Jo</Button>
          <Button color="error" variant="contained" onClick={() => handleDeleteStore(selectedStore)}>Po, Fshi</Button>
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
