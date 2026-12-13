import { Add, Delete, Search } from "@mui/icons-material";
import useSubmitLock from "../hooks/useSubmitLock";
import { fmtDateTime } from "../lib/date";
import {
  Alert, Box, Button, Card, CardContent, Dialog, DialogActions,
  DialogContent, DialogTitle, IconButton, Snackbar, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import PageHeader from "../components/PageHeader";
import LoadMore from "../components/LoadMore";
import useDebounced from "../hooks/useDebounced";
import { searchCustomers } from "../services/api";

export default function CustomersPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";

  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ Name: "", Phone: "", Email: "" });
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const query = useDebounced(search);
  const latest = useRef(0); // ignore responses that arrive after a newer request

  const fetchCustomers = async (from = 0) => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const { rows, total } = await searchCustomers(query, from);
      if (request !== latest.current) return;
      setCustomers((prev) => (from ? [...prev, ...rows] : rows));
      setTotal(total);
    } catch (err) {
      if (request === latest.current) setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => { fetchCustomers(); }, [query]);

  const handleAdd = useSubmitLock(async () => {
    if (!form.Name.trim()) return;
    const { error } = await supabase.from("customers").insert({ Name: form.Name, Phone: form.Phone, Email: form.Email }).select().single();
    if (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
      return;
    }
    setSnackbar({ open: true, message: "Klienti u shtua!", severity: "success" });
    setAddOpen(false);
    setForm({ Name: "", Phone: "", Email: "" });
    fetchCustomers();
  });

  const handleDelete = useSubmitLock(async (id) => {
    const { error } = await supabase.from("customers").delete().eq('"ID"', id);
    if (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
      return;
    }
    setSnackbar({ open: true, message: "Klienti u fshi!", severity: "success" });
    setCustomers((prev) => prev.filter((c) => c.ID !== id));
    setTotal((n) => n - 1);
  });

  return (
    <Box>
      <PageHeader title="Klientët">
        <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>
          Shto Klient
        </Button>
      </PageHeader>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Kërko sipas emrit ose telefonit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: <Search sx={{ mr: 1, color: "text.secondary" }} fontSize="small" /> }}
            />
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Emri</TableCell>
                  <TableCell>Telefoni</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Krijuar</TableCell>
                  {isAdmin && <TableCell />}
                </TableRow>
              </TableHead>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.ID}>
                    <TableCell sx={{ color: "text.secondary" }}>#{c.ID}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{c.Name}</TableCell>
                    <TableCell sx={{ color: "text.secondary" }}>{c.Phone || "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary" }}>{c.Email || "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                      {c.CreatedAt ? fmtDateTime(c.CreatedAt) : "—"}
                    </TableCell>
                    {isAdmin && (
                      <TableCell>
                        <IconButton size="small" color="error" onClick={() => handleDelete(c.ID)}>
                          <Delete fontSize="small" />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!loading && customers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={isAdmin ? 6 : 5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka klientë.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <LoadMore shown={customers.length} total={total} disabled={loading} onClick={() => fetchCustomers(customers.length)} />
        </CardContent>
      </Card>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Klient</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
            <TextField
              label="Emri *"
              fullWidth
              value={form.Name}
              onChange={(e) => setForm({ ...form, Name: e.target.value })}
            />
            <TextField
              label="Telefoni"
              fullWidth
              value={form.Phone}
              onChange={(e) => setForm({ ...form, Phone: e.target.value })}
            />
            <TextField
              label="Email"
              fullWidth
              type="email"
              value={form.Email}
              onChange={(e) => setForm({ ...form, Email: e.target.value })}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={handleAdd} disabled={!form.Name.trim()}>
            Shto
          </Button>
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
