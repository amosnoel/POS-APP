import { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Typography, CircularProgress,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer,
  Chip, Collapse, IconButton, Button,
} from "@mui/material";
import {
  EuroSymbol, AccountBalance, Inventory2Outlined, ShoppingCart,
  ExpandMore, ExpandLess, Warning, WhatsApp,
} from "@mui/icons-material";
import { getTotalBalance, getTotalALLBalance, getProducts, getOrders, getStores } from "../services/api";

function StatCard({ icon, label, value, color, loading }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing="0.05em" fontSize={12}>
            {label}
          </Typography>
          <Box sx={{ bgcolor: `${color}18`, borderRadius: 2, p: 1, display: "flex" }}>
            <Box sx={{ color }}>{icon}</Box>
          </Box>
        </Box>
        {loading ? (
          <CircularProgress size={22} />
        ) : (
          <Typography variant="h4" fontWeight={700}>
            {value}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function CollapsibleCard({ title, count, children }) {
  const [open, setOpen] = useState(true);
  return (
    <Card sx={{ mb: 3 }}>
      <Box
        sx={{
          px: 3, py: 2,
          borderBottom: open ? "1px solid" : "none",
          borderColor: "divider",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
        }}
        onClick={() => setOpen((p) => !p)}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography fontWeight={600}>{title}</Typography>
          {count != null && <Chip label={count} size="small" />}
        </Box>
        <IconButton size="small">
          {open ? <ExpandLess /> : <ExpandMore />}
        </IconButton>
      </Box>
      <Collapse in={open}>
        {children}
      </Collapse>
    </Card>
  );
}

const STATUS_COLOR = {
  Paid: "success",
  Unpaid: "warning",
  Partial: "info",
};

export default function AdminHome() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ eur: 0, all: 0, products: 0, orders: 0 });
  const [recentOrders, setRecentOrders] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [storeMap, setStoreMap] = useState({});

  useEffect(() => {
    Promise.all([
      getTotalBalance(),
      getTotalALLBalance(),
      getProducts(),
      getOrders(),
      getStores(),
    ])
      .then(([eur, all, products, orders, stores]) => {
        setStats({
          eur: eur.toFixed(2),
          all: all.toFixed(0),
          products: products.length,
          orders: orders.length,
        });
        setRecentOrders([...orders].reverse().slice(0, 8));

        const sMap = {};
        for (const s of stores) sMap[s.StoreID] = s.StoreName;
        setStoreMap(sMap);

        const countByKey = {};
        for (const p of products) {
          const key = `${p.Name}__${p.Storage ?? ""}__${p.Color ?? ""}`;
          if (!countByKey[key]) {
            countByKey[key] = { name: p.Name, storage: p.Storage, color: p.Color, storeIds: [], count: 0 };
          }
          countByKey[key].count++;
          if (!countByKey[key].storeIds.includes(p.StoreID)) {
            countByKey[key].storeIds.push(p.StoreID);
          }
        }
        const lowStock = Object.values(countByKey).filter((item) => item.count <= 1);
        setLowStockItems(lowStock);

        const pending = orders
          .filter((o) => o.Status === "Unpaid" || o.Status === "Partial")
          .sort((a, b) => new Date(a.OrderDate) - new Date(b.OrderDate));
        setUnpaidOrders(pending);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const today = new Date();
  const daysDiff = (dateStr) => Math.floor((today - new Date(dateStr)) / 86400000);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" fontWeight={700}>
          Dashboard
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Mirë se vini — ja një pamje e përgjithshme.
        </Typography>
      </Box>

      <Box sx={{ display: "flex", gap: 2.5, flexWrap: "wrap", mb: 3 }}>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard icon={<EuroSymbol />} label="Gjendja EUR" value={`€ ${stats.eur}`} color="#2563eb" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard icon={<AccountBalance />} label="Gjendja ALL" value={`${stats.all} L`} color="#7c3aed" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard icon={<Inventory2Outlined />} label="Produktet" value={stats.products} color="#0891b2" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard icon={<ShoppingCart />} label="Porositë" value={stats.orders} color="#16a34a" loading={loading} />
        </Box>
      </Box>

      {/* Recent orders */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={600}>
              Porositë e fundit
            </Typography>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Klienti</TableCell>
                  <TableCell>Vlera</TableCell>
                  <TableCell>Paguar</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell>Statusi</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                      <CircularProgress size={28} />
                    </TableCell>
                  </TableRow>
                ) : recentOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka porosi.
                    </TableCell>
                  </TableRow>
                ) : (
                  recentOrders.map((order) => (
                    <TableRow key={order.ID}>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>#{order.ID}</TableCell>
                      <TableCell fontWeight={500}>{order.ClientName}</TableCell>
                      <TableCell>{order.TotalValue} {order.Currency}</TableCell>
                      <TableCell>{order.AmountPaid} {order.Currency}</TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {new Date(order.OrderDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={order.Status}
                          size="small"
                          color={STATUS_COLOR[order.Status] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Low stock card */}
      <CollapsibleCard title="Stok i ulët" count={lowStockItems.length}>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : lowStockItems.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3 }}>
              Nuk ka produkte me stok të ulët.
            </Typography>
          ) : (
            <Box>
              {lowStockItems.map((item, i) => (
                <Box
                  key={i}
                  sx={{
                    px: 3, py: 1.5,
                    borderBottom: i < lowStockItems.length - 1 ? "1px solid" : "none",
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1,
                  }}
                >
                  <Box>
                    <Typography fontWeight={600} fontSize={14}>
                      {item.name} {item.storage} {item.color}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.storeIds.map((id) => storeMap[id] ?? `Dyqani ${id}`).join(", ")}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Chip
                      icon={<Warning sx={{ fontSize: 14 }} />}
                      label="Stok i ulët"
                      size="small"
                      color="warning"
                      variant="outlined"
                    />
                    <Chip label={`${item.count} cope`} size="small" />
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </CardContent>
      </CollapsibleCard>

      {/* Partial-pay reminders */}
      <CollapsibleCard title="Pagesa të hapura" count={unpaidOrders.length}>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : unpaidOrders.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3 }}>
              Nuk ka pagesa të hapura.
            </Typography>
          ) : (
            <Box>
              {unpaidOrders.map((order, i) => {
                const due = parseFloat(order.TotalValue) - parseFloat(order.AmountPaid || 0);
                const days = daysDiff(order.OrderDate);
                const waText = encodeURIComponent(
                  `Pershendetje ${order.ClientName}, ju kemi nje pagese te hapur prej ${due.toFixed(2)} ${order.Currency} per porosine #${order.ID}. Ju lutemi kontaktoni per rregullimin e pageses.`
                );
                return (
                  <Box
                    key={order.ID}
                    sx={{
                      px: 3, py: 1.5,
                      borderBottom: i < unpaidOrders.length - 1 ? "1px solid" : "none",
                      borderColor: "divider",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1,
                    }}
                  >
                    <Box>
                      <Typography fontWeight={600} fontSize={14}>{order.ClientName}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Porosi #{order.ID} · {new Date(order.OrderDate).toLocaleDateString("en-GB")} · {days} ditë më parë
                      </Typography>
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <Chip
                        label={order.Status === "Partial" ? "Partial" : "Unpaid"}
                        size="small"
                        color={order.Status === "Partial" ? "info" : "warning"}
                        variant="outlined"
                      />
                      <Typography fontWeight={700} fontSize={14} color="error.main">
                        {due.toFixed(2)} {order.Currency}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        color="success"
                        startIcon={<WhatsApp sx={{ fontSize: 16 }} />}
                        onClick={() => window.open(`https://wa.me/?text=${waText}`, "_blank")}
                        sx={{ fontSize: 12, py: 0.3 }}
                      >
                        WhatsApp
                      </Button>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </CardContent>
      </CollapsibleCard>
    </Box>
  );
}
