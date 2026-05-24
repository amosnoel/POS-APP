import { useState, useEffect } from "react";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Button,
  IconButton, TableContainer, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, DialogContentText, Box, Card, CardContent,
  Snackbar, Alert, Typography,
} from "@mui/material";
import { Add, Delete as DeleteIcon, Download } from "@mui/icons-material";
import { LineChart } from "@mui/x-charts/LineChart";
import { getStores, addStore, deleteStore, getDailySales, downloadStoreReport } from "../services/api";
import PageHeader from "../components/PageHeader";

export default function StoresPage() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newStore, setNewStore] = useState({ storeName: "", location: "" });
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [selectedStore, setSelectedStore] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dailySales, setDailySales] = useState([]);

  useEffect(() => {
    Promise.all([getStores(), getDailySales()])
      .then(([s, d]) => { setStores(s); setDailySales(d); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleExcelDownload = async (storeId, reportType) => {
    try {
      await downloadStoreReport(reportType, storeId);
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë shkarkimit.", severity: "error" });
    }
  };

  const handleAddStore = async () => {
    try {
      const created = await addStore({ storeName: newStore.storeName, location: newStore.location });
      setStores((prev) => [...prev, created]);
      setSnackbar({ open: true, message: "Dyqan i shtuar!", severity: "success" });
      setAddOpen(false);
      setNewStore({ storeName: "", location: "" });
    } catch {
      setSnackbar({ open: true, message: "Gabim gjatë shtimit.", severity: "error" });
    }
  };

  const handleDeleteStore = async (id) => {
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
  };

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

      {/* Charts */}
      <Box sx={{ display: "flex", gap: 2.5, flexWrap: "wrap" }}>
        <Card sx={{ flex: "1 1 400px" }}>
          <CardContent>
            <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Shitjet Ditore — EUR</Typography>
            <Typography variant="caption" color="text.secondary">Të ardhura në Euro sipas ditës</Typography>
            {dailySales.length === 0 ? (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: 260, color: "text.secondary" }}>
                <Typography variant="body2">Nuk ka të dhëna.</Typography>
              </Box>
            ) : (
              <LineChart
                xAxis={[{
                  dataKey: "day",
                  scaleType: "point",
                  tickLabelStyle: { fontSize: 11, fill: "#94a3b8" },
                }]}
                yAxis={[{ tickLabelStyle: { fontSize: 11, fill: "#94a3b8" } }]}
                series={[{
                  dataKey: "total_eur",
                  label: "EUR",
                  color: "#2563eb",
                  area: true,
                  showMark: true,
                }]}
                dataset={dailySales}
                height={280}
                margin={{ top: 20, right: 20, bottom: 40, left: 60 }}
                sx={{
                  "& .MuiAreaElement-root": { fill: "url(#eur-gradient)", opacity: 0.15 },
                  "& .MuiLineElement-root": { strokeWidth: 2.5 },
                  "& .MuiMarkElement-root": { stroke: "#2563eb", fill: "#fff", strokeWidth: 2 },
                  "& .MuiChartsAxis-line": { stroke: "#e2e8f0" },
                  "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" },
                }}
              />
            )}
          </CardContent>
        </Card>

        <Card sx={{ flex: "1 1 400px" }}>
          <CardContent>
            <Typography fontWeight={700} fontSize={15} color="text.primary" mb={0.5}>Shitjet Ditore — ALL</Typography>
            <Typography variant="caption" color="text.secondary">Të ardhura në Lekë sipas ditës</Typography>
            {dailySales.length === 0 ? (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: 260, color: "text.secondary" }}>
                <Typography variant="body2">Nuk ka të dhëna.</Typography>
              </Box>
            ) : (
              <LineChart
                xAxis={[{
                  dataKey: "day",
                  scaleType: "point",
                  tickLabelStyle: { fontSize: 11, fill: "#94a3b8" },
                }]}
                yAxis={[{ tickLabelStyle: { fontSize: 11, fill: "#94a3b8" } }]}
                series={[{
                  dataKey: "total_all",
                  label: "ALL",
                  color: "#16a34a",
                  area: true,
                  showMark: true,
                }]}
                dataset={dailySales}
                height={280}
                margin={{ top: 20, right: 20, bottom: 40, left: 70 }}
                sx={{
                  "& .MuiLineElement-root": { strokeWidth: 2.5 },
                  "& .MuiMarkElement-root": { stroke: "#16a34a", fill: "#fff", strokeWidth: 2 },
                  "& .MuiChartsAxis-line": { stroke: "#e2e8f0" },
                  "& .MuiChartsAxis-tick": { stroke: "#e2e8f0" },
                }}
              />
            )}
          </CardContent>
        </Card>
      </Box>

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
