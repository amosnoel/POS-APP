import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import { fmtDateTime } from "../lib/date";
import {
  Box, Card, CardContent, Chip, CircularProgress, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography, Button,
} from "@mui/material";
import { EmojiEvents } from "@mui/icons-material";
import { getBonuses, payBonus, getUsers, getStores } from "../services/api";
import PageHeader from "../components/PageHeader";

const STATUS_COLOR = { Unpaid: "warning", Paid: "success" };
const MONTHS_AL = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];

function monthKey(dateStr) {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(key) {
  const [year, month] = key.split("-");
  return `${MONTHS_AL[parseInt(month) - 1]} ${year}`;
}

export default function BonusesPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myId = parseInt(localStorage.getItem("ID"));

  const [bonuses, setBonuses] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [payingMonth, setPayingMonth] = useState(null);
  const [agentFilter, setAgentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    Promise.all([
      getBonuses(isAdmin ? undefined : myId),
      getUsers(),
      getStores(),
    ])
      .then(([b, u, s]) => { setBonuses(b); setUsers(u); setStores(s); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handlePay = useSubmitLock(async (bonus) => {
    setPayingId(bonus.ID);
    try {
      await payBonus(bonus.ID, bonus.StoreID);
      setBonuses((prev) =>
        prev.map((b) => b.ID === bonus.ID ? { ...b, Status: "Paid", PaidAt: new Date().toISOString() } : b)
      );
    } catch (e) {
      alert("Gabim: " + e.message);
    } finally {
      setPayingId(null);
    }
  });

  const handlePayAll = useSubmitLock(async (key, unpaid) => {
    setPayingMonth(key);
    try {
      for (const b of unpaid) {
        await payBonus(b.ID, b.StoreID);
        setBonuses((prev) =>
          prev.map((x) => x.ID === b.ID ? { ...x, Status: "Paid", PaidAt: new Date().toISOString() } : x)
        );
      }
    } catch (e) {
      alert("Gabim: " + e.message);
    } finally {
      setPayingMonth(null);
    }
  });

  const filtered = bonuses.filter((b) => {
    const agentMatch = !agentFilter || String(b.AgentID) === agentFilter;
    const statusMatch = !statusFilter || b.Status?.toLowerCase() === statusFilter.toLowerCase();
    return agentMatch && statusMatch;
  });

  // Group by month key, sorted newest first
  const grouped = filtered.reduce((acc, b) => {
    const key = b.CreatedAt ? monthKey(b.CreatedAt) : "unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(b);
    return acc;
  }, {});
  const sortedKeys = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const totalPending = bonuses.filter((b) => b.Status === "Unpaid").reduce((s, b) => s + parseFloat(b.BonusAmount || 0), 0);
  const totalPaid = bonuses.filter((b) => b.Status === "Paid").reduce((s, b) => s + parseFloat(b.BonusAmount || 0), 0);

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
            <Typography variant="h4" fontWeight={700}>
              {bonuses.filter((b) => b.Status === "Unpaid").length}
            </Typography>
            <Typography variant="caption" color="text.secondary">{Math.round(totalPending)} L total</Typography>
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
            <Typography variant="h4" fontWeight={700}>
              {bonuses.filter((b) => b.Status === "Paid").length}
            </Typography>
            <Typography variant="caption" color="text.secondary">{Math.round(totalPaid)} L total</Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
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

      {/* Monthly sections */}
      {sortedKeys.length === 0 && (
        <Card>
          <CardContent sx={{ textAlign: "center", py: 6 }}>
            <Typography color="text.secondary">Nuk ka bonuse.</Typography>
          </CardContent>
        </Card>
      )}

      {sortedKeys.map((key) => {
        const monthBonuses = grouped[key];
        const unpaid = monthBonuses.filter((b) => b.Status === "Unpaid");
        const isPaying = payingMonth === key;

        const sumByCurrency = (list) => list.reduce((acc, b) => {
          const cur = b.BonusCurrency || "ALL";
          acc[cur] = (acc[cur] || 0) + parseFloat(b.BonusAmount || 0);
          return acc;
        }, {});

        const totalByCur   = sumByCurrency(monthBonuses);
        const paidByCur    = sumByCurrency(monthBonuses.filter((b) => b.Status === "Paid"));
        const pendingByCur = sumByCurrency(unpaid);

        const fmtCur = (cur, val) => cur === "EUR" ? `€ ${val.toFixed(2)}` : `${Math.round(val)} L`;
        const monthPending = Object.values(pendingByCur).reduce((s, v) => s + v, 0);

        return (
          <Card key={key} sx={{ mb: 2 }}>
            {/* Month header */}
            <Box
              sx={{
                px: 3, py: 2,
                borderBottom: "1px solid",
                borderColor: "divider",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                <Typography fontWeight={700} fontSize={16}>{monthLabel(key)}</Typography>
                <Chip label={`${monthBonuses.length} bonuse`} size="small" variant="outlined" />
                <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
                  {Object.entries(totalByCur).map(([cur, val]) => (
                    <Typography key={cur} variant="body2" color="text.secondary">
                      Total: <strong>{fmtCur(cur, val)}</strong>
                    </Typography>
                  ))}
                  {Object.entries(paidByCur).map(([cur, val]) => val > 0 && (
                    <Typography key={cur} variant="body2" color="success.main">
                      Paguar: <strong>{fmtCur(cur, val)}</strong>
                    </Typography>
                  ))}
                  {Object.entries(pendingByCur).map(([cur, val]) => val > 0 && (
                    <Typography key={cur} variant="body2" color="warning.main">
                      Mbetur: <strong>{fmtCur(cur, val)}</strong>
                    </Typography>
                  ))}
                </Box>
              </Box>

              {isAdmin && unpaid.length > 0 && (
                <Button
                  variant="contained"
                  size="small"
                  disabled={isPaying || payingMonth !== null}
                  onClick={() => handlePayAll(key, unpaid)}
                  startIcon={isPaying ? <CircularProgress size={14} color="inherit" /> : null}
                >
                  {isPaying ? "Duke paguar..." : `Paguaj të gjitha (${Object.entries(pendingByCur).map(([c, v]) => fmtCur(c, v)).join(" + ")})`}
                </Button>
              )}
            </Box>

            {/* Table */}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Data</TableCell>
                    <TableCell>Porosi #</TableCell>
                    {isAdmin && <TableCell>Shitësi</TableCell>}
                    {isAdmin && <TableCell>Dyqani</TableCell>}
                    <TableCell>Aksesori</TableCell>
                    <TableCell>Çmimi</TableCell>
                    <TableCell>Bonus</TableCell>
                    <TableCell>Statusi</TableCell>
                    {isAdmin && <TableCell />}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {monthBonuses.map((b) => {
                    const agentName = users.find((u) => u.ID === b.AgentID)?.Name ?? "—";
                    const storeName = stores.find((s) => s.StoreID === b.StoreID)?.StoreName ?? "—";
                    return (
                      <TableRow key={b.ID}>
                        <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                          {b.CreatedAt ? fmtDateTime(b.CreatedAt) : "—"}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>#{b.OrderID}</TableCell>
                        {isAdmin && <TableCell sx={{ fontWeight: 500 }}>{agentName}</TableCell>}
                        {isAdmin && <TableCell sx={{ color: "text.secondary" }}>{storeName}</TableCell>}
                        <TableCell sx={{ fontWeight: 500 }}>{b.ProductName}</TableCell>
                        <TableCell>{parseFloat(b.SalePrice).toFixed(2)} {b.Currency}</TableCell>
                        <TableCell sx={{ fontWeight: 700, color: "success.main" }}>
                          {Math.round(parseFloat(b.BonusAmount))} {b.BonusCurrency || "ALL"}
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
                                variant="outlined"
                                disabled={payingId === b.ID || isPaying}
                                onClick={() => handlePay(b)}
                              >
                                {payingId === b.ID
                                  ? <CircularProgress size={12} color="inherit" />
                                  : "Paguaj"}
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        );
      })}
    </Box>
  );
}
