import { Add, Search } from "@mui/icons-material";
import {
  Button, MenuItem, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Box, Card, CardContent, Chip,
  InputAdornment, IconButton, CircularProgress,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";
import { getOrders, getUsers, getStores, searchOrderByImei } from "../../services/api";
import { fmtDateTime } from "../../lib/date";
import PageHeader from "../../components/PageHeader";

const STATUS_COLOR = { Paid: "success", Unpaid: "warning", Partial: "info" };

export default function Orders() {
  const navigate = useNavigate();
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = localStorage.getItem("StoreID");
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const initialFilters = { clientName: "", store: "", status: "", salesman: "", date: null };
  const [filters, setFilters] = useState(initialFilters);
  const [imeiQuery, setImeiQuery] = useState("");
  const [imeiOrderIds, setImeiOrderIds] = useState(null);
  const [imeiLoading, setImeiLoading] = useState(false);

  useEffect(() => {
    Promise.all([getOrders(), getUsers(), getStores()])
      .then(([o, u, s]) => { setOrders(o); setUsers(u); setStores(s); })
      .catch(console.error);
  }, []);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleImeiSearch = async () => {
    if (!imeiQuery.trim()) { setImeiOrderIds(null); return; }
    setImeiLoading(true);
    try {
      const ids = await searchOrderByImei(imeiQuery);
      setImeiOrderIds(ids);
    } catch {
      setImeiOrderIds([]);
    } finally {
      setImeiLoading(false);
    }
  };

  const handleClear = () => {
    setFilters(initialFilters);
    setImeiQuery("");
    setImeiOrderIds(null);
  };

  const baseOrders = isAdmin ? orders : orders.filter((o) => String(o.StoreID) === String(myStoreId));

  const filteredOrders = baseOrders.filter((order) => {
    const imeiMatch = !imeiOrderIds || imeiOrderIds.includes(order.ID);
    const clientMatch = order.ClientName?.toLowerCase().includes(filters.clientName.toLowerCase());
    const storeMatch = !filters.store || stores.find((s) => s.StoreID === order.StoreID)?.StoreName === filters.store;
    const statusMatch = !filters.status || order.Status?.toLowerCase() === filters.status.toLowerCase();
    const salesmanMatch = !filters.salesman || users.find((u) => u.ID === order.AgentID)?.Name === filters.salesman;
    const dateMatch = !filters.date || (order.OrderDate && dayjs(order.OrderDate).isSame(dayjs(filters.date), "day"));
    return imeiMatch && clientMatch && storeMatch && statusMatch && salesmanMatch && dateMatch;
  });

  return (
    <Box>
      <PageHeader title="Porositë" subtitle={`${filteredOrders.length} porosi`}>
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
              onChange={(e) => { setImeiQuery(e.target.value); if (!e.target.value.trim()) setImeiOrderIds(null); }}
              onKeyDown={(e) => e.key === "Enter" && handleImeiSearch()}
              sx={{ flex: "2 1 180px", "& input": { fontFamily: "monospace" } }}
              inputProps={{ maxLength: 15 }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={handleImeiSearch} disabled={imeiLoading}>
                      {imeiLoading ? <CircularProgress size={16} /> : <Search fontSize="small" />}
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
                onChange={(v) => setFilters((prev) => ({ ...prev, date: v }))}
                slotProps={{ textField: { sx: { flex: "1 1 160px" } } }}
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
                {filteredOrders.map((order) => (
                  <TableRow key={order.ID}>
                    <TableCell sx={{ color: "text.secondary" }}>#{order.ID}</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontSize: 12, whiteSpace: "nowrap" }}>
                      {fmtDateTime(order.OrderDate)}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{order.ClientName}</TableCell>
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
                        <Button size="small" variant="outlined" color="error" onClick={() => navigate(`/return-order/${order.ID}`)}>
                          Kthe
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredOrders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka porosi.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
}
