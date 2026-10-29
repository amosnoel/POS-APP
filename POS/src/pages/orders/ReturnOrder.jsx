import { useEffect, useState } from "react";
import useSubmitLock from "../../hooks/useSubmitLock";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress,
  Divider, Snackbar, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Undo } from "@mui/icons-material";
import { getOrder, getOrderItems, processReturn } from "../../services/api";
import PageHeader from "../../components/PageHeader";

export default function ReturnOrder() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [reason, setReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "info" });

  useEffect(() => {
    Promise.all([getOrder(orderId), getOrderItems(orderId)])
      .then(([o, i]) => { setOrder(o); setItems(i); })
      .catch(console.error);
  }, [orderId]);

  const toggleItem = (item) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(item.ID) ? next.delete(item.ID) : next.add(item.ID);
      const selected = items.filter((i) => next.has(i.ID));
      setRefundAmount(selected.reduce((s, i) => s + (parseFloat(i.Price) || 0), 0).toFixed(2));
      return next;
    });
  };

  const handleSubmit = useSubmitLock(async () => {
    if (selectedIds.size === 0) {
      setSnackbar({ open: true, message: "Zgjidhni të paktën një produkt.", severity: "warning" });
      return;
    }
    if (!reason.trim()) {
      setSnackbar({ open: true, message: "Shkruani arsyen e kthimit.", severity: "warning" });
      return;
    }
    setLoading(true);
    try {
      const selected = items.filter((i) => selectedIds.has(i.ID));
      await processReturn({
        OrderID:      order.ID,
        ClientName:   order.ClientName,
        RefundAmount: refundAmount,
        Currency:     order.Currency,
        Reason:       reason,
        StoreID:      order.StoreID,
        AgentID:      localStorage.getItem("ID"),
        TurnID:       order.TurnID,
        items:        selected.map((i) => ({
          ProductID:   i.ProductID ?? null,
          ProductName: i.ProductName,
          Price:       i.Price,
          Color:       i.Color ?? null,
          Storage:     i.Storage ?? null,
          IMEI:        i.IMEI ?? null,
          Currency:    order.Currency,
          SalePrice:   i.Price,
          SupplierID:  i.SupplierID ?? null,
        })),
      });
      setSnackbar({ open: true, message: "Kthimi u procesua me sukses!", severity: "success" });
      setTimeout(() => navigate("/orders"), 1200);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
    } finally {
      setLoading(false);
    }
  });

  if (!order) return (
    <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
      <CircularProgress />
    </Box>
  );

  return (
    <Box sx={{ maxWidth: 700, mx: "auto" }}>
      <PageHeader title={`Kthe Porosi #${order.ID}`} subtitle={order.ClientName} />

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 1.5, mb: 2 }}>
            <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
              <Typography variant="caption" color="text.secondary">Totali</Typography>
              <Typography fontWeight={700}>{order.TotalValue} {order.Currency}</Typography>
            </Box>
            <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
              <Typography variant="caption" color="text.secondary">Paguar</Typography>
              <Typography fontWeight={700} color="success.main">{order.AmountPaid} {order.Currency}</Typography>
            </Box>
            <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
              <Typography variant="caption" color="text.secondary">Statusi</Typography>
              <Typography fontWeight={700}>{order.Status}</Typography>
            </Box>
          </Box>

          <Typography variant="subtitle2" fontWeight={600} mb={1}>
            Zgjidhni produktet për kthim
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>Produkti</TableCell>
                  <TableCell>Ngjyra</TableCell>
                  <TableCell>Memoria</TableCell>
                  <TableCell align="right">Çmimi</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow
                    key={item.ID}
                    onClick={() => toggleItem(item)}
                    sx={{ cursor: "pointer", userSelect: "none" }}
                  >
                    <TableCell padding="checkbox">
                      <Checkbox checked={selectedIds.has(item.ID)} size="small" />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{item.ProductName}</TableCell>
                    <TableCell>{item.Color || "—"}</TableCell>
                    <TableCell>{item.Storage || "—"}</TableCell>
                    <TableCell align="right">{item.Price} {order.Currency}</TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 3, color: "text.secondary" }}>
                      Nuk u gjetën artikuj për këtë porosi.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField
            label="Shuma e rimbursimit"
            type="number"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            helperText="Ndryshohet automatikisht nga produktet e zgjedhura, por mund ta editoni."
            inputProps={{ min: 0, step: "0.01" }}
          />
          <TextField
            label="Arsyeja e kthimit"
            multiline
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="p.sh. Defekt, ndryshim mendimi, produkt i gabuar..."
            fullWidth
          />
          <Divider />
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <Button variant="outlined" color="inherit" onClick={() => navigate("/orders")} disabled={loading}>
              Anulo
            </Button>
            <Button
              variant="contained"
              color="error"
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <Undo />}
              onClick={handleSubmit}
              disabled={loading || selectedIds.size === 0}
            >
              Konfirmo Kthimin
            </Button>
          </Box>
        </CardContent>
      </Card>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
