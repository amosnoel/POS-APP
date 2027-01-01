import { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Typography, CircularProgress,
  ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import { Store } from "@mui/icons-material";
import { LineChart, BarChart } from "@mui/x-charts";
import { getDailySales, getWeeklySales, getOrders, getUsers, getStores, getEurToAllRate, FALLBACK_EUR_ALL_RATE, balanceInAll, fmtAll } from "../services/api";
import PageHeader from "../components/PageHeader";

function SectionTitle({ children }) {
  return (
    <Typography fontWeight={700} fontSize={15} color="text.primary" mb={2}>
      {children}
    </Typography>
  );
}

export default function AnalyticsPage() {
  const [view, setView] = useState("ditore");
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState([]);
  const [weekly, setWeekly] = useState([]);
  const [agentSales, setAgentSales] = useState([]);
  const [stores, setStores] = useState([]);
  const [eurAllRate, setEurAllRate] = useState(FALLBACK_EUR_ALL_RATE);

  useEffect(() => {
    getEurToAllRate().then(setEurAllRate).catch(console.error);
    Promise.all([
      getDailySales(),
      getWeeklySales(),
      getOrders(),
      getUsers(),
      getStores(),
    ]).then(([d, w, orders, users, storeList]) => {
      setDaily(d);
      setWeekly(w);

      const byAgent = {};
      for (const o of orders) {
        const id = o.AgentID;
        if (!id) continue;
        if (!byAgent[id]) byAgent[id] = { id, eur: 0, all: 0 };
        if (o.Currency === "EUR") byAgent[id].eur += parseFloat(o.AmountPaid) || 0;
        else byAgent[id].all += parseFloat(o.AmountPaid) || 0;
      }
      const userMap = {};
      for (const u of users) userMap[u.ID] = u.Name;

      const agentRows = Object.values(byAgent)
        .map((a) => ({ ...a, name: userMap[a.id] ?? `Agent ${a.id}` }))
        .sort((a, b) => b.eur - a.eur);
      setAgentSales(agentRows);
      setStores(storeList);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  const chartData = view === "ditore" ? daily : weekly;
  const xLabels = chartData.map((r) => (view === "ditore" ? r.day : `J${String(r.week).slice(-2)}`));
  const eurValues = chartData.map((r) => r.total_eur);
  const allValues = chartData.map((r) => r.total_all);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader title="Analitika" subtitle="Statistika dhe raporte të shitjeve" />

      {/* Revenue chart */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2, flexWrap: "wrap", gap: 1 }}>
            <SectionTitle>Të ardhurat</SectionTitle>
            <ToggleButtonGroup
              value={view}
              exclusive
              size="small"
              onChange={(_, v) => v && setView(v)}
            >
              <ToggleButton value="ditore">Ditore</ToggleButton>
              <ToggleButton value="javore">Javore</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {chartData.length === 0 ? (
            <Typography color="text.secondary" textAlign="center" py={4}>
              Nuk ka të dhëna.
            </Typography>
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <LineChart
                xAxis={[{ scaleType: "point", data: xLabels, tickLabelStyle: { fontSize: 11 } }]}
                series={[
                  { data: eurValues, label: "EUR", color: "#2563eb", curve: "linear" },
                  { data: allValues, label: "ALL", color: "#7c3aed", curve: "linear" },
                ]}
                height={300}
                margin={{ left: 60, right: 20, top: 20, bottom: 40 }}
              />
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Top agents chart */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <SectionTitle>Agjentët me më shumë shitje</SectionTitle>
          {agentSales.length === 0 ? (
            <Typography color="text.secondary" textAlign="center" py={4}>
              Nuk ka të dhëna.
            </Typography>
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <BarChart
                xAxis={[{ scaleType: "band", data: agentSales.map((a) => a.name), tickLabelStyle: { fontSize: 12 } }]}
                series={[
                  { data: agentSales.map((a) => parseFloat(a.eur.toFixed(2))), label: "EUR", color: "#2563eb" },
                  { data: agentSales.map((a) => parseFloat(a.all.toFixed(0))), label: "ALL", color: "#7c3aed" },
                ]}
                height={280}
                margin={{ left: 60, right: 20, top: 20, bottom: 50 }}
              />
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Per-store revenue cards */}
      <Card>
        <CardContent>
          <SectionTitle>Xhiro sipas dyqanit</SectionTitle>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            {stores.map((s) => (
              <Box
                key={s.StoreID}
                sx={{
                  flex: "1 1 200px",
                  p: 2,
                  borderRadius: 2,
                  border: "1px solid",
                  borderColor: "divider",
                  bgcolor: "background.default",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                  <Store fontSize="small" color="primary" />
                  <Typography fontWeight={700} fontSize={14}>{s.StoreName}</Typography>
                </Box>
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" display="block">EUR</Typography>
                    <Typography fontWeight={700} color="primary.main">€ {parseFloat(s.Balance).toFixed(2)}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" display="block">ALL</Typography>
                    <Typography fontWeight={700} color="secondary.main">{parseFloat(s.ALL_Balance).toFixed(0)} L</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" display="block">Gjithsej</Typography>
                    <Typography fontWeight={700} color="success.main">{fmtAll(balanceInAll(s.Balance, s.ALL_Balance, eurAllRate))}</Typography>
                  </Box>
                </Box>
                {s.Location && (
                  <Typography variant="caption" color="text.secondary" mt={0.5} display="block">
                    {s.Location}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
