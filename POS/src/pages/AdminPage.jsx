import { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Typography, CircularProgress,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer,
  Chip,
} from "@mui/material";
import {
  EuroSymbol, AccountBalance, Inventory2Outlined, ShoppingCart,
} from "@mui/icons-material";
import { getTotalBalance, getTotalALLBalance, getProducts, getOrders } from "../services/api";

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
          <Typography variant="h4" fontWeight={700} color="#0f172a">
            {value}
          </Typography>
        )}
      </CardContent>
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

  useEffect(() => {
    Promise.all([
      getTotalBalance(),
      getTotalALLBalance(),
      getProducts(),
      getOrders(),
    ])
      .then(([eur, all, products, orders]) => {
        setStats({
          eur: eur.toFixed(2),
          all: all.toFixed(0),
          products: products.length,
          orders: orders.length,
        });
        setRecentOrders([...orders].reverse().slice(0, 8));
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" fontWeight={700} color="#0f172a">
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

      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid #f1f5f9" }}>
            <Typography fontWeight={600} color="#0f172a">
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
                      <TableCell sx={{ color: "#64748b", fontSize: 13 }}>#{order.ID}</TableCell>
                      <TableCell fontWeight={500}>{order.ClientName}</TableCell>
                      <TableCell>{order.TotalValue} {order.Currency}</TableCell>
                      <TableCell>{order.AmountPaid} {order.Currency}</TableCell>
                      <TableCell sx={{ color: "#64748b", fontSize: 13 }}>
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
    </Box>
  );
}
