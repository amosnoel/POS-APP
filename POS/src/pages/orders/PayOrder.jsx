import {
  AppBar,
  Box,
  Button,
  Container,
  IconButton,
  Paper,
  TextField,
  Toolbar,
  Typography
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PaymentIcon from "@mui/icons-material/Payment";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { useState, useEffect } from "react";

export default function PayOrderForm() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [amount, setAmount] = useState("");

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const res = await axios.get(`http://localhost:5000/order/${orderId}`);
        setOrder(res.data);
      } catch (err) {
        console.error("Failed to load order:", err);
      }
    };
    fetchOrder();
  }, [orderId]);

  const handlePayment = async () => {
    try {
      await axios.post(`http://localhost:5000/pay-order`, {
        order_id: orderId,
        amount: parseFloat(amount),
      });
      alert("Pagesa u krye me sukses!");
      navigate("/orders");
    } catch (err) {
      console.error("Payment failed:", err);
      alert("Gabim gjatë pagesës");
    }
  };

  if (!order) return <Typography sx={{ m: 4 }}>Duke u ngarkuar...</Typography>;

  return (
    <>
      <AppBar position="static" color="primary" elevation={3}>
        <Toolbar>
          <IconButton edge="start" color="inherit" onClick={() => navigate(-1)}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            Pagesa për Porosi #{orderId}
          </Typography>
          <PaymentIcon />
        </Toolbar>
      </AppBar>

      <Container maxWidth="sm">
        <Paper sx={{ p: 4, mt: 4, borderRadius: 3, boxShadow: 4 }}>
          <Typography variant="h6" gutterBottom color="primary">
            Detajet e Porosisë
          </Typography>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body1">
              <strong>Totali:</strong> {order.TotalValue} {order.Currency}
            </Typography>
            <Typography variant="body1">
              <strong>Paguar:</strong> {order.AmountPaid}
            </Typography>
            <Typography variant="body1">
              <strong>Memoria:</strong> {order.Memory}
            </Typography>
          </Box>
          <TextField
            fullWidth
            label="Shuma që do të paguhet"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            sx={{ mt: 2 }}
          />
          <Button
            fullWidth
            variant="contained"
            color="success"
            onClick={handlePayment}
            sx={{ mt: 3, py: 1.5 }}
          >
            Paguaj
          </Button>
        </Paper>
      </Container>
    </>
  );
}
