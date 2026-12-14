import { useState, useEffect, useMemo, useDeferredValue } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import { fmtDateTime } from "../lib/date";
import {
  Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, CircularProgress, Button, Snackbar, Alert,
  Chip, Box, Card, CardContent, Typography, TextField, InputAdornment,
} from "@mui/material";
import { Block, CheckCircle, Search } from "@mui/icons-material";
import { getRequests, getUsers, getStores, updateRequest } from "../services/api";
import { supabase } from "../lib/supabase";
import PageHeader from "../components/PageHeader";
import LoadMore from "../components/LoadMore";

const STATUS_COLOR = { Approved: "success", Rejected: "error", Pending: "warning" };
const STATUS_LABEL = { Approved: "Aprovuar", Rejected: "Refuzuar", Pending: "Në pritje" };

function ProductCell({ product }) {
  if (!product) return <Typography variant="body2" color="text.secondary">—</Typography>;
  const store = product.storeName ?? null;
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
        <Typography variant="body2" fontWeight={600}>{product.Name || "—"}</Typography>
        {product.sold && (
          <Chip label="I shitur" size="small" color="warning" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
        )}
      </Box>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 0.4 }}>
        {product.Storage && (
          <Chip label={product.Storage} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
        )}
        {product.Color && (
          <Chip label={product.Color} size="small" variant="outlined" color="secondary" sx={{ fontSize: 10, height: 18 }} />
        )}
      </Box>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 0.3 }}>
        {product.IMEI && (
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
            {product.IMEI}
          </Typography>
        )}
      </Box>
      {store && (
        <Typography variant="caption" color="primary.main" display="block" mt={0.2}>
          {store}
        </Typography>
      )}
    </Box>
  );
}

export default function Requests() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [search, setSearch] = useState("");

  useEffect(() => {
    Promise.all([getRequests(), getUsers(), getStores()])
      .then(async ([r, u, s]) => {
        setUsers(u);

        // Collect all product IDs referenced by requests
        const ids = [...new Set(r.flatMap((req) => [req.Product1ID, req.Product2ID].filter(Boolean)))];
        let productMap = {};
        if (ids.length > 0) {
          const { data: prods } = await supabase
            .from("products")
            .select('"ID","Name","IMEI","Color","Storage","StoreID"')
            .in('"ID"', ids);
          const storeMap = Object.fromEntries(s.map((st) => [st.StoreID, st.StoreName]));
          for (const p of prods ?? []) {
            productMap[p.ID] = { ...p, storeName: storeMap[p.StoreID] ?? null };
          }
        }

        setRequests(r.map((req) => ({
          ...req,
          product1: productMap[req.Product1ID] ?? (req.Product1Name ? { Name: req.Product1Name, IMEI: req.Product1IMEI, storeName: null, sold: true } : null),
          product2: productMap[req.Product2ID] ?? (req.Product2Name ? { Name: req.Product2Name, IMEI: req.Product2IMEI, storeName: null, sold: true } : null),
        })));
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleAction = useSubmitLock(async (id, status) => {
    try {
      await updateRequest(id, status);
      setRequests((prev) => prev.map((r) => r.RequestID === id ? { ...r, Status: status } : r));
      setSnackbar({ open: true, message: `Kërkesa u ${status === "Approved" ? "aprovua" : "refuzua"}!`, severity: "success" });
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë përditësimit.", severity: "error" });
    }
  });

  const userName = (id) => users.find((u) => u.ID === id)?.Name ?? "—";

  const deferredSearch = useDeferredValue(search);
  const [limit, setLimit] = useState(50); // rows drawn before "show more"
  useEffect(() => { setLimit(50); }, [deferredSearch]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return requests;
    const matches = (p) => {
      if (!p) return false;
      return (
        (p.Name ?? "").toLowerCase().includes(q) ||
        (p.Storage ?? "").toLowerCase().includes(q) ||
        (p.Color ?? "").toLowerCase().includes(q) ||
        (p.IMEI ?? "").toLowerCase().includes(q)
      );
    };
    return requests.filter((r) => matches(r.product1) || matches(r.product2));
  }, [requests, deferredSearch]);

  return (
    <Box>
      <PageHeader title="Kërkesat" subtitle="Kërkesat për ndërrimin e produkteve" />

      <Card>
        <CardContent sx={{ pb: 0 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Kërko sipas modelit, kapacitetit, ngjyrës ose IMEI..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ mb: 2 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
        </CardContent>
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
                    <TableCell>Eprori</TableCell>
                    <TableCell>Përdoruesi</TableCell>
                    <TableCell>Produkti 1</TableCell>
                    <TableCell>Produkti 2</TableCell>
                    <TableCell>Statusi</TableCell>
                    <TableCell>Data</TableCell>
                    {isAdmin && <TableCell />}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filtered.slice(0, limit).map((req) => (
                    <TableRow key={req.RequestID}>
                      <TableCell sx={{ color: "text.secondary" }}>#{req.RequestID}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{userName(req.AdminID)}</TableCell>
                      <TableCell>{userName(req.UserID)}</TableCell>
                      <TableCell><ProductCell product={req.product1} /></TableCell>
                      <TableCell><ProductCell product={req.product2} /></TableCell>
                      <TableCell>
                        <Chip
                          label={STATUS_LABEL[req.Status] ?? req.Status}
                          size="small"
                          color={STATUS_COLOR[req.Status] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {req.RequestDate ? fmtDateTime(req.RequestDate) : "—"}
                      </TableCell>
                      {isAdmin && (
                        <TableCell align="right">
                          {req.Status === "Pending" && (
                            <Box sx={{ display: "flex", gap: 1 }}>
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                startIcon={<Block fontSize="small" />}
                                onClick={() => handleAction(req.RequestID, "Rejected")}
                              >
                                Refuzo
                              </Button>
                              <Button
                                size="small"
                                variant="contained"
                                color="success"
                                startIcon={<CheckCircle fontSize="small" />}
                                onClick={() => handleAction(req.RequestID, "Approved")}
                              >
                                Aprovo
                              </Button>
                            </Box>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={isAdmin ? 8 : 7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                        Nuk ka kërkesa.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {!loading && (
            <LoadMore shown={Math.min(limit, filtered.length)} total={filtered.length} onClick={() => setLimit((n) => n + 50)} />
          )}
        </CardContent>
      </Card>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
