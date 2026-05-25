import { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Typography, Button, ToggleButtonGroup,
  ToggleButton, Autocomplete, TextField, CircularProgress, Snackbar, Alert,
} from "@mui/material";
import {
  Download, Assessment, Inventory2, AccountBalance, SwapHoriz,
} from "@mui/icons-material";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";
import PageHeader from "../components/PageHeader";
import { getStores, getUsers } from "../services/api";
import { resolveRange } from "../services/reports/dateRange";
import {
  downloadSalesReport,
  downloadInventoryReport,
  downloadFinancialReport,
  downloadTurnReport,
} from "../services/reports";

const PRESETS = [
  { value: "sot",    label: "Sot" },
  { value: "jave",   label: "Kjo javë" },
  { value: "muaj",   label: "Ky muaj" },
  { value: "custom", label: "Personalizuar" },
];

const REPORTS = [
  {
    key: "sales",
    label: "Raport Shitjesh",
    description: "Shitje sipas agjentit, ditës, dyqanit dhe produktit. 6 flete.",
    icon: <Assessment />,
    color: "#2563eb",
  },
  {
    key: "inventory",
    label: "Raport Stoku",
    description: "Stoku aktual, sipas dyqanit/modelit, dhe lëvizjet IN/OUT. 5 flete.",
    icon: <Inventory2 />,
    color: "#7c3aed",
  },
  {
    key: "financial",
    label: "Raport Financiar",
    description: "Fitim neto: të ardhura − furnizime − shpenzime − kthime − bonuse. 6 flete.",
    icon: <AccountBalance />,
    color: "#059669",
  },
  {
    key: "turn",
    label: "Raport Turni",
    description: "Turne sipas agjentit, dyqanit dhe ditës, me shitje dhe furnizime. 5 flete.",
    icon: <SwapHoriz />,
    color: "#d97706",
  },
];

export default function ReportsPage() {
  const [preset, setPreset]             = useState("muaj");
  const [startDate, setStartDate]       = useState(dayjs().startOf("month"));
  const [endDate, setEndDate]           = useState(dayjs().endOf("month"));
  const [stores, setStores]             = useState([]);
  const [users, setUsers]               = useState([]);
  const [selectedStore, setSelectedStore] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [loadingKey, setLoadingKey]     = useState(null);
  const [snackbar, setSnackbar]         = useState({ open: false, message: "", severity: "success" });

  useEffect(() => {
    Promise.all([getStores(), getUsers()]).then(([s, u]) => {
      setStores(s);
      setUsers(u.filter((u) => u.Role?.toLowerCase() !== "admin"));
    });
  }, []);

  const handlePreset = (_, v) => {
    if (!v) return;
    setPreset(v);
    if (v !== "custom") {
      const r = resolveRange(v, startDate, endDate);
      setStartDate(r.start);
      setEndDate(r.end);
    }
  };

  async function handleDownload(key) {
    setLoadingKey(key);
    try {
      const range     = resolveRange(preset, startDate, endDate);
      const storeId   = selectedStore?.StoreID ?? null;
      const agentId   = selectedAgent?.ID ?? null;
      const storeName = selectedStore?.StoreName ?? null;
      const agentName = selectedAgent?.Name ?? null;

      if (key === "sales")     await downloadSalesReport({ range, storeId, agentId, storeName, agentName });
      if (key === "inventory") await downloadInventoryReport({ range, storeId, storeName });
      if (key === "financial") await downloadFinancialReport({ range, storeId, storeName });
      if (key === "turn")      await downloadTurnReport({ range, storeId, storeName });

      setSnackbar({ open: true, message: "Raporti u shkarkua me sukses!", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: `Gabim: ${e.message}`, severity: "error" });
    } finally {
      setLoadingKey(null);
    }
  }

  return (
    <Box>
      <PageHeader title="Raporte" subtitle="Eksporto raporte Excel me shumë flete dhe totale" />

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography fontWeight={700} fontSize={14} mb={2}>
            Filtrat e periudhës
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start" }}>
            <ToggleButtonGroup value={preset} exclusive size="small" onChange={handlePreset}>
              {PRESETS.map((p) => (
                <ToggleButton key={p.value} value={p.value}>
                  {p.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>

            {preset === "custom" && (
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DatePicker
                  label="Nga"
                  value={startDate}
                  onChange={setStartDate}
                  slotProps={{ textField: { size: "small" } }}
                />
                <DatePicker
                  label="Deri"
                  value={endDate}
                  onChange={setEndDate}
                  slotProps={{ textField: { size: "small" } }}
                />
              </LocalizationProvider>
            )}

            <Autocomplete
              size="small"
              sx={{ minWidth: 180 }}
              options={stores}
              getOptionLabel={(o) => o.StoreName ?? ""}
              value={selectedStore}
              onChange={(_, v) => setSelectedStore(v)}
              renderInput={(params) => <TextField {...params} label="Dyqani (opsional)" />}
            />
            <Autocomplete
              size="small"
              sx={{ minWidth: 180 }}
              options={users}
              getOptionLabel={(o) => o.Name ?? ""}
              value={selectedAgent}
              onChange={(_, v) => setSelectedAgent(v)}
              renderInput={(params) => <TextField {...params} label="Agjenti (vetëm shitjet)" />}
            />
          </Box>
        </CardContent>
      </Card>

      {/* Report cards */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
        {REPORTS.map((r) => (
          <Card key={r.key}>
            <CardContent sx={{ display: "flex", alignItems: "flex-start", gap: 2 }}>
              <Box
                sx={{
                  width: 44, height: 44, borderRadius: 2,
                  bgcolor: r.color + "1a",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: r.color, flexShrink: 0,
                }}
              >
                {r.icon}
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography fontWeight={700} fontSize={15} mb={0.5}>
                  {r.label}
                </Typography>
                <Typography variant="body2" color="text.secondary" mb={1.5}>
                  {r.description}
                </Typography>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={
                    loadingKey === r.key
                      ? <CircularProgress size={16} color="inherit" />
                      : <Download />
                  }
                  onClick={() => handleDownload(r.key)}
                  disabled={!!loadingKey}
                  sx={{ bgcolor: r.color, "&:hover": { bgcolor: r.color, filter: "brightness(0.88)" } }}
                >
                  Shkarko Excel
                </Button>
              </Box>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
