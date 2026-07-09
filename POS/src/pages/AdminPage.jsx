import { Fragment, useEffect, useState } from "react";
import { fmtDate, fmtDateTime } from "../lib/date";
import {
  Box, Card, CardContent, Typography, CircularProgress,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer,
  Chip, Collapse, IconButton, Button,
} from "@mui/material";
import {
  EuroSymbol, AccountBalance, Inventory2Outlined, ShoppingCart,
  ExpandMore, ExpandLess, KeyboardArrowDown, KeyboardArrowUp, Warning, WhatsApp, CheckCircle, TrendingUp,
} from "@mui/icons-material";
import { getTodayBalance, getTodayALLBalance, getProducts, getOrders, getStores, getTodayOrderMargins, getEurToAllRate, getOrderItems } from "../services/api";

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
          <Typography fontWeight={700} noWrap sx={{ fontSize: "clamp(1.25rem, 2.2vw, 1.75rem)", lineHeight: 1.2 }}>
            {value}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function CollapsibleCard({ title, count, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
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

function FinancialBriefing({ stats, financials, lowStockItems }) {
  const { debtEur, debtAll, todayCount } = financials;
  const netEur = parseFloat(stats.eur) || 0;

  let status = "success", statusLabel = "Situatë e mirë";
  if (debtEur > 300 || debtAll > 50000) { status = "warning"; statusLabel = "Kujdes"; }
  if (debtEur > netEur * 0.5 || netEur < 0) { status = "error"; statusLabel = "Kritike"; }

  const borderColor = { success: "#16a34a", warning: "#d97706", error: "#dc2626" }[status];

  const items = [
    {
      icon: <ShoppingCart sx={{ fontSize: 17 }} />,
      tone: todayCount > 0 ? "good" : "neutral",
      text: todayCount > 0 ? `${todayCount} porosi të reja sot` : "Asnjë porosi sot",
      sub: null,
    },
    debtEur > 0 || debtAll > 0
      ? {
          icon: <Warning sx={{ fontSize: 17 }} />,
          tone: "warn",
          text: "Detyrime të hapura",
          sub: [debtEur > 0 && `€${debtEur.toFixed(2)}`, debtAll > 0 && `${Math.round(debtAll).toLocaleString()} L`].filter(Boolean).join(" · "),
        }
      : { icon: <CheckCircle sx={{ fontSize: 17 }} />, tone: "good", text: "Nuk ka detyrime të hapura", sub: null },
    lowStockItems.length > 0
      ? { icon: <Inventory2Outlined sx={{ fontSize: 17 }} />, tone: "warn", text: `${lowStockItems.length} model${lowStockItems.length > 1 ? "e" : ""} me stok të ulët — kërkon furnizim`, sub: null }
      : { icon: <Inventory2Outlined sx={{ fontSize: 17 }} />, tone: "good", text: "Stoku është i plotë", sub: null },
    {
      icon: <EuroSymbol sx={{ fontSize: 17 }} />,
      tone: netEur >= 0 ? "good" : "warn",
      text: `Bilanci i sotëm: €${parseFloat(stats.eur).toLocaleString("en", { minimumFractionDigits: 2 })} · ${parseFloat(stats.all).toLocaleString("en")} L`,
      sub: null,
    },
  ];

  const toneColor = { good: "#16a34a", warn: "#d97706", neutral: "#64748b" };

  return (
    <Card sx={{ mb: 3, borderLeft: `4px solid ${borderColor}` }}>
      <CardContent>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
          <Typography fontWeight={700} fontSize={15}>Situata Financiare</Typography>
          <Chip label={statusLabel} size="small" color={status} />
        </Box>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
          {items.map((item, i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
              <Box sx={{ color: toneColor[item.tone], display: "flex", mt: 0.2 }}>{item.icon}</Box>
              <Box>
                <Typography fontSize={14} fontWeight={item.tone === "warn" ? 600 : 500}>{item.text}</Typography>
                {item.sub && <Typography fontSize={13} color="text.secondary">{item.sub}</Typography>}
              </Box>
            </Box>
          ))}
        </Box>
      </CardContent>
    </Card>
  );
}

export default function AdminHome() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ eur: 0, all: 0, products: 0, orders: 0, profitEur: null });
  const [recentOrders, setRecentOrders] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [lowStockByStore, setLowStockByStore] = useState({});
  const [unpaidOrders, setUnpaidOrders] = useState([]);
  const [storeMap, setStoreMap] = useState({});
  const [financials, setFinancials] = useState({ debtEur: 0, debtAll: 0, todayCount: 0 });
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [itemsByOrder, setItemsByOrder] = useState({});
  const [loadingItemsFor, setLoadingItemsFor] = useState(new Set());

  const toggleExpand = (orderId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
        if (!itemsByOrder[orderId]) {
          setLoadingItemsFor((p) => new Set(p).add(orderId));
          getOrderItems(orderId)
            .then((items) => setItemsByOrder((prev2) => ({ ...prev2, [orderId]: items })))
            .catch(console.error)
            .finally(() => setLoadingItemsFor((p) => { const n = new Set(p); n.delete(orderId); return n; }));
        }
      }
      return next;
    });
  };

  useEffect(() => {
    Promise.all([
      getTodayBalance(),
      getTodayALLBalance(),
      getProducts(),
      getOrders(),
      getStores(),
      getTodayOrderMargins(),
      getEurToAllRate(),
    ])
      .then(([eur, all, products, orders, stores, margins, eurAllRate]) => {
        const { totalCostEur, totalCostAll, revenueEur: itemRevenueEur, revenueAll: itemRevenueAll } = margins;
        const hasCostData = totalCostEur > 0 || totalCostAll > 0;
        const profitEur = hasCostData
          ? itemRevenueEur + itemRevenueAll / eurAllRate - totalCostEur - totalCostAll / eurAllRate
          : null;
        setStats({
          eur: eur.toFixed(2),
          all: all.toFixed(0),
          products: products.length,
          orders: orders.length,
          profitEur,
        });
        const todayStr = new Date().toISOString().split("T")[0];
        const todayOrders = orders.filter((o) => o.OrderDate?.startsWith(todayStr));
        setRecentOrders(todayOrders);

        const sMap = {};
        for (const s of stores) sMap[s.StoreID] = s.StoreName;
        setStoreMap(sMap);

        // Low stock is computed per store: a product is low stock in a store
        // when that store itself has only one unit left, not the chain total.
        const countByStore = {};
        for (const p of products) {
          const key = `${p.Name}__${p.Storage ?? ""}__${p.Color ?? ""}`;
          countByStore[p.StoreID] ??= {};
          countByStore[p.StoreID][key] ??= { name: p.Name, storage: p.Storage, color: p.Color, count: 0 };
          countByStore[p.StoreID][key].count++;
        }
        const byStore = {};
        const flatLowStock = [];
        for (const [storeId, itemsByKey] of Object.entries(countByStore)) {
          const lowItems = Object.values(itemsByKey).filter((item) => item.count <= 1);
          if (lowItems.length > 0) {
            byStore[storeId] = lowItems;
            flatLowStock.push(...lowItems);
          }
        }
        setLowStockByStore(byStore);
        setLowStockItems(flatLowStock);

        const pending = orders
          .filter((o) => o.Status === "Unpaid" || o.Status === "Partial")
          .sort((a, b) => new Date(a.OrderDate) - new Date(b.OrderDate));
        setUnpaidOrders(pending);

        let debtEur = 0, debtAll = 0;
        for (const o of pending) {
          const due = parseFloat(o.TotalValue || 0) - parseFloat(o.AmountPaid || 0);
          if (o.Currency === "EUR") debtEur += due;
          else debtAll += due;
        }
        setFinancials({ debtEur, debtAll, todayCount: todayOrders.length });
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
        <Box sx={{ flex: "1 1 200px" }}>
          <StatCard icon={<EuroSymbol />} label="Sot EUR" value={`€ ${stats.eur}`} color="#2563eb" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 200px" }}>
          <StatCard icon={<AccountBalance />} label="Sot ALL" value={`${stats.all} L`} color="#7c3aed" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 200px" }}>
          <StatCard icon={<Inventory2Outlined />} label="Produktet" value={stats.products} color="#0891b2" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 200px" }}>
          <StatCard icon={<ShoppingCart />} label="Porositë" value={stats.orders} color="#16a34a" loading={loading} />
        </Box>
        <Box sx={{ flex: "1 1 200px" }}>
          <StatCard
            icon={<TrendingUp />}
            label="Fitimi Bruto EUR"
            value={stats.profitEur !== null ? `${stats.profitEur >= 0 ? "+" : ""}€ ${stats.profitEur.toFixed(2)}` : "—"}
            color={stats.profitEur !== null && stats.profitEur < 0 ? "#dc2626" : "#16a34a"}
            loading={loading}
          />
        </Box>
      </Box>

      {!loading && <FinancialBriefing stats={stats} financials={financials} lowStockItems={lowStockItems} />}

      {/* Recent orders */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={600}>
              Shitjet e sotme
            </Typography>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell />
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
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      <CircularProgress size={28} />
                    </TableCell>
                  </TableRow>
                ) : recentOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka porosi sot.
                    </TableCell>
                  </TableRow>
                ) : (
                  recentOrders.map((order) => {
                    const expanded = expandedIds.has(order.ID);
                    return (
                    <Fragment key={order.ID}>
                      <TableRow>
                        <TableCell sx={{ width: 40 }}>
                          <IconButton size="small" onClick={() => toggleExpand(order.ID)}>
                            {expanded ? <KeyboardArrowUp fontSize="small" /> : <KeyboardArrowDown fontSize="small" />}
                          </IconButton>
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>#{order.ID}</TableCell>
                        <TableCell fontWeight={500}>{order.ClientName}</TableCell>
                        <TableCell>{order.TotalValue} {order.Currency}</TableCell>
                        <TableCell>{order.AmountPaid} {order.Currency}</TableCell>
                        <TableCell sx={{ color: "text.secondary", fontSize: 13, whiteSpace: "nowrap" }}>
                          {fmtDateTime(order.OrderDate)}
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
                      <TableRow>
                        <TableCell colSpan={7} sx={{ py: 0, borderBottom: expanded ? undefined : "none" }}>
                          <Collapse in={expanded} timeout="auto" unmountOnExit>
                            <Box sx={{ px: 3, py: 2, bgcolor: "action.hover" }}>
                              {loadingItemsFor.has(order.ID) ? (
                                <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                                  <CircularProgress size={20} />
                                </Box>
                              ) : (itemsByOrder[order.ID] ?? []).length === 0 ? (
                                <Typography variant="body2" color="text.secondary">Nuk ka produkte.</Typography>
                              ) : (
                                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                                  {itemsByOrder[order.ID].map((item) => (
                                    <Box
                                      key={item.ID}
                                      sx={{
                                        display: "flex", justifyContent: "space-between", alignItems: "center",
                                        flexWrap: "wrap", gap: 1,
                                      }}
                                    >
                                      <Box>
                                        <Typography variant="body2" fontWeight={600}>
                                          {item.ProductName || "—"}
                                          {item.ProductSpec ? ` · ${item.ProductSpec}` : ""}
                                          {item.Color ? ` · ${item.Color}` : ""}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
                                          IMEI: {item.IMEI || "—"} · Gjendja: {item.Condition || "I ri"}
                                          {item.WarrantyMonths ? ` · Garancia: ${item.WarrantyMonths} muaj` : ""}
                                        </Typography>
                                      </Box>
                                      <Typography variant="body2" fontWeight={600}>
                                        {parseFloat(item.Price ?? item.SalePrice ?? 0).toFixed(2)} {order.Currency}
                                      </Typography>
                                    </Box>
                                  ))}
                                </Box>
                              )}
                              {order.Notes && (
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, whiteSpace: "pre-wrap" }}>
                                  Shënim: {order.Notes}
                                </Typography>
                              )}
                            </Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Low stock card */}
      <CollapsibleCard title="Stok i ulët" count={lowStockItems.length} defaultOpen={false}>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : Object.keys(lowStockByStore).length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3 }}>
              Nuk ka produkte me stok të ulët.
            </Typography>
          ) : (
            <Box>
              {Object.entries(lowStockByStore).map(([storeId, items], si, storeEntries) => (
                <Box
                  key={storeId}
                  sx={{
                    borderBottom: si < storeEntries.length - 1 ? "1px solid" : "none",
                    borderColor: "divider",
                  }}
                >
                  <Box sx={{ px: 3, py: 1, bgcolor: "action.hover", display: "flex", alignItems: "center", gap: 1 }}>
                    <Typography fontWeight={700} fontSize={13} textTransform="uppercase" letterSpacing="0.03em">
                      {storeMap[storeId] ?? `Dyqani ${storeId}`}
                    </Typography>
                    <Chip label={items.length} size="small" />
                  </Box>
                  {items.map((item, i) => (
                    <Box
                      key={i}
                      sx={{
                        px: 3, py: 1.5,
                        borderBottom: i < items.length - 1 ? "1px solid" : "none",
                        borderColor: "divider",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 1,
                      }}
                    >
                      <Typography fontWeight={600} fontSize={14}>
                        {item.name} {item.storage} {item.color}
                      </Typography>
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
                        Porosi #{order.ID} · {fmtDateTime(order.OrderDate)} · {days} ditë më parë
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
