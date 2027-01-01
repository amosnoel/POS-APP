import { Add, Search, KeyboardArrowDown, KeyboardArrowUp } from "@mui/icons-material";
import {
  Button, MenuItem, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Box, Card, CardContent, Chip,
  InputAdornment, IconButton, CircularProgress, Collapse, Typography,
} from "@mui/material";
import { Fragment, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { getOrdersPage, getUsers, getStores, getOrderItems, getExchangedProducts, getEurToAllRate, FALLBACK_EUR_ALL_RATE } from "../../services/api";
import { fmtDateTime, dayTimeBounds } from "../../lib/date";
import { itemCostProfit, fmtProfit } from "../../lib/profit";
import PageHeader from "../../components/PageHeader";
import LoadMore from "../../components/LoadMore";
import useDebounced from "../../hooks/useDebounced";

const STATUS_COLOR = { Paid: "success", Unpaid: "warning", Partial: "info" };

export default function Orders() {
  const navigate = useNavigate();
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = localStorage.getItem("StoreID");
  const dashboardStore = useLocation().state?.store; // picked on the dashboard
  const [eurAllRate, setEurAllRate] = useState(FALLBACK_EUR_ALL_RATE);
  useEffect(() => { if (isAdmin) getEurToAllRate().then(setEurAllRate).catch(() => {}); }, [isAdmin]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  // Seeded so the first load is already filtered, before getStores() returns.
  const [stores, setStores] = useState(dashboardStore ? [dashboardStore] : []);
  const initialFilters = { clientName: "", store: "", status: "", salesman: "", date: null, timeFrom: null, timeTo: null };
  const [filters, setFilters] = useState({ ...initialFilters, store: dashboardStore?.StoreName ?? "" });
  const [imeiQuery, setImeiQuery] = useState("");
  const [appliedImei, setAppliedImei] = useState(""); // set on Enter / search button
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const clientQuery = useDebounced(filters.clientName);
  // Plain strings, "" while empty or half-typed, so typing doesn't reload each key
  const day = filters.date?.isValid() ? filters.date.format("YYYY-MM-DD") : "";
  const timeFrom = filters.timeFrom?.isValid() ? filters.timeFrom.format("HH:mm") : "";
  const timeTo = filters.timeTo?.isValid() ? filters.timeTo.format("HH:mm") : "";
  const latest = useRef(0); // ignore responses that arrive after a newer request
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [itemsByOrder, setItemsByOrder] = useState({});
  const [loadingItemsFor, setLoadingItemsFor] = useState(new Set());
  const [exchangedByOrder, setExchangedByOrder] = useState({});

  useEffect(() => {
    Promise.all([getUsers(), getStores()])
      .then(([u, s]) => { setUsers(u); setStores(s); })
      .catch(console.error);
  }, []);

  const loadOrders = async (from = 0) => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const page = await getOrdersPage({
        from,
        clientName: clientQuery,
        storeId: isAdmin ? null : myStoreId,
        storeIds: filters.store ? stores.filter((s) => s.StoreName === filters.store).map((s) => s.StoreID) : null,
        status: filters.status,
        agentIds: filters.salesman ? users.filter((u) => u.Name === filters.salesman).map((u) => u.ID) : null,
        ...dayTimeBounds(day, timeFrom, timeTo),
        imei: appliedImei,
      });
      if (request !== latest.current) return;
      // A sale made since the last page shifts rows down, so drop repeats.
      setOrders((prev) => (from ? [...prev, ...page.rows.filter((o) => !prev.some((p) => p.ID === o.ID))] : page.rows));
      setTotal(page.total);
    } catch (err) {
      console.error(err);
      if (request === latest.current && !from) { setOrders([]); setTotal(0); }
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => { loadOrders(); }, [clientQuery, filters.store, filters.status, filters.salesman, day, timeFrom, timeTo, appliedImei]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  // Times belong to a day: picking one without a date means today, and
  // removing the date removes them too.
  const handleTimeChange = (name) => (v) =>
    setFilters((prev) => ({ ...prev, [name]: v, date: prev.date ?? (v?.isValid() ? dayjs() : null) }));
  const handleDateChange = (v) =>
    setFilters((prev) => (v ? { ...prev, date: v } : { ...prev, date: null, timeFrom: null, timeTo: null }));

  const handleImeiSearch = () => setAppliedImei(imeiQuery.trim());

  const handleClear = () => {
    setFilters(initialFilters);
    setImeiQuery("");
    setAppliedImei("");
  };

  const toggleExpand = (order) => {
    const orderId = order.ID;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
        if (!itemsByOrder[orderId]) {
          setLoadingItemsFor((p) => new Set(p).add(orderId));
          Promise.all([getOrderItems(orderId), getExchangedProducts(order)])
            .then(([items, exchanged]) => {
              setItemsByOrder((prev2) => ({ ...prev2, [orderId]: items }));
              setExchangedByOrder((prev2) => ({ ...prev2, [orderId]: exchanged }));
            })
            .catch(console.error)
            .finally(() => setLoadingItemsFor((p) => { const n = new Set(p); n.delete(orderId); return n; }));
        }
      }
      return next;
    });
  };

  return (
    <Box>
      <PageHeader title="Shitjet" subtitle={`${total} porosi`}>
        <Button variant="contained" startIcon={<Add />} onClick={() => navigate("/orders-create")}>
          Krijo Porosi
        </Button>
      </PageHeader>

      {/* Filters */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              label="Kërko me IMEI (ose 4-6 shifrat e fundit)"
              value={imeiQuery}
              onChange={(e) => { setImeiQuery(e.target.value); if (!e.target.value.trim()) setAppliedImei(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleImeiSearch()}
              sx={{ flex: "2 1 180px", "& input": { fontFamily: "monospace" } }}
              inputProps={{ maxLength: 15 }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={handleImeiSearch} disabled={loading}>
                      {loading && appliedImei ? <CircularProgress size={16} /> : <Search fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label="Klienti" name="clientName" value={filters.clientName} onChange={handleFilterChange}
              sx={{ flex: "2 1 180px" }}
            />
            {isAdmin && (
              <TextField
                label="Dyqani" name="store" select value={filters.store} onChange={handleFilterChange}
                sx={{ flex: "1 1 150px" }}
              >
                <MenuItem value="">Të gjitha</MenuItem>
                {stores.map((s) => <MenuItem key={s.StoreID} value={s.StoreName}>{s.StoreName}</MenuItem>)}
              </TextField>
            )}
            <TextField
              label="Statusi" name="status" select value={filters.status} onChange={handleFilterChange}
              sx={{ flex: "1 1 140px" }}
            >
              <MenuItem value="">Të gjitha</MenuItem>
              <MenuItem value="paid">Paguar</MenuItem>
              <MenuItem value="partial">Pjesërisht</MenuItem>
              <MenuItem value="unpaid">Papaguar</MenuItem>
            </TextField>
            <TextField
              label="Shitësi" name="salesman" select value={filters.salesman} onChange={handleFilterChange}
              sx={{ flex: "1 1 150px" }}
            >
              <MenuItem value="">Të gjithë</MenuItem>
              {users.map((u) => <MenuItem key={u.ID} value={u.Name}>{u.Name}</MenuItem>)}
            </TextField>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DatePicker
                label="Data"
                value={filters.date}
                onChange={handleDateChange}
                slotProps={{ textField: { sx: { flex: "1 1 160px" } } }}
              />
              <TimePicker
                label="Ora nga" ampm={false}
                value={filters.timeFrom}
                onChange={handleTimeChange("timeFrom")}
                slotProps={{ textField: { sx: { flex: "1 1 130px" } }, field: { clearable: true } }}
              />
              <TimePicker
                label="Ora deri" ampm={false}
                value={filters.timeTo}
                onChange={handleTimeChange("timeTo")}
                slotProps={{
                  textField: {
                    sx: { flex: "1 1 130px" },
                    helperText: timeFrom && timeTo && timeTo < timeFrom ? "Ditën tjetër" : undefined,
                  },
                  field: { clearable: true },
                }}
              />
            </LocalizationProvider>
            <Button variant="outlined" color="inherit" onClick={handleClear} sx={{ flex: "0 0 auto", height: 40 }}>
              Pastro
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell />
                  <TableCell>Nr</TableCell>
                  <TableCell>Klienti</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell>Vlera</TableCell>
                  <TableCell>Paguar</TableCell>
                  <TableCell>Shitësi</TableCell>
                  <TableCell>Dyqani</TableCell>
                  <TableCell>Statusi</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {orders.map((order) => {
                  const expanded = expandedIds.has(order.ID);
                  return (
                  <Fragment key={order.ID}>
                    <TableRow>
                      <TableCell sx={{ width: 40 }}>
                        <IconButton size="small" onClick={() => toggleExpand(order)}>
                          {expanded ? <KeyboardArrowUp fontSize="small" /> : <KeyboardArrowDown fontSize="small" />}
                        </IconButton>
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>#{order.ID}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{order.ClientName}</TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 12, whiteSpace: "nowrap" }}>
                        {fmtDateTime(order.OrderDate)}
                      </TableCell>
                      <TableCell>{order.TotalValue} {order.Currency}</TableCell>
                      <TableCell>{order.AmountPaid} {order.Currency}</TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>
                        {users.find((u) => u.ID === order.AgentID)?.Name ?? "—"}
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>
                        {stores.find((s) => s.StoreID === order.StoreID)?.StoreName ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={order.Status}
                          size="small"
                          color={STATUS_COLOR[order.Status] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
                          {(order.Status?.toLowerCase() === "unpaid" || order.Status?.toLowerCase() === "partial") && (
                            <Button size="small" variant="contained" onClick={() => navigate(`/pay-order/${order.ID}`)}>
                              Paguaj
                            </Button>
                          )}
                          <Button size="small" variant="outlined" onClick={() => navigate(`/order/${order.ID}`)}>
                            Shiko
                          </Button>
                          {isAdmin && (
                            <Button size="small" variant="outlined" color="error" onClick={() => navigate(`/return-order/${order.ID}`)}>
                              Kthe
                            </Button>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={10} sx={{ py: 0, borderBottom: expanded ? undefined : "none" }}>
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
                                        {item.IMEI && item.WarrantyMonths ? ` · Garancia: ${item.WarrantyMonths} muaj` : ""}
                                      </Typography>
                                    </Box>
                                    <Box sx={{ textAlign: "right" }}>
                                      <Typography variant="body2" fontWeight={600}>
                                        {parseFloat(item.Price ?? item.SalePrice ?? 0).toFixed(2)} {order.Currency}
                                      </Typography>
                                      {isAdmin && (() => {
                                        const cp = itemCostProfit(item, order.Currency, eurAllRate);
                                        return cp ? (
                                          <Typography variant="caption" color="text.secondary">
                                            Blerë: {cp.costRaw.toFixed(2)} {cp.costCurrency} · Fitimi:{" "}
                                            <Box component="span" sx={{ color: cp.profit >= 0 ? "success.main" : "error.main", fontWeight: 600 }}>
                                              {fmtProfit(cp.profit)} {order.Currency}
                                            </Box>
                                          </Typography>
                                        ) : null;
                                      })()}
                                    </Box>
                                  </Box>
                                ))}
                              </Box>
                            )}
                            {exchangedByOrder[order.ID]?.length > 0 && (
                              <Box sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" mb={0.5}>
                                  MARRË NGA KLIENTI
                                </Typography>
                                {exchangedByOrder[order.ID].map((p) => (
                                  <Box key={p.ID} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                                    <Box>
                                      <Typography variant="body2" fontWeight={600}>
                                        {p.Name || "—"}
                                        {p.Storage ? ` · ${p.Storage}` : ""}
                                        {p.Color ? ` · ${p.Color}` : ""}
                                      </Typography>
                                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
                                        IMEI: {p.IMEI || "—"}
                                      </Typography>
                                    </Box>
                                    <Typography variant="body2" fontWeight={600}>
                                      {parseFloat(p.Price || 0).toFixed(2)} {p.Currency}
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
                })}
                {!loading && orders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={10} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka porosi.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <LoadMore shown={orders.length} total={total} disabled={loading} onClick={() => loadOrders(orders.length)} />
        </CardContent>
      </Card>
    </Box>
  );
}
