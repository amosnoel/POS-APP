import { useEffect, useMemo, useState } from "react";
import { Handshake } from "@mui/icons-material";
import {
  Alert, Box, Card, CardContent, Chip, CircularProgress, MenuItem, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { getSupplierPayments } from "../services/api";
import { fmtDateTime } from "../lib/date";
import PageHeader from "../components/PageHeader";

const fmt = (n) => Number(n ?? 0).toFixed(2);

export default function SupplierPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [supplier, setSupplier] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    getSupplierPayments()
      .then(setPayments)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const supplierNames = useMemo(
    () => [...new Set(payments.map((p) => p.SupplierName).filter(Boolean))].sort(),
    [payments]
  );

  const rows = useMemo(() => {
    const fromT = from ? new Date(`${from}T00:00:00`).getTime() : null;
    const toT = to ? new Date(`${to}T23:59:59.999`).getTime() : null;
    return payments.filter((p) => {
      if (supplier !== "all" && p.SupplierName !== supplier) return false;
      const t = new Date(p.PaidAt).getTime();
      if (fromT && t < fromT) return false;
      if (toT && t > toT) return false;
      return true;
    });
  }, [payments, supplier, from, to]);

  const totals = rows.reduce(
    (acc, p) => {
      if (p.Currency === "EUR") acc.eur += Number(p.Amount);
      else if (p.Currency === "ALL") acc.all += Number(p.Amount);
      return acc;
    },
    { eur: 0, all: 0 }
  );

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Historiku i Pagesave"
        subtitle={`${rows.length} pagesa drejtuar furnitorëve`}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: "flex", gap: 2, mb: 3, flexWrap: "wrap" }}>
        <Card sx={{ flex: "1 1 160px" }}>
          <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              Paguar EUR
            </Typography>
            <Typography variant="h5" fontWeight={700}>{fmt(totals.eur)} €</Typography>
          </CardContent>
        </Card>
        <Card sx={{ flex: "1 1 160px" }}>
          <CardContent sx={{ py: 2, "&:last-child": { pb: 2 } }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              Paguar ALL
            </Typography>
            <Typography variant="h5" fontWeight={700}>{fmt(totals.all)} L</Typography>
          </CardContent>
        </Card>
      </Box>

      <Box sx={{ display: "flex", gap: 2, mb: 2, flexWrap: "wrap" }}>
        <TextField select size="small" label="Furnitori" value={supplier}
          onChange={(e) => setSupplier(e.target.value)} sx={{ minWidth: 200 }}>
          <MenuItem value="all">Të gjithë</MenuItem>
          {supplierNames.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="Nga" value={from}
          onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField size="small" type="date" label="Deri" value={to}
          onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
      </Box>

      {rows.length === 0 ? (
        <Box sx={{ textAlign: "center", py: 8 }}>
          <Handshake sx={{ fontSize: 48, color: "text.disabled", mb: 2 }} />
          <Typography color="text.secondary" fontWeight={600}>Nuk ka pagesa për t'u shfaqur</Typography>
        </Box>
      ) : (
        <TableContainer component={Card}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Data dhe Ora</TableCell>
                <TableCell>Furnitori</TableCell>
                <TableCell>Furnizimi</TableCell>
                <TableCell>Dyqani</TableCell>
                <TableCell>Paguar nga</TableCell>
                <TableCell align="right">Shuma</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.PaymentID} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{fmtDateTime(p.PaidAt)}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{p.SupplierName ?? "—"}</TableCell>
                  <TableCell>
                    {p.IsAdvance ? (
                      <>
                        <Chip size="small" color="info" label="Paradhënie" />
                        {p.Note && <Typography variant="caption" color="text.secondary" display="block">{p.Note}</Typography>}
                      </>
                    ) : `#${p.SupplyID}`}
                  </TableCell>
                  <TableCell>{p.stores?.StoreName ?? p.StoreID ?? "—"}</TableCell>
                  <TableCell>{p.users?.Name ?? "—"}</TableCell>
                  <TableCell align="right">
                    <Chip size="small" color="success" variant="outlined"
                      label={`${fmt(p.Amount)} ${p.Currency === "EUR" ? "€" : "L"}`} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
