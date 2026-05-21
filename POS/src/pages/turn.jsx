import React, { useEffect, useState } from "react";
import {
  Box, Typography, Button, Card, CardContent, CircularProgress,
  Snackbar, Alert, Divider, Grid, Chip,
} from "@mui/material";
import { LockOpen, Lock, ShoppingCart, LocalShipping } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { getCurrentTurn, getAllTurns, closeTurn, getTurnSales, getTurnSupplies } from "../services/api";
import PageHeader from "../components/PageHeader";

const TurnPage = () => {
  const [turnData, setTurnData] = useState(null);
  const [allTurns, setAllTurns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const userId = localStorage.getItem("ID");
  const navigate = useNavigate();

  const fetchTurnData = async () => {
    const turn = await getCurrentTurn(userId);
    setTurnData(turn);
  };

  const fetchAllTurns = async () => {
    const turns = await getAllTurns(userId);
    setAllTurns(turns ?? []);
  };

  const fetchOrdersAndSupplies = async () => {
    if (!turnData?.TurnID) return;
    const [o, s] = await Promise.all([getTurnSales(turnData.TurnID), getTurnSupplies(turnData.TurnID)]);
    setOrders(o);
    setSupplies(s);
  };

  const handleCloseTurn = async () => {
    try {
      await closeTurn(userId);
      setSnackbar({ open: true, message: "Turni u mbyll me sukses.", severity: "success" });
      setTurnData(null);
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      localStorage.removeItem("Turn");
      await fetchAllTurns();
      navigate("/login");
    } catch (err) {
      const msg = err.message?.includes("No open turn") ? "Nuk u gjet asnjë turn aktiv." : err.message || "Gabim gjatë mbylljes.";
      setSnackbar({ open: true, message: msg, severity: "error" });
    }
  };

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }
    Promise.all([fetchTurnData(), fetchAllTurns()]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (turnData) fetchOrdersAndSupplies();
  }, [turnData]);

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <PageHeader title="Turnet" subtitle="Menaxho turnin aktiv dhe historikun" />

      {/* Active turn */}
      {turnData ? (
        <Card sx={{ mb: 3, border: "1px solid #bbf7d0", bgcolor: "#f0fdf4" }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LockOpen color="success" />
                <Typography fontWeight={700} color="success.dark">Turni Aktiv</Typography>
                <Chip label="Open" color="success" size="small" />
              </Box>
              <Button variant="contained" color="error" startIcon={<Lock />} onClick={handleCloseTurn}>
                Mbyll Turnin
              </Button>
            </Box>

            <Grid container spacing={2}>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, border: "1px solid #dcfce7" }}>
                  <Typography variant="caption" color="text.secondary">Xhiro EUR</Typography>
                  <Typography fontWeight={700} fontSize={18}>€ {turnData.Balance}</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, border: "1px solid #dcfce7" }}>
                  <Typography variant="caption" color="text.secondary">Xhiro ALL</Typography>
                  <Typography fontWeight={700} fontSize={18}>{turnData.ALL_Balance} L</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, border: "1px solid #dcfce7" }}>
                  <Typography variant="caption" color="text.secondary">Hapur Nga</Typography>
                  <Typography fontWeight={600} fontSize={14}>{new Date(turnData.OpenedAt).toLocaleString()}</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, border: "1px solid #dcfce7" }}>
                  <Typography variant="caption" color="text.secondary">Dyqani</Typography>
                  <Typography fontWeight={600} fontSize={14}>{turnData.stores?.StoreName ?? `#${turnData.StoreID}`}</Typography>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      ) : (
        <Card sx={{ mb: 3, border: "1px solid #fee2e2", bgcolor: "#fff7f7", p: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Lock color="error" />
            <Typography color="error.main" fontWeight={600}>Nuk ka turn aktiv.</Typography>
          </Box>
        </Card>
      )}

      {/* Sales & Supplies for active turn */}
      {turnData && (
        <Grid container spacing={2.5} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Card sx={{ height: "100%" }}>
              <CardContent sx={{ p: 0 }}>
                <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid #f1f5f9" }}>
                  <ShoppingCart fontSize="small" color="success" />
                  <Typography fontWeight={600}>Shitjet ({orders.length})</Typography>
                </Box>
                <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                  {orders.length === 0 ? (
                    <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka shitje.</Typography>
                  ) : orders.map((order, i) => (
                    <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid #f8fafc" }}>
                      <Typography fontWeight={600}>{order.AmountPaid} {order.Currency}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {order.Products?.join(", ") || "Pa produkte"}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card sx={{ height: "100%" }}>
              <CardContent sx={{ p: 0 }}>
                <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid #f1f5f9" }}>
                  <LocalShipping fontSize="small" color="error" />
                  <Typography fontWeight={600}>Blerjet ({supplies.length})</Typography>
                </Box>
                <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                  {supplies.length === 0 ? (
                    <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka blerje.</Typography>
                  ) : supplies.map((supply, i) => (
                    <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid #f8fafc" }}>
                      <Typography fontWeight={600}>{supply.SupplyValue} {supply.SupplyCurrency}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {supply.Products?.join(", ") || "Pa produkte"}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      <Divider sx={{ my: 3 }} />

      {/* Turn history */}
      <Typography fontWeight={700} fontSize={18} mb={2} color="#0f172a">
        Historiku i Turneve
      </Typography>

      <Grid container spacing={2}>
        {allTurns.map((turn, i) => (
          <Grid item xs={12} sm={6} lg={4} key={i}>
            <Card>
              <CardContent>
                <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                  <Typography fontWeight={600} fontSize={14}>Turn #{i + 1}</Typography>
                  <Chip
                    label={turn.ClosedAt ? "Closed" : "Open"}
                    size="small"
                    color={turn.ClosedAt ? "default" : "success"}
                    variant="outlined"
                  />
                </Box>
                <Typography variant="caption" color="text.secondary" display="block">
                  Hapur: {new Date(turn.OpenedAt).toLocaleString()}
                </Typography>
                {turn.ClosedAt && (
                  <Typography variant="caption" color="text.secondary" display="block">
                    Mbyllur: {new Date(turn.ClosedAt).toLocaleString()}
                  </Typography>
                )}
                <Box sx={{ display: "flex", gap: 2, mt: 1 }}>
                  <Typography variant="body2" fontWeight={600}>€ {turn.Balance}</Typography>
                  <Typography variant="body2" fontWeight={600} color="text.secondary">{turn.ALL_Balance} L</Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
        {allTurns.length === 0 && (
          <Grid item xs={12}>
            <Typography color="text.secondary">Nuk ka historik turnesh.</Typography>
          </Grid>
        )}
      </Grid>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TurnPage;
