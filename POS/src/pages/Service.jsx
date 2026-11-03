import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress,
  Divider, IconButton, InputAdornment, Snackbar, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Build, Search, Undo } from "@mui/icons-material";
import { getServiceItems, searchProductByIMEI, sendToService, returnFromService } from "../services/api";
import PageHeader from "../components/PageHeader";
import dayjs from "dayjs";

export default function ServicePage() {
  const storeId  = localStorage.getItem("StoreID");
  const isAdmin  = localStorage.getItem("role")?.toLowerCase() === "admin";
  const userId   = localStorage.getItem("ID");

  const [serviceItems, setServiceItems] = useState([]);
  const [imeiQuery, setImeiQuery]       = useState("");
  const [results, setResults]           = useState([]);
  const [selected, setSelected]         = useState(null);
  const [reason, setReason]             = useState("");
  const [searching, setSearching]       = useState(false);
  const [submitting, setSubmitting]     = useState(false);
  const [snackbar, setSnackbar]         = useState({ open: false, message: "", severity: "info" });

  const showSnack = (message, severity = "info") =>
    setSnackbar({ open: true, message, severity });

  const loadServiceItems = () =>
    getServiceItems(isAdmin ? null : storeId)
      .then(setServiceItems)
      .catch(console.error);

  useEffect(() => { loadServiceItems(); }, []);

  const handleSearch = async () => {
    if (!imeiQuery.trim()) return;
    setSearching(true);
    setSelected(null);
    setResults([]);
    try {
      const data = await searchProductByIMEI(imeiQuery.trim(), isAdmin ? null : storeId);
      if (data.length === 0) {
        const elsewhere = isAdmin ? [] : await searchProductByIMEI(imeiQuery.trim(), null);
        showSnack(
          elsewhere.length > 0
            ? "Ky produkt ndodhet në një dyqan tjetër (ID " + elsewhere[0].StoreID + "), jo në dyqanin tuaj."
            : "Nuk u gjet asnjë produkt me këtë IMEI.",
          "warning"
        );
      }
      setResults(data);
    } catch (err) {
      showSnack("Gabim gjatë kërkimit: " + err.message, "error");
    } finally {
      setSearching(false);
    }
  };

  const handleSend = useSubmitLock(async () => {
    if (!selected) return;
    if (!reason.trim()) { showSnack("Shkruani arsyen e dërgimit.", "warning"); return; }
    setSubmitting(true);
    try {
      await sendToService({ productId: selected.ID, reason, sentBy: parseInt(userId) });
      showSnack("Produkti u dërgua në servis!", "success");
      setImeiQuery(""); setResults([]); setSelected(null); setReason("");
      loadServiceItems();
    } catch (err) {
      showSnack("Gabim: " + err.message, "error");
    } finally {
      setSubmitting(false);
    }
  });

  const handleReturn = useSubmitLock(async (serviceId) => {
    try {
      await returnFromService(serviceId);
      showSnack("Produkti u kthye në stok!", "success");
      loadServiceItems();
    } catch (err) {
      showSnack("Gabim: " + err.message, "error");
    }
  });

  return (
    <Box>
      <PageHeader
        title="Servis"
        subtitle={`${serviceItems.length} produkt në servis`}
      />

      {/* Send to service */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} mb={2}>
            Dërgo produkt në servis
          </Typography>

          <Box sx={{ display: "flex", gap: 1.5, mb: 2 }}>
            <TextField
              label="Kërko me IMEI"
              value={imeiQuery}
              onChange={(e) => setImeiQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              sx={{ flex: 1 }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={handleSearch} disabled={searching} size="small">
                      {searching ? <CircularProgress size={18} /> : <Search fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button variant="outlined" onClick={handleSearch} disabled={searching}>
              Kërko
            </Button>
          </Box>

          {/* Search results */}
          {results.length > 0 && (
            <Box sx={{ mb: 2 }}>
              {results.map((p) => (
                <Box
                  key={p.ID}
                  onClick={() => setSelected(p)}
                  sx={{
                    p: 1.5, mb: 1, border: "2px solid",
                    borderColor: selected?.ID === p.ID ? "primary.main" : "divider",
                    borderRadius: 2, cursor: "pointer",
                    bgcolor: selected?.ID === p.ID ? "rgba(37,99,235,0.09)" : "transparent",
                    "&:hover": { borderColor: "primary.main" },
                  }}
                >
                  <Typography fontWeight={600}>{p.Name}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    IMEI: {p.IMEI || "—"} · {p.Color || "—"} · {p.Storage || "—"} · {p.SalePrice} {p.Currency}{isAdmin ? ` · Dyqani ${p.StoreID}` : ""}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}

          {selected && (
            <>
              <Divider sx={{ mb: 2 }} />
              <Box sx={{ p: 1.5, bgcolor: "rgba(37,99,235,0.09)", borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" fontWeight={600}>{selected.Name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  IMEI: {selected.IMEI || "—"} · {selected.Color} · {selected.Storage}
                </Typography>
              </Box>
              <TextField
                label="Arsyeja e dërgimit në servis"
                multiline
                rows={2}
                fullWidth
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="p.sh. Ekran i thyer, bateri problematike..."
                sx={{ mb: 2 }}
              />
              <Button
                variant="contained"
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <Build />}
                onClick={handleSend}
                disabled={submitting}
              >
                Dërgo në Servis
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {/* Products at service */}
      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 2, pt: 2, pb: 1 }}>
            <Typography variant="subtitle2" fontWeight={600}>
              Produkte në Servis
            </Typography>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Produkti</TableCell>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Ngjyra</TableCell>
                  <TableCell>Memoria</TableCell>
                  <TableCell>Arsyeja</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {serviceItems.map((item) => (
                  <TableRow key={item.ID}>
                    <TableCell sx={{ fontWeight: 500 }}>{item.ProductName}</TableCell>
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13 }}>
                      {item.IMEI || "—"}
                    </TableCell>
                    <TableCell>{item.Color || "—"}</TableCell>
                    <TableCell>{item.Storage || "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary", maxWidth: 200 }}>
                      {item.Reason || "—"}
                    </TableCell>
                    <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                      {item.SentDate ? dayjs(item.SentDate).format("DD/MM/YYYY") : "—"}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        color="success"
                        startIcon={<Undo fontSize="small" />}
                        onClick={() => handleReturn(item.ID)}
                      >
                        Kthe në Stok
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {serviceItems.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka produkte në servis.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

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
