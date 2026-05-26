import { useEffect, useState } from "react";
import { fmtDate, fmtDateTime } from "../lib/date";
import {
  Box, Card, CardContent, Chip, CircularProgress, Dialog, DialogContent,
  DialogTitle, Divider, IconButton, MenuItem, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography, Button,
} from "@mui/material";
import { Close, OpenInNew, Undo } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { getReturns, getUsers, getStores, getOrderItems } from "../services/api";
import PageHeader from "../components/PageHeader";

const MONTHS_AL = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];

function monthKey(dateStr) {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(key) {
  const [year, month] = key.split("-");
  return `${MONTHS_AL[parseInt(month) - 1]} ${year}`;
}

function InfoRow({ label, value }) {
  return (
    <Box sx={{ display: "flex", gap: 1, py: 0.75, borderBottom: "1px solid", borderColor: "divider" }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 130 }}>{label}</Typography>
      <Typography variant="body2" fontWeight={500}>{value}</Typography>
    </Box>
  );
}

function ReturnDetailDialog({ ret, users, stores, onClose }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const agentName = users.find((u) => u.ID === ret.AgentID)?.Name ?? "—";
  const storeName = stores.find((s) => s.StoreID === ret.StoreID)?.StoreName ?? "—";

  useEffect(() => {
    if (!ret.OrderID) return;
    setLoadingItems(true);
    getOrderItems(ret.OrderID)
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoadingItems(false));
  }, [ret.OrderID]);

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Undo color="error" fontSize="small" />
          Kthim #{ret.ID}
        </Box>
        <IconButton size="small" onClick={onClose}><Close fontSize="small" /></IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 0 }}>
        {/* Return metadata */}
        <Box sx={{ mb: 2.5 }}>
          <InfoRow label="Data e kthimit" value={ret.CreatedAt ? fmtDateTime(ret.CreatedAt) : "—"} />
          <InfoRow label="Klienti" value={ret.ClientName || "—"} />
          <InfoRow label="Shitësi" value={agentName} />
          <InfoRow label="Dyqani" value={storeName} />
          <InfoRow label="Arsyeja" value={ret.Reason || "—"} />
          <InfoRow
            label="Rimbursim"
            value={ret.Currency === "ALL"
              ? `${Math.round(parseFloat(ret.RefundAmount))} L`
              : `€ ${parseFloat(ret.RefundAmount).toFixed(2)}`}
          />
        </Box>

        {/* Link to original order */}
        {ret.OrderID && (
          <>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
              <Typography fontWeight={600} fontSize={14}>
                Porosi origjinale #{ret.OrderID}
              </Typography>
              <Button
                size="small" variant="outlined" endIcon={<OpenInNew fontSize="small" />}
                onClick={() => { onClose(); navigate(`/order/${ret.OrderID}`); }}
              >
                Shiko porosinë
              </Button>
            </Box>

            {/* Returned products */}
            {loadingItems ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                <CircularProgress size={22} />
              </Box>
            ) : items.length > 0 ? (
              <TableContainer component={Card} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Produkti</TableCell>
                      <TableCell>IMEI</TableCell>
                      <TableCell>Ngjyra</TableCell>
                      <TableCell align="right">Çmimi</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.ID}>
                        <TableCell sx={{ fontWeight: 500 }}>{item.ProductName || "—"}</TableCell>
                        <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>
                          {item.IMEI || "—"}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>{item.Color || "—"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {parseFloat(item.Price || 0).toFixed(2)} {ret.Currency}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary">Nuk u gjetën produkte për këtë porosi.</Typography>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function ReturnsPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = parseInt(localStorage.getItem("StoreID"));

  const [returns, setReturns] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeFilter, setStoreFilter] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    Promise.all([getReturns(), getUsers(), getStores()])
      .then(([r, u, s]) => {
        const visible = isAdmin ? r : r.filter((x) => x.StoreID === myStoreId);
        setReturns(visible);
        setUsers(u);
        setStores(s);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = returns.filter((r) => {
    const storeMatch = !storeFilter || String(r.StoreID) === storeFilter;
    const currMatch = !currencyFilter || r.Currency === currencyFilter;
    return storeMatch && currMatch;
  });

  const grouped = filtered.reduce((acc, r) => {
    const key = r.CreatedAt ? monthKey(r.CreatedAt) : "unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});
  const sortedKeys = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const totalEur = returns.filter((r) => r.Currency === "EUR").reduce((s, r) => s + parseFloat(r.RefundAmount || 0), 0);
  const totalAll = returns.filter((r) => r.Currency === "ALL").reduce((s, r) => s + parseFloat(r.RefundAmount || 0), 0);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader title="Kthimet" subtitle={`${filtered.length} rekorde`} />

      {/* Summary */}
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 3 }}>
        <Card sx={{ flex: "1 1 180px" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <Undo sx={{ color: "error.main", fontSize: 20 }} />
              <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={11}>
                Totali EUR
              </Typography>
            </Box>
            <Typography variant="h4" fontWeight={700} color="error.main">
              {returns.filter((r) => r.Currency === "EUR").length}
            </Typography>
            <Typography variant="caption" color="text.secondary">€ {totalEur.toFixed(2)} total</Typography>
          </CardContent>
        </Card>
        <Card sx={{ flex: "1 1 180px" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <Undo sx={{ color: "warning.main", fontSize: 20 }} />
              <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={11}>
                Totali ALL
              </Typography>
            </Box>
            <Typography variant="h4" fontWeight={700} color="warning.main">
              {returns.filter((r) => r.Currency === "ALL").length}
            </Typography>
            <Typography variant="caption" color="text.secondary">{Math.round(totalAll)} L total</Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
            {isAdmin && (
              <TextField
                label="Dyqani" select value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                sx={{ flex: "1 1 160px" }}
              >
                <MenuItem value="">Të gjithë</MenuItem>
                {stores.map((s) => (
                  <MenuItem key={s.StoreID} value={String(s.StoreID)}>{s.StoreName}</MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              label="Monedha" select value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
              sx={{ flex: "1 1 120px" }}
            >
              <MenuItem value="">Të gjitha</MenuItem>
              <MenuItem value="EUR">EUR</MenuItem>
              <MenuItem value="ALL">ALL</MenuItem>
            </TextField>
            <Button
              variant="outlined" color="inherit"
              onClick={() => { setStoreFilter(""); setCurrencyFilter(""); }}
              sx={{ height: 40 }}
            >
              Pastro
            </Button>
          </Box>
        </CardContent>
      </Card>

      {sortedKeys.length === 0 && (
        <Card>
          <CardContent sx={{ textAlign: "center", py: 6 }}>
            <Typography color="text.secondary">Nuk ka kthime.</Typography>
          </CardContent>
        </Card>
      )}

      {sortedKeys.map((key) => {
        const monthReturns = grouped[key];
        const monthTotalEur = monthReturns.filter((r) => r.Currency === "EUR").reduce((s, r) => s + parseFloat(r.RefundAmount || 0), 0);
        const monthTotalAll = monthReturns.filter((r) => r.Currency === "ALL").reduce((s, r) => s + parseFloat(r.RefundAmount || 0), 0);

        return (
          <Card key={key} sx={{ mb: 2 }}>
            <Box
              sx={{
                px: 3, py: 2,
                borderBottom: "1px solid", borderColor: "divider",
                display: "flex", alignItems: "center", justifyContent: "space-between",
                flexWrap: "wrap", gap: 1.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                <Typography fontWeight={700} fontSize={16}>{monthLabel(key)}</Typography>
                <Chip label={`${monthReturns.length} kthime`} size="small" variant="outlined" />
                <Box sx={{ display: "flex", gap: 1.5 }}>
                  {monthTotalEur > 0 && (
                    <Typography variant="body2" color="error.main">
                      EUR: <strong>€ {monthTotalEur.toFixed(2)}</strong>
                    </Typography>
                  )}
                  {monthTotalAll > 0 && (
                    <Typography variant="body2" color="warning.main">
                      ALL: <strong>{Math.round(monthTotalAll)} L</strong>
                    </Typography>
                  )}
                </Box>
              </Box>
            </Box>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Data</TableCell>
                    <TableCell>Porosi #</TableCell>
                    <TableCell>Klienti</TableCell>
                    {isAdmin && <TableCell>Shitësi</TableCell>}
                    {isAdmin && <TableCell>Dyqani</TableCell>}
                    <TableCell>Arsyeja</TableCell>
                    <TableCell align="right">Rimbursim</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {monthReturns.map((r) => {
                    const agentName = users.find((u) => u.ID === r.AgentID)?.Name ?? "—";
                    const storeName = stores.find((s) => s.StoreID === r.StoreID)?.StoreName ?? "—";
                    return (
                      <TableRow
                        key={r.ID}
                        onClick={() => setSelected(r)}
                        sx={{ cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
                      >
                        <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                          {r.CreatedAt ? fmtDate(r.CreatedAt) : "—"}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>
                          {r.OrderID ? `#${r.OrderID}` : "—"}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{r.ClientName || "—"}</TableCell>
                        {isAdmin && <TableCell>{agentName}</TableCell>}
                        {isAdmin && <TableCell sx={{ color: "text.secondary" }}>{storeName}</TableCell>}
                        <TableCell sx={{ color: "text.secondary", maxWidth: 200 }}>
                          {r.Reason || "—"}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, color: "error.main" }}>
                          {r.Currency === "ALL"
                            ? `${Math.round(parseFloat(r.RefundAmount))} L`
                            : `€ ${parseFloat(r.RefundAmount).toFixed(2)}`}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        );
      })}

      {selected && (
        <ReturnDetailDialog
          ret={selected}
          users={users}
          stores={stores}
          onClose={() => setSelected(null)}
        />
      )}
    </Box>
  );
}
