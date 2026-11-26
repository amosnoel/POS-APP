import { useState } from "react";
import {
  Box, Button, Card, CardContent, Chip, CircularProgress,
  InputAdornment, TextField, Typography,
} from "@mui/material";
import {
  CheckCircle, Cancel, Search, Inventory2Outlined, LocalMall,
  MiscellaneousServices, LocalShipping, Build,
} from "@mui/icons-material";
import { fmtDateTime } from "../lib/date";
import { getImeiHistory } from "../services/api";
import PageHeader from "../components/PageHeader";

function Section({ icon, title, color, count, children }) {
  if (!count) return null;
  return (
    <Box mb={3}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
        {icon}
        <Typography fontWeight={700} fontSize={15}>{title}</Typography>
        <Chip label={count} size="small" color={color} />
      </Box>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>{children}</Box>
    </Box>
  );
}

function Row({ children }) {
  return (
    <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
      {children}
    </Box>
  );
}

const SERVICE_STATUS_LABEL = { at_service: "Në servis", returned: "Kthyer nga servisi" };
const CLIENT_SERVICE_STATUS_COLOR = { completed: "success", in_progress: "info", pending: "warning" };

export default function ProductHistoryPage() {
  const [imei, setImei] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [searchedFor, setSearchedFor] = useState("");

  const handleSearch = async () => {
    const q = imei.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await getImeiHistory(q);
      setResult(data);
      setSearchedFor(q);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const total = result
    ? result.stock.length + result.sold.length + result.service.length + result.supply.length + result.clientService.length
    : 0;
  const isInStock = result?.stock.length > 0;
  const wasSold = result?.sold.length > 0;
  const inService = result?.service.some((s) => s.Status === "at_service");
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  // Buy price for a sold item: taken from the supply record with the same IMEI
  const buyPriceByImei = Object.fromEntries(
    (result?.supply ?? []).filter((sp) => sp.IMEI).map((sp) => [sp.IMEI, sp])
  );

  return (
    <Box>
      <PageHeader
        title="Historiku i Produktit"
        subtitle="Kërko sipas IMEI për të parë origjinën, shitjen, servisin dhe gjendjen aktuale të një produkti"
      />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Shkruaj IMEI-n e plotë ose një pjesë të tij..."
              value={imei}
              onChange={(e) => setImei(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              autoFocus
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
              }}
            />
            <Button variant="contained" onClick={handleSearch} disabled={!imei.trim() || loading}>
              {loading ? <CircularProgress size={18} color="inherit" /> : "Kërko"}
            </Button>
          </Box>
          {error && <Typography color="error" fontSize={13} mt={1.5}>{error}</Typography>}
        </CardContent>
      </Card>

      {result && (
        <Card>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            <Typography fontWeight={700} fontSize={15}>IMEI: {searchedFor}</Typography>
            {isInStock && <Chip icon={<CheckCircle />} label="Në stok" color="success" size="small" />}
            {inService && <Chip icon={<Build />} label="Në servis" color="warning" size="small" />}
            {!isInStock && !inService && wasSold && <Chip icon={<Cancel />} label="I shitur" color="error" size="small" />}
            {total === 0 && <Chip label="Nuk u gjet asnjë rekord" size="small" />}
          </Box>

          <CardContent sx={{ p: 3 }}>
            <Section
              icon={<Inventory2Outlined fontSize="small" color="primary" />}
              title="Stoku Aktual" color="primary" count={result.stock.length}
            >
              {result.stock.map((p) => (
                <Row key={p.ID}>
                  <Typography fontWeight={600} fontSize={14}>{p.Name} · {p.Color} · {p.Storage}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    IMEI: {p.IMEI || "—"} ·{isAdmin && ` Çmimi blerje: ${p.Price} ${p.Currency} ·`} Çmimi shitje: {p.SalePrice} {p.Currency} · Dyqani: {p.stores?.StoreName || "—"}
                  </Typography>
                </Row>
              ))}
            </Section>

            <Section
              icon={<LocalShipping fontSize="small" color="secondary" />}
              title="Origjina — Furnizimi" color="secondary" count={result.supply.length}
            >
              {result.supply.map((sp) => (
                <Row key={sp.ID}>
                  <Typography fontWeight={600} fontSize={14}>{sp.Name} · {sp.Color} · {sp.Storage}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    IMEI: {sp.IMEI || "—"} · Furnitor: {sp.supply?.SupplierName || "—"} ·{isAdmin && ` Çmimi blerje: ${sp.Price ?? "—"} ${sp.Currency || ""} ·`} Data: {sp.supply?.Date ? fmtDateTime(sp.supply.Date) : "—"} · Dyqani: {sp.stores?.StoreName || "—"}
                  </Typography>
                </Row>
              ))}
            </Section>

            <Section
              icon={<LocalMall fontSize="small" color="success" />}
              title="Historia e Shitjeve" color="success" count={result.sold.length}
            >
              {result.sold.map((item) => {
                const bought = buyPriceByImei[item.IMEI];
                return (
                <Row key={item.ID}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography fontWeight={600} fontSize={14}>Porosi #{item.orders?.ID ?? item.OrderID}</Typography>
                    {item.orders?.Status && (
                      <Chip
                        label={item.orders.Status === "Returned" ? "Kthyer" : item.orders.Status === "Paid" ? "Paguar" : "E papaguar"}
                        size="small"
                        color={item.orders.Status === "Returned" ? "warning" : item.orders.Status === "Paid" ? "success" : "default"}
                        variant="outlined"
                      />
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    Klient: {item.orders?.ClientName || "—"} · Data: {item.orders?.OrderDate ? fmtDateTime(item.orders.OrderDate) : "—"} ·{" "}
                    {isAdmin && <>Çmimi blerje: {bought ? `${bought.Price} ${bought.Currency || ""}` : "—"} · Çmimi shitje: </>}{!isAdmin && "Çmimi: "}{parseFloat(item.Price || 0).toFixed(2)} {item.orders?.Currency || ""} · Dyqani: {item.orders?.stores?.StoreName || "—"}
                  </Typography>
                </Row>
                );
              })}
            </Section>

            <Section
              icon={<MiscellaneousServices fontSize="small" color="warning" />}
              title="Servis Stoku" color="warning" count={result.service.length}
            >
              {result.service.map((s) => (
                <Row key={s.ID}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography fontWeight={600} fontSize={14}>{s.ProductName || "Pajisje"}</Typography>
                    <Chip label={SERVICE_STATUS_LABEL[s.Status] || s.Status} size="small" color={s.Status === "at_service" ? "warning" : "default"} variant="outlined" />
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    IMEI: {s.IMEI || "—"} · Arsyeja: {s.Reason || "—"} · Dërguar: {s.SentDate ? fmtDateTime(s.SentDate) : "—"}
                    {s.ReturnDate ? ` · Kthyer: ${fmtDateTime(s.ReturnDate)}` : ""} · Dyqani: {s.stores?.StoreName || "—"}
                  </Typography>
                </Row>
              ))}
            </Section>

            <Section
              icon={<MiscellaneousServices fontSize="small" color="info" />}
              title="Shërbime Klientësh" color="info" count={result.clientService.length}
            >
              {result.clientService.map((s) => (
                <Row key={s.ID}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography fontWeight={600} fontSize={14}>{s.ClientName} — {s.DeviceName}</Typography>
                    <Chip label={s.Status} size="small" color={CLIENT_SERVICE_STATUS_COLOR[s.Status] || "default"} variant="outlined" />
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    IMEI: {s.IMEI || "—"} · Problemi: {s.Problem || "—"} · Data: {s.CreatedAt ? fmtDateTime(s.CreatedAt) : "—"} · Dyqani: {s.stores?.StoreName || "—"}
                  </Typography>
                </Row>
              ))}
            </Section>

            {total === 0 && (
              <Typography color="text.secondary" textAlign="center" py={2}>
                Nuk u gjet asnjë rekord për këtë IMEI.
              </Typography>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
