import { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Chip, CircularProgress, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography, Button,
} from "@mui/material";
import { EmojiEvents } from "@mui/icons-material";
import { getBonuses, payBonus, getUsers, getStores } from "../services/api";
import PageHeader from "../components/PageHeader";

const STATUS_COLOR = { Unpaid: "warning", Paid: "success" };

export default function BonusesPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myId = parseInt(localStorage.getItem("ID"));
  const myStoreId = parseInt(localStorage.getItem("StoreID"));

  const [bonuses, setBonuses] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [agentFilter, setAgentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const fetchAll = async () => {
      const [b, u, s] = await Promise.all([
        getBonuses(isAdmin ? undefined : myId),
        getUsers(),
        getStores(),
      ]);
      setBonuses(b);
      setUsers(u);
      setStores(s);
    };
    fetchAll().catch(console.error).finally(() => setLoading(false));
  }, []);

  const handlePay = async (bonus) => {
    setPayingId(bonus.ID);
    try {
      await payBonus(bonus.ID, bonus.StoreID);
      setBonuses((prev) =>
        prev.map((b) =>
          b.ID === bonus.ID ? { ...b, Status: "Paid", PaidAt: new Date().toISOString() } : b
        )
      );
    } catch (e) {
      alert("Gabim: " + e.message);
    } finally {
      setPayingId(null);
    }
  };

  const filtered = bonuses.filter((b) => {
    const agentMatch = !agentFilter || String(b.AgentID) === agentFilter;
    const statusMatch = !statusFilter || b.Status?.toLowerCase() === statusFilter.toLowerCase();
    return agentMatch && statusMatch;
  });

  const pendingCount = bonuses.filter((b) => b.Status === "Unpaid").length;
  const pendingEUR = bonuses
    .filter((b) => b.Status === "Unpaid")
    .reduce((s, b) => s + parseFloat(b.BonusAmount || 0), 0);
  const paidCount = bonuses.filter((b) => b.Status === "Paid").length;
  const paidEUR = bonuses
    .filter((b) => b.Status === "Paid")
    .reduce((s, b) => s + parseFloat(b.BonusAmount || 0), 0);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader title="Bonuset" subtitle={`${filtered.length} rekorde`} />

      {/* Summary cards */}
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 3 }}>
        <Card sx={{ flex: "1 1 180px" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <EmojiEvents sx={{ color: "warning.main", fontSize: 20 }} />
              <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={11}>
                Në Pritje
              </Typography>
            </Box>
            <Typography variant="h4" fontWeight={700}>{pendingCount}</Typography>
            <Typography variant="caption" color="text.secondary">€ {pendingEUR.toFixed(2)} total</Typography>
          </CardContent>
        </Card>
        <Card sx={{ flex: "1 1 180px" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <EmojiEvents sx={{ color: "success.main", fontSize: 20 }} />
              <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" fontSize={11}>
                Paguar
              </Typography>
            </Box>
            <Typography variant="h4" fontWeight={700}>{paidCount}</Typography>
            <Typography variant="caption" color="text.secondary">€ {paidEUR.toFixed(2)} total</Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
            {isAdmin && (
              <TextField
                label="Shitësi" select value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                sx={{ flex: "1 1 160px" }}
              >
                <MenuItem value="">Të gjithë</MenuItem>
                {users.map((u) => (
                  <MenuItem key={u.ID} value={String(u.ID)}>{u.Name}</MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              label="Statusi" select value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ flex: "1 1 140px" }}
            >
              <MenuItem value="">Të gjitha</MenuItem>
              <MenuItem value="Unpaid">Në Pritje</MenuItem>
              <MenuItem value="Paid">Paguar</MenuItem>
            </TextField>
            <Button
              variant="outlined" color="inherit"
              onClick={() => { setAgentFilter(""); setStatusFilter(""); }}
              sx={{ height: 40 }}
            >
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
                  <TableCell>Data</TableCell>
                  <TableCell>Porosi #</TableCell>
                  {isAdmin && <TableCell>Shitësi</TableCell>}
                  {isAdmin && <TableCell>Dyqani</TableCell>}
                  <TableCell>Aksesori</TableCell>
                  <TableCell>Çmimi shitjes</TableCell>
                  <TableCell>Bonus</TableCell>
                  <TableCell>Statusi</TableCell>
                  {isAdmin && <TableCell />}
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((b) => {
                  const agentName = users.find((u) => u.ID === b.AgentID)?.Name ?? "—";
                  const storeName = stores.find((s) => s.StoreID === b.StoreID)?.StoreName ?? "—";
                  return (
                    <TableRow key={b.ID}>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {b.CreatedAt ? new Date(b.CreatedAt).toLocaleDateString("en-GB") : "—"}
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>#{b.OrderID}</TableCell>
                      {isAdmin && <TableCell sx={{ fontWeight: 500 }}>{agentName}</TableCell>}
                      {isAdmin && <TableCell sx={{ color: "text.secondary" }}>{storeName}</TableCell>}
                      <TableCell sx={{ fontWeight: 500 }}>{b.ProductName}</TableCell>
                      <TableCell>
                        {parseFloat(b.SalePrice).toFixed(2)} {b.Currency}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700, color: "success.main" }}>
                        € {parseFloat(b.BonusAmount).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={b.Status === "Paid" ? "Paguar" : "Në Pritje"}
                          size="small"
                          color={STATUS_COLOR[b.Status] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      {isAdmin && (
                        <TableCell align="right">
                          {b.Status === "Unpaid" && (
                            <Button
                              size="small"
                              variant="contained"
                              disabled={payingId === b.ID}
                              onClick={() => handlePay(b)}
                            >
                              {payingId === b.ID ? <CircularProgress size={14} color="inherit" /> : "Paguaj"}
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={isAdmin ? 9 : 5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka bonuse.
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
