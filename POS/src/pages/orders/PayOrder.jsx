import { Box, Button, Card, CardContent, TextField, Typography, Alert, CircularProgress, Divider } from "@mui/material";
import useSubmitLock from "../../hooks/useSubmitLock";
import { Payment } from "@mui/icons-material";
import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { getOrder, payOrder } from "../../services/api";
import PageHeader from "../../components/PageHeader";

export default function PayOrderForm() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getOrder(orderId).then(setOrder).catch(console.error);
  }, [orderId]);

  const handlePayment = useSubmitLock(async () => {
    setError("");
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) {
      setError("Shkruani një shumë të vlefshme.");
      return;
    }
    const remaining = parseFloat(order.TotalValue) - parseFloat(order.AmountPaid);
    if (parsed > remaining) {
      setError(`Shuma e paguar nuk mund të kalojë shumën e mbetur (${remaining.toFixed(2)} ${order.Currency}).`);
      return;
    }
    setLoading(true);
    try {
      await payOrder(orderId, parsed);
      navigate("/orders");
    } catch (err) {
      setError(err.message || "Gabim gjatë pagesës.");
    } finally {
      setLoading(false);
    }
  });

  if (!order) return (
    <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
      <CircularProgress />
    </Box>
  );

  const remaining = (parseFloat(order.TotalValue) - parseFloat(order.AmountPaid)).toFixed(2);

  return (
    <Box sx={{ maxWidth: 480, mx: "auto" }}>
      <PageHeader title={`Pagesa — Porosi #${orderId}`} />

      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing="0.05em" mb={1.5}>
            Detajet e Porosisë
          </Typography>

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5, mb: 2 }}>
            <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2 }}>
              <Typography variant="caption" color="text.secondary">Totali</Typography>
              <Typography fontWeight={700}>{order.TotalValue} {order.Currency}</Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2 }}>
              <Typography variant="caption" color="text.secondary">Paguar</Typography>
              <Typography fontWeight={700} color="success.main">{order.AmountPaid} {order.Currency}</Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: "rgba(234,179,8,0.16)", borderRadius: 2, gridColumn: "span 2" }}>
              <Typography variant="caption" color="text.secondary">Mbetur pa paguar</Typography>
              <Typography fontWeight={700} color="warning.dark" fontSize={18}>{remaining} {order.Currency}</Typography>
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />

          {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>{error}</Alert>}

          <TextField
            fullWidth
            label={`Shuma që do të paguhet (max ${remaining} ${order.Currency})`}
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputProps={{ min: 0, max: remaining, step: "0.01" }}
            sx={{ mb: 2.5 }}
          />

          <Button
            fullWidth
            variant="contained"
            size="large"
            startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <Payment />}
            onClick={handlePayment}
            disabled={loading || !amount}
            sx={{ py: 1.25 }}
          >
            Paguaj
          </Button>
        </CardContent>
      </Card>
    </Box>
  );
}
