import { useEffect, useState } from "react";
import { Box, Card, CardContent, Typography, Button, Chip, CircularProgress } from "@mui/material";
import { ShoppingCart, Inventory2Outlined, LockOpen, Lock, Add } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { getOpenStoreTurn, getOrders, getProducts } from "../services/api";

function StatCard({ icon, label, value, color, sub }) {
  return (
    <Card sx={{ flex: "1 1 160px" }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={11} letterSpacing="0.05em">
            {label}
          </Typography>
          <Box sx={{ bgcolor: `${color}18`, borderRadius: 2, p: 1, display: "flex" }}>
            <Box sx={{ color }}>{icon}</Box>
          </Box>
        </Box>
        <Typography variant="h4" fontWeight={700} color="text.primary">{value}</Typography>
        {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  );
}

export default function AgentHome() {
  const navigate = useNavigate();
  const name = localStorage.getItem("name");
  const storeId = localStorage.getItem("StoreID");
  const userId = localStorage.getItem("ID");
  const [loading, setLoading] = useState(true);
  const [turn, setTurn] = useState(null);
  const [productCount, setProductCount] = useState(0);
  const [todayOrders, setTodayOrders] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);

  useEffect(() => {
    const today = new Date().toDateString();
    Promise.all([
      getOpenStoreTurn(storeId),
      getProducts(),
      getOrders(),
    ]).then(([t, products, orders]) => {
      setTurn(t);
      setProductCount(products.filter((p) => String(p.StoreID) === String(storeId)).length);
      const storeOrders = orders.filter((o) => String(o.StoreID) === String(storeId));
      setTodayOrders(storeOrders.filter((o) => new Date(o.OrderDate).toDateString() === today));
      setRecentOrders([...storeOrders].reverse().slice(0, 6));
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  const todayEUR = todayOrders.filter((o) => o.Currency === "EUR").reduce((s, o) => s + parseFloat(o.AmountPaid || 0), 0);
  const todayALL = todayOrders.filter((o) => o.Currency === "ALL").reduce((s, o) => s + parseFloat(o.AmountPaid || 0), 0);

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" fontWeight={700} color="text.primary">Mirë se vini, {name}!</Typography>
        <Typography variant="body2" color="text.secondary">Ja një përmbledhje e ditës suaj.</Typography>
      </Box>

      {/* Turn status */}
      {turn ? (
        <Card sx={{ mb: 3, border: "1px solid #bbf7d0", bgcolor: "#f0fdf4" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LockOpen color="success" fontSize="small" />
                <Typography fontWeight={700} color="success.dark">Turni Aktiv</Typography>
                <Chip label="Open" color="success" size="small" />
              </Box>
              <Box sx={{ display: "flex", gap: 3 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">Xhiro EUR</Typography>
                  <Typography fontWeight={700} color="success.dark">€ {turn.Balance}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">Xhiro ALL</Typography>
                  <Typography fontWeight={700} color="success.dark">{turn.ALL_Balance} L</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block">Hapur Nga</Typography>
                  <Typography fontWeight={600} fontSize={13}>{new Date(turn.OpenedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</Typography>
                </Box>
              </Box>
              <Button size="small" variant="outlined" color="success" onClick={() => navigate("/turn")}>
                Shiko Turnin
              </Button>
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Card sx={{ mb: 3, border: "1px solid #fee2e2", bgcolor: "#fff7f7" }}>
          <CardContent sx={{ p: 2, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Lock color="error" fontSize="small" />
              <Typography color="error.main" fontWeight={600}>Nuk ka turn aktiv — shkoni te faqja e turnit për të hapur.</Typography>
            </Box>
            <Button size="small" variant="contained" color="error" onClick={() => navigate("/turn")}>
              Hap Turnin
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stat cards */}
      <Box sx={{ display: "flex", gap: 2.5, flexWrap: "wrap", mb: 3 }}>
        <StatCard icon={<ShoppingCart />} label="Shitje Sot" value={todayOrders.length} color="#2563eb"
          sub={[todayEUR > 0 && `€ ${todayEUR.toFixed(2)}`, todayALL > 0 && `${todayALL.toFixed(0)} L`].filter(Boolean).join(" · ")} />
        <StatCard icon={<Inventory2Outlined />} label="Produktet" value={productCount} color="#0891b2" sub="në dyqanin tuaj" />
      </Box>

      {/* Quick actions */}
      <Box sx={{ display: "flex", gap: 1.5, mb: 3, flexWrap: "wrap" }}>
        <Button variant="contained" startIcon={<Add />} onClick={() => navigate("/orders-create")}>
          Porosi e Re
        </Button>
        <Button variant="outlined" onClick={() => navigate("/orders")}>Porositë</Button>
        <Button variant="outlined" onClick={() => navigate("/products")}>Produktet</Button>
        <Button variant="outlined" onClick={() => navigate("/supply")}>Furnizimi</Button>
        <Button variant="outlined" onClick={() => navigate("/turn")}>Turni</Button>
      </Box>

      {/* Recent orders */}
      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={600} color="text.primary">Porositë e fundit</Typography>
          </Box>
          {recentOrders.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka porosi ende.</Typography>
          ) : recentOrders.map((order) => (
            <Box key={order.ID} sx={{ px: 3, py: 1.5, borderBottom: "1px solid", borderColor: "divider", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Box>
                <Typography fontWeight={500} fontSize={14}>{order.ClientName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  #{order.ID} · {new Date(order.OrderDate).toLocaleDateString("en-GB")}
                </Typography>
              </Box>
              <Box sx={{ textAlign: "right" }}>
                <Typography fontWeight={700} fontSize={14}>{order.AmountPaid} {order.Currency}</Typography>
                <Chip
                  label={order.Status}
                  size="small"
                  variant="outlined"
                  color={order.Status === "Paid" ? "success" : order.Status === "Partial" ? "info" : "warning"}
                />
              </Box>
            </Box>
          ))}
        </CardContent>
      </Card>
    </Box>
  );
}
