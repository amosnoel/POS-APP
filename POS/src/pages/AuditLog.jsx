import {
  Box, Button, Card, CardContent, Chip, CircularProgress, Divider,
  InputAdornment, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { fmtDateTime } from "../lib/date";
import { Refresh, Search, CheckCircle, Cancel } from "@mui/icons-material";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { lookupImei } from "../services/api";
import PageHeader from "../components/PageHeader";

const ACTION_LABEL = {
  create_order:          "Porosi e re",
  add_supply:            "Furnizim i ri",
  update_request:        "Kërkesë e përditësuar",
  process_return:        "Kthim produkti",
  add_expense:           "Shpenzim i shtuar",
  add_currency_exchange:    "Këmbim valute",
  cancel_currency_exchange: "Këmbim valute i fshirë",
  create_client_service: "Shërbim i ri",
  pay_client_service:    "Shërbim i paguar",
  update_client_service: "Shërbim i ndryshuar",
  return_supply_product: "Produkt i kthyer",
  update_order:          "Porosi e ndryshuar",
  update_order_item:     "Artikull i ndryshuar",
  update_supply:         "Furnizim i ndryshuar",
  update_supply_product: "Produkt furnizimi i ndryshuar",
  give_supplier_advance:   "Paradhënie furnitorit",
  apply_supplier_advance:  "Paradhënie e përdorur",
  cancel_supplier_advance: "Paradhënie e anuluar",
  update_weekly_pattern:  "Orari javor i ndryshuar",
  set_schedule_override:  "Ditë orari e ndryshuar",
  create_schedule_request: "Kërkesë orari e re",
  review_schedule_request: "Kërkesë orari e shqyrtuar",
  accept_online_order:    "Porosi online e pranuar",
  reject_online_order:    "Porosi online e refuzuar",
};

const ACTION_COLOR = {
  create_order:          "success",
  add_supply:            "primary",
  update_request:        "info",
  process_return:        "warning",
  add_expense:           "error",
  add_currency_exchange:    "info",
  cancel_currency_exchange: "error",
  create_client_service: "info",
  pay_client_service:    "success",
  update_client_service: "info",
  return_supply_product: "warning",
  update_order:          "info",
  update_order_item:     "info",
  update_supply:         "info",
  update_supply_product: "info",
  give_supplier_advance:   "warning",
  apply_supplier_advance:  "success",
  cancel_supplier_advance: "error",
  update_weekly_pattern:  "info",
  set_schedule_override:  "info",
  create_schedule_request: "warning",
  review_schedule_request: "success",
  accept_online_order:    "success",
  reject_online_order:    "error",
};

function formatDetails(details) {
  if (!details || typeof details !== "object") return "—";
  const parts = [];
  if (details.clientName)      parts.push(`Klient: ${details.clientName}`);
  if (details.supplierName)    parts.push(`Furnitor: ${details.supplierName}`);
  if (details.total != null)   parts.push(`Total: ${parseFloat(details.total).toFixed(2)}`);
  if (details.amount != null)  parts.push(`Shumë: ${parseFloat(details.amount).toFixed(2)}`);
  if (details.category)        parts.push(`Kategori: ${details.category}`);
  if (details.status)          parts.push(`Statusi: ${details.status}`);
  if (details.orderId != null) parts.push(`Porosi #${details.orderId}`);
  if (details.deviceName)      parts.push(`Pajisja: ${details.deviceName}`);
  if (details.price != null)   parts.push(`Çmimi: ${parseFloat(details.price).toFixed(2)}`);
  if (details.turnId != null)  parts.push(`Turn #${details.turnId}`);
  if (details.imei)            parts.push(`IMEI: ${details.imei}`);
  return parts.length ? parts.join(" · ") : JSON.stringify(details);
}

function ImeiResult({ result }) {
  const { inStock, supplyRows, orderItems, orders } = result;

  const orderById = {};
  for (const o of orders) orderById[o.ID] = o;

  const isInStock = inStock.length > 0;
  const wasSold   = orderItems.length > 0;

  return (
    <Card sx={{ mb: 3, border: "1px solid", borderColor: "divider" }}>
      <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 2 }}>
        <Typography fontWeight={700} fontSize={15}>Gjurmimi i Produktit</Typography>
        {isInStock
          ? <Chip icon={<CheckCircle />} label="Në stok" color="success" size="small" />
          : wasSold
            ? <Chip icon={<Cancel />} label="I shitur" color="error" size="small" />
            : <Chip label="Nuk u gjet në stok" color="default" size="small" />
        }
      </Box>

      <CardContent sx={{ p: 3, display: "flex", flexDirection: "column", gap: 3 }}>

        {/* Current stock info */}
        {isInStock && (
          <Box>
            <Typography variant="caption" fontWeight={700} color="text.secondary" textTransform="uppercase" fontSize={11}>
              Gjendja aktuale — Në stok
            </Typography>
            {inStock.map((p) => (
              <Box key={p.ID} sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography fontWeight={600}>{p.Name} · {p.Color} · {p.Storage}</Typography>
                <Typography variant="caption" color="text.secondary">
                  IMEI: {p.IMEI || "—"} · Çmimi blerje: {p.Price} {p.Currency} · Çmimi shitje: {p.SalePrice} {p.Currency}
                </Typography>
              </Box>
            ))}
          </Box>
        )}

        {/* Supply origin */}
        {supplyRows.length > 0 && (
          <Box>
            <Typography variant="caption" fontWeight={700} color="text.secondary" textTransform="uppercase" fontSize={11}>
              Origjina — Furnizimi
            </Typography>
            {supplyRows.map((sp, i) => (
              <Box key={i} sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography fontWeight={600}>{sp.Name} · {sp.Color} · {sp.Storage}</Typography>
                <Typography variant="caption" color="text.secondary">
                  IMEI: {sp.IMEI || "—"} · Furnitor: {sp.supply?.SupplierName || "—"} · Data: {sp.supply?.Date ? fmtDateTime(sp.supply.Date) : "—"} · Dyqani: {sp.stores?.StoreName || "—"}
                </Typography>
              </Box>
            ))}
          </Box>
        )}

        {/* Sale history */}
        {wasSold && (
          <Box>
            <Typography variant="caption" fontWeight={700} color="text.secondary" textTransform="uppercase" fontSize={11}>
              Historia e Shitjeve
            </Typography>
            {orderItems.map((item) => {
              const order = orderById[item.OrderID];
              return (
                <Box key={item.ID} sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography fontWeight={600}>Porosi #{item.OrderID}</Typography>
                    {order && (
                      <Chip
                        label={order.Status === "Returned" ? "Kthyer" : order.Status === "Paid" ? "Paguar" : "E papaguar"}
                        size="small"
                        color={order.Status === "Returned" ? "warning" : order.Status === "Paid" ? "success" : "default"}
                        variant="outlined"
                      />
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {order ? `Klient: ${order.ClientName} · Data: ${fmtDateTime(order.OrderDate)} · Çmimi: ${parseFloat(item.Price || 0).toFixed(2)} ${order.Currency} · Dyqani: ${order.stores?.StoreName || "—"}` : `Çmimi: ${parseFloat(item.Price || 0).toFixed(2)}`}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        )}

        {supplyRows.length === 0 && orderItems.length === 0 && !isInStock && (
          <Typography color="text.secondary">Nuk u gjet asnjë rekord për këtë IMEI.</Typography>
        )}
      </CardContent>
    </Card>
  );
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [imeiQuery, setImeiQuery] = useState("");
  const [imeiResult, setImeiResult] = useState(null);
  const [imeiLoading, setImeiLoading] = useState(false);
  const [imeiError, setImeiError] = useState(null);

  const load = async () => {
    setError(null);
    setLoading(true);
    const { data, error: err } = await supabase
      .from("audit_log")
      .select('*, users("Name")')
      .order('"CreatedAt"', { ascending: false })
      .limit(200);
    setLoading(false);
    if (err) { setError(err.message); return; }
    setLogs(data ?? []);
  };

  const handleImeiSearch = async () => {
    if (!imeiQuery.trim()) return;
    setImeiResult(null);
    setImeiError(null);
    setImeiLoading(true);
    try {
      const result = await lookupImei(imeiQuery);
      setImeiResult(result);
    } catch (e) {
      setImeiError(e.message);
    } finally {
      setImeiLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <Box>
      <PageHeader title="Regjistri i Veprimeve" subtitle="Historiku i 200 veprimeve të fundit">
        <Button startIcon={<Refresh />} variant="outlined" size="small" onClick={load}>
          Rifresko
        </Button>
      </PageHeader>

      {/* IMEI lookup */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography fontWeight={600} fontSize={14} mb={1.5}>Kërko me IMEI</Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              fullWidth size="small"
              placeholder="Shkruaj IMEI-n e produktit..."
              value={imeiQuery}
              onChange={(e) => setImeiQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleImeiSearch()}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
              }}
            />
            <Button variant="contained" onClick={handleImeiSearch} disabled={!imeiQuery.trim() || imeiLoading}>
              {imeiLoading ? <CircularProgress size={18} color="inherit" /> : "Kërko"}
            </Button>
          </Box>
          {imeiError && <Typography color="error" fontSize={13} mt={1}>{imeiError}</Typography>}
        </CardContent>
      </Card>

      {imeiResult && <ImeiResult result={imeiResult} />}

      <Divider sx={{ mb: 3 }} />

      {error && (
        <Typography color="error" sx={{ mb: 2, fontSize: 13 }}>
          Gabim: {error}
        </Typography>
      )}

      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Data</TableCell>
                  <TableCell>Përdoruesi</TableCell>
                  <TableCell>Veprimi</TableCell>
                  <TableCell>Detaje</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.ID}>
                    <TableCell sx={{ color: "text.secondary", fontSize: 12, whiteSpace: "nowrap" }}>
                      {log.CreatedAt ? fmtDateTime(log.CreatedAt) : "—"}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>
                      {log.users?.Name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={ACTION_LABEL[log.Action] ?? log.Action}
                        size="small"
                        color={ACTION_COLOR[log.Action] ?? "default"}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell sx={{ fontSize: 13, color: "text.secondary" }}>
                      {formatDetails(log.Details)}
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && logs.length === 0 && !error && (
                  <TableRow>
                    <TableCell colSpan={4} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka regjistra.
                    </TableCell>
                  </TableRow>
                )}
                {loading && (
                  <TableRow>
                    <TableCell colSpan={4} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Duke ngarkuar...
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
}
