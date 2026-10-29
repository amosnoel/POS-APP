import { useState, useEffect } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import { fmtDateTime } from "../lib/date";
import {
  Box, Card, CardContent, Grid, Typography, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Table, TableHead,
  TableRow, TableCell, TableBody, TableContainer, Chip, CircularProgress,
  Snackbar, Alert,
} from "@mui/material";
import { Add, EuroSymbol, AccountBalance, Receipt } from "@mui/icons-material";
import { getExpenses, addExpense, getStores } from "../services/api";
import PageHeader from "../components/PageHeader";

const CATEGORIES = ["Qira", "Paga", "Faturat", "Transport", "Tjetër"];
const CURRENCIES = ["ALL", "EUR"];

const CATEGORY_COLOR = {
  Qira: "primary",
  Paga: "secondary",
  Faturat: "warning",
  Transport: "info",
  "Tjetër": "default",
};

function StatCard({ icon, label, value, color }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={12} letterSpacing="0.05em">
            {label}
          </Typography>
          <Box sx={{ bgcolor: `${color}18`, borderRadius: 2, p: 1, display: "flex" }}>
            <Box sx={{ color }}>{icon}</Box>
          </Box>
        </Box>
        <Typography variant="h4" fontWeight={700} color="text.primary">{value}</Typography>
      </CardContent>
    </Card>
  );
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [filterCategory, setFilterCategory] = useState("");
  const [filterCurrency, setFilterCurrency] = useState("");
  const [form, setForm] = useState({
    category: "", description: "", amount: "", currency: "EUR", storeId: "",
  });

  const storeId = localStorage.getItem("StoreID");

  const fetchAll = async () => {
    const [exp, sts] = await Promise.all([getExpenses(), getStores()]);
    setExpenses(exp);
    setStores(sts);
  };

  useEffect(() => {
    fetchAll().catch(console.error).finally(() => setLoading(false));
  }, []);

  const handleAdd = useSubmitLock(async () => {
    if (!form.category || !form.amount || !form.storeId) {
      setSnackbar({ open: true, message: "Plotësoni të gjitha fushat e detyrueshme.", severity: "warning" });
      return;
    }
    try {
      await addExpense(form);
      setSnackbar({ open: true, message: "Shpenzimi u shtua dhe balanca u përditësua!", severity: "success" });
      setAddOpen(false);
      setForm({ category: "", description: "", amount: "", currency: "EUR", storeId: "" });
      await fetchAll();
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë shtimit.", severity: "error" });
    }
  });

  const filtered = expenses.filter((e) => {
    const catMatch = !filterCategory || e.Category === filterCategory;
    const curMatch = !filterCurrency || e.Currency === filterCurrency;
    return catMatch && curMatch;
  });

  const totalEUR = filtered.filter((e) => e.Currency === "EUR").reduce((s, e) => s + parseFloat(e.Amount), 0);
  const totalALL = filtered.filter((e) => e.Currency === "ALL").reduce((s, e) => s + parseFloat(e.Amount), 0);

  return (
    <Box>
      <PageHeader title="Shpenzime" subtitle="Menaxho shpenzimet e dyqanit">
        <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>
          Shto Shpenzim
        </Button>
      </PageHeader>

      {/* Stat cards */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <StatCard icon={<Receipt />} label="Gjithsej shpenzime" value={filtered.length} color="#64748b" />
        </Grid>
        <Grid item xs={12} sm={4}>
          <StatCard icon={<EuroSymbol />} label="Totali EUR" value={`€ ${totalEUR.toFixed(2)}`} color="#dc2626" />
        </Grid>
        <Grid item xs={12} sm={4}>
          <StatCard icon={<AccountBalance />} label="Totali ALL" value={`${totalALL.toFixed(0)} L`} color="#7c3aed" />
        </Grid>
      </Grid>

      {/* Filters */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              select label="Kategoria" value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              sx={{ flex: "1 1 160px" }}
            >
              <MenuItem value="">Të gjitha</MenuItem>
              {CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <TextField
              select label="Monedha" value={filterCurrency}
              onChange={(e) => setFilterCurrency(e.target.value)}
              sx={{ flex: "1 1 140px" }}
            >
              <MenuItem value="">Të gjitha</MenuItem>
              {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <Button
              variant="outlined" color="inherit"
              onClick={() => { setFilterCategory(""); setFilterCurrency(""); }}
              sx={{ flex: "0 0 auto", height: 40 }}
            >
              Pastro filtrat
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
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
                    <TableCell>Nr</TableCell>
                    <TableCell>Kategoria</TableCell>
                    <TableCell>Përshkrimi</TableCell>
                    <TableCell>Shuma</TableCell>
                    <TableCell>Dyqani</TableCell>
                    <TableCell>Shtuar nga</TableCell>
                    <TableCell>Data</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filtered.map((exp) => (
                    <TableRow key={exp.ID}>
                      <TableCell sx={{ color: "text.secondary" }}>#{exp.ID}</TableCell>
                      <TableCell>
                        <Chip
                          label={exp.Category}
                          size="small"
                          color={CATEGORY_COLOR[exp.Category] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{exp.Description || "—"}</TableCell>
                      <TableCell sx={{ fontWeight: 600, color: "error.main" }}>
                        -{exp.Amount} {exp.Currency}
                      </TableCell>
                      <TableCell>{exp.stores?.StoreName ?? "—"}</TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{exp.users?.Name ?? "—"}</TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {fmtDateTime(exp.Date)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                        Nuk ka shpenzime.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Add expense dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Shpenzim</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
            <TextField
              label="Kategoria *" select fullWidth value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <TextField
              label="Përshkrimi" fullWidth value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="p.sh. Qira Janar 2025"
            />
            <Grid container spacing={1.5}>
              <Grid item xs={7}>
                <TextField
                  label="Shuma *" type="number" fullWidth value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  inputProps={{ min: 0, step: "0.01" }}
                />
              </Grid>
              <Grid item xs={5}>
                <TextField
                  label="Monedha" select fullWidth value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                >
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>
            <TextField
              label="Dyqani *" select fullWidth value={form.storeId}
              onChange={(e) => setForm({ ...form, storeId: e.target.value })}
            >
              {stores.map((s) => <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>)}
            </TextField>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleAdd}
            disabled={!form.category || !form.amount || !form.storeId}
          >
            Shto &amp; Zbrit nga Balanca
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
