import React, { useEffect, useState } from "react";
import {
  Box, Typography, Button, Card, CardContent, CircularProgress,
  Snackbar, Alert, Divider, Chip, Collapse, IconButton, Table,
  TableHead, TableRow, TableCell, TableBody,
} from "@mui/material";
import {
  LockOpen, Lock, ShoppingCart, LocalShipping,
  ExpandMore, ExpandLess, PictureAsPdf,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getCurrentTurn, getAllTurns, closeTurn, getTurnSales, getTurnSupplies } from "../services/api";
import PageHeader from "../components/PageHeader";

const StatBox = ({ label, value, border = "#dcfce7" }) => (
  <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, border: `1px solid ${border}`, flex: "1 1 120px" }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography fontWeight={700} fontSize={16}>{value}</Typography>
  </Box>
);

const TurnHistoryRow = ({ turn, index }) => {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleToggle = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (details) return;
    setLoading(true);
    try {
      const [o, s] = await Promise.all([getTurnSales(turn.TurnID), getTurnSupplies(turn.TurnID)]);
      setDetails({ orders: o, supplies: s });
    } catch { setDetails({ orders: [], supplies: [] }); }
    finally { setLoading(false); }
  };

  const handleZReport = () => {
    if (!details) return;
    const doc = new jsPDF();
    const storeName = turn.stores?.StoreName ?? `Dyqani #${turn.StoreID}`;

    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text(`Raport Z - Turn #${index + 1} - ${storeName}`, 14, 20);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Hapur: ${new Date(turn.OpenedAt).toLocaleString("en-GB")}`, 14, 32);
    if (turn.ClosedAt) {
      doc.text(`Mbyllur: ${new Date(turn.ClosedAt).toLocaleString("en-GB")}`, 14, 40);
    }
    doc.text(`Balanca EUR: € ${turn.Balance}`, 14, 50);
    doc.text(`Balanca ALL: ${turn.ALL_Balance} L`, 14, 58);

    let currentY = 68;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(`Shitjet (${details.orders.length})`, 14, currentY);
    currentY += 4;

    autoTable(doc, {
      startY: currentY,
      head: [["Klienti", "Produktet", "Paguar", "Monedha", "Statusi"]],
      body: details.orders.map((o) => [
        o.ClientName || "—",
        (o.Products ?? []).join(", ") || "—",
        String(o.AmountPaid ?? ""),
        o.Currency || "",
        o.Status || "",
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [37, 99, 235] },
    });

    currentY = doc.lastAutoTable.finalY + 10;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(`Furnizimet (${details.supplies.length})`, 14, currentY);
    currentY += 4;

    autoTable(doc, {
      startY: currentY,
      head: [["Furnitori", "Produktet", "Vlera", "Monedha"]],
      body: details.supplies.map((s) => [
        s.SupplierName || "—",
        (s.Products ?? []).join(", ") || "—",
        String(s.SupplyValue ?? ""),
        s.SupplyCurrency || "",
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [220, 38, 38] },
    });

    currentY = doc.lastAutoTable.finalY + 12;

    const totalEUR = details.orders.filter((o) => o.Currency === "EUR").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
    const totalALL = details.orders.filter((o) => o.Currency === "ALL").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(`Total EUR: € ${totalEUR.toFixed(2)}`, 14, currentY);
    doc.text(`Total ALL: ${totalALL.toFixed(2)} L`, 14, currentY + 8);

    doc.save(`raport_z_turn_${index + 1}.pdf`);
  };

  return (
    <Card sx={{ mb: 1.5, overflow: "hidden" }}>
      {/* Header row */}
      <Box
        onClick={handleToggle}
        sx={{
          display: "flex", alignItems: "center", gap: 2, px: 2.5, py: 2,
          cursor: "pointer", "&:hover": { bgcolor: "action.hover" }, transition: "background 0.15s",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
            <Typography fontWeight={700} fontSize={14}>Turn #{index + 1}</Typography>
            <Chip
              label={turn.ClosedAt ? "Closed" : "Open"}
              size="small"
              color={turn.ClosedAt ? "default" : "success"}
              variant="outlined"
            />
            {turn.stores?.StoreName && (
              <Chip label={turn.stores.StoreName} size="small" variant="outlined" color="primary" />
            )}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Hapur: {new Date(turn.OpenedAt).toLocaleString("en-GB")}
            {turn.ClosedAt && ` · Mbyllur: ${new Date(turn.ClosedAt).toLocaleString("en-GB")}`}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", gap: 2.5, alignItems: "center" }}>
          <Box sx={{ textAlign: "right" }}>
            <Typography variant="caption" color="text.secondary" display="block">EUR</Typography>
            <Typography fontWeight={700} fontSize={14} color="primary.main">€ {turn.Balance}</Typography>
          </Box>
          <Box sx={{ textAlign: "right" }}>
            <Typography variant="caption" color="text.secondary" display="block">ALL</Typography>
            <Typography fontWeight={700} fontSize={14} color="#7c3aed">{turn.ALL_Balance} L</Typography>
          </Box>
          <IconButton size="small" sx={{ color: "text.secondary" }}>
            {open ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        </Box>
      </Box>

      {/* Expanded detail */}
      <Collapse in={open}>
        <Divider />
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={24} />
          </Box>
        ) : details && (
          <Box>
            <Box sx={{ display: "flex", gap: 0, flexWrap: "wrap" }}>
              {/* Sales */}
              <Box sx={{ flex: "1 1 300px", borderRight: "1px solid", borderColor: "divider" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <ShoppingCart fontSize="small" color="success" />
                  <Typography fontWeight={600} fontSize={13}>Shitjet ({details.orders.length})</Typography>
                </Box>
                {details.orders.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka shitje.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Klienti</TableCell>
                        <TableCell>Produktet</TableCell>
                        <TableCell align="right">Paguar</TableCell>
                        <TableCell align="right">Statusi</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {details.orders.map((o, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ fontWeight: 500 }}>{o.ClientName || "—"}</TableCell>
                          <TableCell sx={{ color: "text.secondary", fontSize: 12 }}>
                            {o.Products?.join(", ") || "—"}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "success.main" }}>
                            {o.AmountPaid} {o.Currency}
                          </TableCell>
                          <TableCell align="right">
                            <Chip
                              label={o.Status}
                              size="small"
                              color={o.Status === "Paid" ? "success" : o.Status === "Partial" ? "info" : "warning"}
                              variant="outlined"
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Box>

              {/* Supplies */}
              <Box sx={{ flex: "1 1 280px" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <LocalShipping fontSize="small" color="error" />
                  <Typography fontWeight={600} fontSize={13}>Blerjet ({details.supplies.length})</Typography>
                </Box>
                {details.supplies.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka blerje.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Furnitori</TableCell>
                        <TableCell>Produktet</TableCell>
                        <TableCell align="right">Vlera</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {details.supplies.map((s, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ fontWeight: 500 }}>{s.SupplierName || "—"}</TableCell>
                          <TableCell sx={{ color: "text.secondary", fontSize: 12 }}>
                            {s.Products?.join(", ") || "—"}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "error.main" }}>
                            -{s.SupplyValue} {s.SupplyCurrency}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Box>
            </Box>
            {turn.ClosedAt && (
              <Box sx={{ px: 2.5, py: 2, borderTop: "1px solid", borderColor: "divider", display: "flex", justifyContent: "flex-end" }}>
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<PictureAsPdf />}
                  onClick={handleZReport}
                >
                  Shkarko Raportin Z
                </Button>
              </Box>
            )}
          </Box>
        )}
      </Collapse>
    </Card>
  );
};

const TurnPage = () => {
  const [turnData, setTurnData] = useState(null);
  const [allTurns, setAllTurns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const userId = localStorage.getItem("ID");
  const navigate = useNavigate();

  const fetchTurnData = async () => {
    const turn = await getCurrentTurn(userId);
    setTurnData(turn);
  };

  const fetchAllTurns = async () => {
    const turns = await getAllTurns(userId);
    setAllTurns(turns ?? []);
  };

  const fetchOrdersAndSupplies = async () => {
    if (!turnData?.TurnID) return;
    try {
      const [o, s] = await Promise.all([getTurnSales(turnData.TurnID), getTurnSupplies(turnData.TurnID)]);
      setOrders(o);
      setSupplies(s);
    } catch (err) {
      console.error("Failed to load turn details:", err);
    }
  };

  const handleCloseTurn = async () => {
    try {
      await closeTurn(userId);
      setSnackbar({ open: true, message: "Turni u mbyll me sukses.", severity: "success" });
      setTurnData(null);
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      localStorage.removeItem("Turn");
      await fetchAllTurns();
      navigate("/login");
    } catch (err) {
      const msg = err.message?.includes("No open turn") ? "Nuk u gjet asnjë turn aktiv." : err.message || "Gabim gjatë mbylljes.";
      setSnackbar({ open: true, message: msg, severity: "error" });
    }
  };

  useEffect(() => {
    if (!userId) { setLoading(false); return; }
    Promise.all([fetchTurnData(), fetchAllTurns()]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (turnData) fetchOrdersAndSupplies();
  }, [turnData]);

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <PageHeader title="Turnet" subtitle="Menaxho turnin aktiv dhe historikun" />

      {/* Active turn */}
      {turnData ? (
        <Card sx={{ mb: 3, border: "1px solid #bbf7d0", bgcolor: "#f0fdf4" }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LockOpen color="success" />
                <Typography fontWeight={700} color="success.dark">Turni Aktiv</Typography>
                <Chip label="Open" color="success" size="small" />
              </Box>
              <Button variant="contained" color="error" startIcon={<Lock />} onClick={handleCloseTurn}>
                Mbyll Turnin
              </Button>
            </Box>
            <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
              <StatBox label="Xhiro EUR" value={`€ ${turnData.Balance}`} />
              <StatBox label="Xhiro ALL" value={`${turnData.ALL_Balance} L`} />
              <StatBox label="Hapur Nga" value={new Date(turnData.OpenedAt).toLocaleString("en-GB")} />
              <StatBox label="Dyqani" value={turnData.stores?.StoreName ?? `#${turnData.StoreID}`} />
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Card sx={{ mb: 3, border: "1px solid #fee2e2", bgcolor: "#fff7f7", p: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Lock color="error" />
            <Typography color="error.main" fontWeight={600}>Nuk ka turn aktiv.</Typography>
          </Box>
        </Card>
      )}

      {/* Sales & Supplies for active turn */}
      {turnData && (
        <Box sx={{ display: "flex", gap: 2.5, mb: 3, flexWrap: "wrap" }}>
          <Card sx={{ flex: "1 1 300px" }}>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                <ShoppingCart fontSize="small" color="success" />
                <Typography fontWeight={600}>Shitjet ({orders.length})</Typography>
              </Box>
              <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                {orders.length === 0 ? (
                  <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka shitje.</Typography>
                ) : orders.map((order, i) => (
                  <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid #f8fafc" }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                      <Typography fontWeight={600}>{order.ClientName || "—"}</Typography>
                      <Typography fontWeight={600} color="success.main">{order.AmountPaid} {order.Currency}</Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                      {order.Products?.join(", ") || "Pa produkte"}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>

          <Card sx={{ flex: "1 1 300px" }}>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                <LocalShipping fontSize="small" color="error" />
                <Typography fontWeight={600}>Blerjet ({supplies.length})</Typography>
              </Box>
              <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                {supplies.length === 0 ? (
                  <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka blerje.</Typography>
                ) : supplies.map((supply, i) => (
                  <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid #f8fafc" }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                      <Typography fontWeight={600}>{supply.SupplierName}</Typography>
                      <Typography fontWeight={600} color="error.main">-{supply.SupplyValue} {supply.SupplyCurrency}</Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                      {supply.Products?.join(", ") || "Pa produkte"}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Box>
      )}

      <Divider sx={{ my: 3 }} />

      <Typography fontWeight={700} fontSize={18} mb={2} color="text.primary">
        Historiku i Turneve
      </Typography>

      {allTurns.length === 0 ? (
        <Typography color="text.secondary">Nuk ka historik turnesh.</Typography>
      ) : (
        allTurns.map((turn, i) => (
          <TurnHistoryRow key={turn.TurnID ?? i} turn={turn} index={i} />
        ))
      )}

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TurnPage;
