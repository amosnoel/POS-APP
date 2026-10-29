import React, { useEffect, useState, useCallback, useRef } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import { fmtDateTime, fmtTime } from "../lib/date";
import {
  Box, Typography, Button, Card, CardContent, CircularProgress,
  Snackbar, Alert, Divider, Chip, Collapse, IconButton, Table,
  TableHead, TableRow, TableCell, TableBody, Dialog, DialogTitle,
  DialogActions, DialogContent, FormControl, InputLabel, Select, MenuItem,
} from "@mui/material";
import {
  LockOpen, Lock, ShoppingCart, LocalShipping, Build,
  ExpandMore, ExpandLess, PictureAsPdf, Refresh, Add,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  getOpenStoreTurn, getOrOpenStoreTurn, closeStoreTurn,
  getStoreTurns, getAllOpenTurns, getAllTurnsAdmin,
  getTurnSales, getTurnSupplies, getTurnClientServices, getUsers, getStoresList,
  getEurToAllRate,
} from "../services/api";
import PageHeader from "../components/PageHeader";

const StatBox = ({ label, value, border = "rgba(22,163,74,0.16)" }) => (
  <Box sx={{ p: 2, bgcolor: "background.paper", borderRadius: 2, border: `1px solid ${border}`, flex: "1 1 120px" }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography fontWeight={700} fontSize={16} color="text.primary">{value}</Typography>
  </Box>
);

const OrderItemsTable = ({ orders, rate, isAdmin }) => {
  if (!orders.length) {
    return <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka shitje.</Typography>;
  }
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Klienti</TableCell>
          <TableCell>Produkti</TableCell>
          <TableCell align="right">Blerje</TableCell>
          <TableCell align="right">Shitje</TableCell>
          {isAdmin && <TableCell align="right">Fitim</TableCell>}
        </TableRow>
      </TableHead>
      <TableBody>
        {orders.flatMap((o) =>
          o.Items && o.Items.length > 0
            ? o.Items.map((item, idx) => {
                const cost = parseFloat(item.CostPrice) || 0;
                const costIsAll = (item.CostCurrency || 'EUR') === 'ALL';
                const costEur = costIsAll ? (rate ? cost / rate : null) : cost;
                const sale = parseFloat(item.Price) || 0;
                const saleEur = o.Currency === "EUR" ? sale : (rate ? sale / rate : null);
                const marginEur = costEur !== null && saleEur !== null ? saleEur - costEur : null;
                return (
                  <TableRow key={`${o.ID}-${idx}`}>
                    <TableCell sx={{ fontWeight: 500, fontSize: 12, verticalAlign: "top" }}>
                      {idx === 0 ? (o.ClientName || "—") : ""}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, color: "text.secondary" }}>{item.ProductName || "—"}</TableCell>
                    <TableCell align="right" sx={{ fontSize: 12, color: "text.secondary" }}>
                      {costIsAll ? `${cost.toFixed(0)} L` : `€${cost.toFixed(2)}`}
                    </TableCell>
                    <TableCell align="right" sx={{ fontSize: 12, fontWeight: 600, color: "success.main" }}>
                      {sale.toFixed(2)} {o.Currency}
                    </TableCell>
                    {isAdmin && (
                      <TableCell align="right" sx={{ fontSize: 12, fontWeight: 700, color: marginEur !== null && marginEur >= 0 ? "success.main" : "error.main" }}>
                        {marginEur !== null ? `${marginEur >= 0 ? "+" : ""}€${marginEur.toFixed(2)}` : "—"}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            : [
                <TableRow key={o.ID}>
                  <TableCell sx={{ fontWeight: 500, fontSize: 12 }}>{o.ClientName || "—"}</TableCell>
                  <TableCell sx={{ color: "text.secondary", fontSize: 12 }}>{o.Products?.join(", ") || "—"}</TableCell>
                  <TableCell align="right" sx={{ fontSize: 12 }}>—</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: "success.main", fontSize: 12 }}>{o.AmountPaid} {o.Currency}</TableCell>
                  {isAdmin && <TableCell align="right" sx={{ fontSize: 12 }}>—</TableCell>}
                </TableRow>,
              ]
        )}
      </TableBody>
    </Table>
  );
};

function calcProfit(orders, rate) {
  let totalCostEur = 0, totalCostAll = 0;
  for (const o of orders) {
    for (const item of (o.Items || [])) {
      const cost = parseFloat(item.CostPrice) || 0;
      if ((item.CostCurrency || 'EUR') === 'ALL') totalCostAll += cost;
      else totalCostEur += cost;
    }
  }
  if (totalCostEur === 0 && totalCostAll === 0) return null;
  const revenueEur = orders.filter((o) => o.Currency === "EUR").reduce((s, o) => s + (o.TotalSale ?? 0), 0);
  const revenueAll = orders.filter((o) => o.Currency === "ALL").reduce((s, o) => s + (o.TotalSale ?? 0), 0);
  return revenueEur + revenueAll / rate - totalCostEur - totalCostAll / rate;
}

function calcServiceProfit(services, rate) {
  if (!services || services.length === 0) return null;
  let profit = 0;
  for (const s of services) {
    const price = parseFloat(s.Price) || 0;
    const cost  = parseFloat(s.Cost)  || 0;
    profit += (s.Currency     === "ALL" ? price / rate : price)
            - (s.CostCurrency === "ALL" ? cost  / rate : cost);
  }
  return profit;
}

// Shared row component for turn history (both agent and admin views)
const TurnHistoryRow = ({ turn, index, rate }) => {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";

  const handleToggle = useSubmitLock(async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (details) return;
    setLoading(true);
    try {
      const [o, s, svc] = await Promise.all([getTurnSales(turn.TurnID), getTurnSupplies(turn.TurnID), getTurnClientServices(turn.TurnID)]);
      setDetails({ orders: o, supplies: s, services: svc });
    } catch { setDetails({ orders: [], supplies: [], services: [] }); }
    finally { setLoading(false); }
  });

  const handleZReport = () => {
    if (!details) return;
    const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
    const doc = new jsPDF();
    const storeName = turn.stores?.StoreName ?? `Dyqani #${turn.StoreID}`;
    doc.setFontSize(18); doc.setFont("helvetica", "bold");
    doc.text(`Raport Z - ${storeName}`, 14, 20);
    doc.setFontSize(11); doc.setFont("helvetica", "normal");
    doc.text(`Hapur: ${fmtDateTime(turn.OpenedAt)}`, 14, 32);
    if (turn.ClosedAt) doc.text(`Mbyllur: ${fmtDateTime(turn.ClosedAt)}`, 14, 40);
    doc.text(`Balanca EUR: € ${turn.Balance}`, 14, 50);
    doc.text(`Balanca ALL: ${turn.ALL_Balance} L`, 14, 58);
    let y = 68;
    doc.setFont("helvetica", "bold"); doc.setFontSize(13);
    doc.text(`Shitjet (${details.orders.length})`, 14, y); y += 4;
    autoTable(doc, {
      startY: y,
      head: [["Klienti", "Produktet", "Paguar", "Monedha", "Statusi"]],
      body: details.orders.map((o) => [o.ClientName || "—", (o.Products ?? []).join(", ") || "—", String(o.AmountPaid ?? ""), o.Currency || "", o.Status || ""]),
      styles: { fontSize: 9 }, headStyles: { fillColor: [37, 99, 235] },
    });
    y = doc.lastAutoTable.finalY + 10;
    doc.setFont("helvetica", "bold"); doc.setFontSize(13);
    doc.text(`Furnizimet (${details.supplies.length})`, 14, y); y += 4;
    autoTable(doc, {
      startY: y,
      head: [["Furnitori", "Produktet", "Vlera", "Monedha"]],
      body: details.supplies.map((s) => [s.SupplierName || "—", (s.Products ?? []).join(", ") || "—", String(s.SupplyValue ?? ""), s.SupplyCurrency || ""]),
      styles: { fontSize: 9 }, headStyles: { fillColor: [220, 38, 38] },
    });
    y = doc.lastAutoTable.finalY + 10;
    const services = details.services ?? [];
    doc.setFont("helvetica", "bold"); doc.setFontSize(13);
    doc.text(`Shërbime (${services.length})`, 14, y); y += 4;
    autoTable(doc, {
      startY: y,
      head: [isAdmin
        ? ["Klienti", "Pajisja", "IMEI", "Çmimi", "Kosto", "Fitim"]
        : ["Klienti", "Pajisja", "IMEI", "Çmimi"]],
      body: services.map((s) => {
        const price = parseFloat(s.Price) || 0;
        const cost  = parseFloat(s.Cost)  || 0;
        const priceEur = s.Currency     === "ALL" && rate ? price / rate : price;
        const costEur  = s.CostCurrency === "ALL" && rate ? cost  / rate : cost;
        const margin   = rate ? priceEur - costEur : null;
        const row = [
          s.ClientName || "—",
          s.DeviceName || "—",
          s.IMEI || "—",
          `${price.toFixed(2)} ${s.Currency}`,
        ];
        if (isAdmin) {
          row.push(`${cost.toFixed(2)} ${s.CostCurrency}`);
          row.push(margin !== null ? `€${margin.toFixed(2)}` : "—");
        }
        return row;
      }),
      styles: { fontSize: 9 }, headStyles: { fillColor: [217, 119, 6] },
    });
    y = doc.lastAutoTable.finalY + 12;
    const eur = details.orders.filter((o) => o.Currency === "EUR").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
    const all = details.orders.filter((o) => o.Currency === "ALL").reduce((s, o) => s + (parseFloat(o.AmountPaid) || 0), 0);
    const svcEur = services.filter((s) => s.Currency === "EUR").reduce((s, o) => s + (parseFloat(o.Price) || 0), 0);
    const svcAll = services.filter((s) => s.Currency === "ALL").reduce((s, o) => s + (parseFloat(o.Price) || 0), 0);
    doc.setFont("helvetica", "bold"); doc.setFontSize(12);
    doc.text(`Total Shitje EUR: € ${eur.toFixed(2)}`, 14, y);
    doc.text(`Total Shitje ALL: ${all.toFixed(2)} L`, 14, y + 8);
    if (svcEur > 0 || svcAll > 0) {
      doc.text(`Total Shërbime EUR: € ${svcEur.toFixed(2)}`, 14, y + 18);
      doc.text(`Total Shërbime ALL: ${svcAll.toFixed(2)} L`, 14, y + 26);
    }
    doc.save(`raport_z_${storeName.replace(/\s/g, "_")}.pdf`);
  };

  return (
    <Card sx={{ mb: 1.5, overflow: "hidden" }}>
      <Box onClick={handleToggle} sx={{ display: "flex", alignItems: "center", gap: 2, px: 2.5, py: 2, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5, flexWrap: "wrap" }}>
            <Chip label={turn.ClosedAt ? "Closed" : "Open"} size="small" color={turn.ClosedAt ? "default" : "success"} variant="outlined" />
            {turn.stores?.StoreName && <Chip label={turn.stores.StoreName} size="small" variant="outlined" color="primary" />}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Hapur: {fmtDateTime(turn.OpenedAt)}
            {turn.ClosedAt && ` · Mbyllur: ${fmtDateTime(turn.ClosedAt)}`}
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
          <IconButton size="small" sx={{ color: "text.secondary" }}>{open ? <ExpandLess /> : <ExpandMore />}</IconButton>
        </Box>
      </Box>
      <Collapse in={open}>
        <Divider />
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}><CircularProgress size={24} /></Box>
        ) : details && (
          <Box>
            <Box sx={{ display: "flex", gap: 0, flexWrap: "wrap" }}>
              <Box sx={{ flex: "1 1 460px", borderRight: "1px solid", borderColor: "divider" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <ShoppingCart fontSize="small" color="success" />
                  <Typography fontWeight={600} fontSize={13}>Shitjet ({details.orders.length})</Typography>
                </Box>
                <OrderItemsTable orders={details.orders} rate={rate} isAdmin={isAdmin} />
              </Box>
              <Box sx={{ flex: "1 1 220px", borderRight: "1px solid", borderColor: "divider" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <LocalShipping fontSize="small" color="error" />
                  <Typography fontWeight={600} fontSize={13}>Blerjet ({details.supplies.length})</Typography>
                </Box>
                {details.supplies.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka blerje.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Furnitori</TableCell><TableCell align="right">Vlera</TableCell></TableRow></TableHead>
                    <TableBody>
                      {details.supplies.map((s, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ fontWeight: 500 }}>{s.SupplierName || "—"}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "error.main" }}>-{s.SupplyValue} {s.SupplyCurrency}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Box>
              <Box sx={{ flex: "1 1 220px" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <Build fontSize="small" color="warning" />
                  <Typography fontWeight={600} fontSize={13}>Shërbime ({(details.services ?? []).length})</Typography>
                </Box>
                {(details.services ?? []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka shërbime.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Klienti / Pajisja</TableCell><TableCell align="right">Çmimi</TableCell>{isAdmin && <TableCell align="right">Fitim</TableCell>}</TableRow></TableHead>
                    <TableBody>
                      {(details.services ?? []).map((svc, i) => {
                        const price = parseFloat(svc.Price) || 0;
                        const cost  = parseFloat(svc.Cost)  || 0;
                        const priceEur = svc.Currency     === "ALL" && rate ? price / rate : price;
                        const costEur  = svc.CostCurrency === "ALL" && rate ? cost  / rate : cost;
                        const margin   = rate ? priceEur - costEur : null;
                        return (
                          <TableRow key={i}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={500}>{svc.ClientName}</Typography>
                              <Typography variant="caption" color="text.secondary">{svc.DeviceName}</Typography>
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600, color: "success.main", whiteSpace: "nowrap" }}>
                              {price.toFixed(2)} {svc.Currency}
                            </TableCell>
                            {isAdmin && (
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 12, color: margin !== null && margin >= 0 ? "success.main" : "error.main" }}>
                                {margin !== null ? `${margin >= 0 ? "+" : ""}€${margin.toFixed(2)}` : "—"}
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Box>
            </Box>
            {(() => {
              const orderProfit   = rate ? calcProfit(details.orders, rate) : null;
              const serviceProfit = rate ? calcServiceProfit(details.services ?? [], rate) : null;
              const total = orderProfit !== null || serviceProfit !== null
                ? (orderProfit ?? 0) + (serviceProfit ?? 0)
                : null;
              return isAdmin && total !== null && (
                <Box sx={{ px: 2.5, py: 1.5, borderTop: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap", bgcolor: total >= 0 ? "rgba(22,163,74,0.09)" : "rgba(220,38,38,0.07)" }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase">Marzhi i Fitimit</Typography>
                  <Typography fontWeight={700} fontSize={15} color={total >= 0 ? "success.main" : "error.main"}>
                    {total >= 0 ? "+" : ""}€ {total.toFixed(2)}
                  </Typography>
                  {orderProfit !== null && serviceProfit !== null && (
                    <Typography variant="caption" color="text.secondary">
                      produkte €{orderProfit.toFixed(2)} · shërbime €{serviceProfit.toFixed(2)}
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary">
                    (kurs: {rate?.toFixed(0)} L/€)
                  </Typography>
                </Box>
              );
            })()}
            {turn.ClosedAt && (
              <Box sx={{ px: 2.5, py: 2, borderTop: "1px solid", borderColor: "divider", display: "flex", justifyContent: "flex-end" }}>
                <Button variant="outlined" color="error" size="small" startIcon={<PictureAsPdf />} onClick={handleZReport}>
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

// Admin card for one live open turn — auto-refreshes via parent polling
const AdminLiveTurnCard = ({ turn, users, onClose, rate }) => {
  const isAdmin = true;
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [closing, setClosing] = useState(false);

  const opener = users.find((u) => u.ID === turn.UserID);

  const loadDetails = async () => {
    setDetailLoading(true);
    try {
      const [o, s, svc] = await Promise.all([getTurnSales(turn.TurnID), getTurnSupplies(turn.TurnID), getTurnClientServices(turn.TurnID)]);
      setDetails({ orders: o, supplies: s, services: svc });
    } catch { setDetails({ orders: [], supplies: [], services: [] }); }
    finally { setDetailLoading(false); }
  };

  const handleToggle = () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (!details) loadDetails();
  };

  const handleClose = useSubmitLock(async () => {
    setClosing(true);
    try { await onClose(turn.StoreID); } finally { setClosing(false); }
  });

  return (
    <Card sx={{ mb: 2, border: "1px solid rgba(22,163,74,0.30)", overflow: "hidden" }}>
      <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 0.5, flexWrap: "wrap" }}>
            <LockOpen color="success" fontSize="small" />
            <Typography fontWeight={700} fontSize={15} color="success.dark">
              {turn.stores?.StoreName ?? `Dyqani #${turn.StoreID}`}
            </Typography>
            <Chip label="Aktiv" color="success" size="small" />
          </Box>
          <Typography variant="caption" color="text.secondary">
            Hapur: {fmtDateTime(turn.OpenedAt)}
            {opener && ` · nga ${opener.Name}`}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
          <Box sx={{ textAlign: "right" }}>
            <Typography variant="caption" color="text.secondary" display="block">Xhiro EUR</Typography>
            <Typography fontWeight={700} fontSize={18} color="primary.main">€ {turn.Balance}</Typography>
          </Box>
          <Box sx={{ textAlign: "right" }}>
            <Typography variant="caption" color="text.secondary" display="block">Xhiro ALL</Typography>
            <Typography fontWeight={700} fontSize={18} color="#7c3aed">{turn.ALL_Balance} L</Typography>
          </Box>
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="contained" color="error" size="small"
              startIcon={closing ? <CircularProgress size={14} color="inherit" /> : <Lock />}
              disabled={closing}
              onClick={handleClose}
            >
              Mbyll
            </Button>
            <IconButton size="small" onClick={handleToggle} sx={{ color: "text.secondary" }}>
              {open ? <ExpandLess /> : <ExpandMore />}
            </IconButton>
          </Box>
        </Box>
      </Box>

      <Collapse in={open}>
        <Divider />
        {detailLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}><CircularProgress size={22} /></Box>
        ) : details && (
          <>
            <Box sx={{ display: "flex", flexWrap: "wrap" }}>
              <Box sx={{ flex: "1 1 460px", borderRight: "1px solid", borderColor: "divider" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <ShoppingCart fontSize="small" color="success" />
                  <Typography fontWeight={600} fontSize={13}>Shitjet ({details.orders.length})</Typography>
                </Box>
                <OrderItemsTable orders={details.orders} rate={rate} isAdmin={isAdmin} />
              </Box>
              <Box sx={{ flex: "1 1 220px", borderRight: "1px solid", borderColor: "divider" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <LocalShipping fontSize="small" color="error" />
                  <Typography fontWeight={600} fontSize={13}>Blerjet ({details.supplies.length})</Typography>
                </Box>
                {details.supplies.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka blerje.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Furnitori</TableCell><TableCell align="right">Vlera</TableCell></TableRow></TableHead>
                    <TableBody>
                      {details.supplies.map((s, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ fontWeight: 500 }}>{s.SupplierName || "—"}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: "error.main" }}>-{s.SupplyValue} {s.SupplyCurrency}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Box>
              <Box sx={{ flex: "1 1 220px" }}>
                <Box sx={{ px: 2.5, py: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "action.hover" }}>
                  <Build fontSize="small" color="warning" />
                  <Typography fontWeight={600} fontSize={13}>Shërbime ({(details.services ?? []).length})</Typography>
                </Box>
                {(details.services ?? []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 2 }}>Nuk ka shërbime.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Klienti / Pajisja</TableCell><TableCell align="right">Çmimi</TableCell>{isAdmin && <TableCell align="right">Fitim</TableCell>}</TableRow></TableHead>
                    <TableBody>
                      {(details.services ?? []).map((svc, i) => {
                        const price = parseFloat(svc.Price) || 0;
                        const cost  = parseFloat(svc.Cost)  || 0;
                        const priceEur = svc.Currency     === "ALL" && rate ? price / rate : price;
                        const costEur  = svc.CostCurrency === "ALL" && rate ? cost  / rate : cost;
                        const margin   = rate ? priceEur - costEur : null;
                        return (
                          <TableRow key={i}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={500}>{svc.ClientName}</Typography>
                              <Typography variant="caption" color="text.secondary">{svc.DeviceName}</Typography>
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600, color: "success.main", whiteSpace: "nowrap" }}>
                              {price.toFixed(2)} {svc.Currency}
                            </TableCell>
                            {isAdmin && (
                              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 12, color: margin !== null && margin >= 0 ? "success.main" : "error.main" }}>
                                {margin !== null ? `${margin >= 0 ? "+" : ""}€${margin.toFixed(2)}` : "—"}
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Box>
            </Box>
            {(() => {
              const orderProfit   = rate ? calcProfit(details.orders, rate) : null;
              const serviceProfit = rate ? calcServiceProfit(details.services ?? [], rate) : null;
              const total = orderProfit !== null || serviceProfit !== null
                ? (orderProfit ?? 0) + (serviceProfit ?? 0)
                : null;
              return total !== null && (
                <Box sx={{ px: 2.5, py: 1.5, borderTop: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap", bgcolor: total >= 0 ? "rgba(22,163,74,0.09)" : "rgba(220,38,38,0.07)" }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase">Marzhi i Fitimit</Typography>
                  <Typography fontWeight={700} fontSize={15} color={total >= 0 ? "success.main" : "error.main"}>
                    {total >= 0 ? "+" : ""}€ {total.toFixed(2)}
                  </Typography>
                  {orderProfit !== null && serviceProfit !== null && (
                    <Typography variant="caption" color="text.secondary">
                      produkte €{orderProfit.toFixed(2)} · shërbime €{serviceProfit.toFixed(2)}
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary">
                    (kurs: {rate?.toFixed(0)} L/€)
                  </Typography>
                </Box>
              );
            })()}
          </>
        )}
      </Collapse>
    </Card>
  );
};

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

const TurnPage = () => {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const userId  = localStorage.getItem("ID");
  const storeId = localStorage.getItem("StoreID");
  const navigate = useNavigate();

  // Agent state
  const [turnData,   setTurnData]   = useState(null);
  const [allTurns,   setAllTurns]   = useState([]);
  const [orders,     setOrders]     = useState([]);
  const [supplies,   setSupplies]   = useState([]);
  const [services,   setServices]   = useState([]);
  const [opening,    setOpening]    = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closingTurn,  setClosingTurn]  = useState(false);

  // Admin state
  const [openTurns,    setOpenTurns]    = useState([]);
  const [adminHistory, setAdminHistory] = useState([]);
  const [users,        setUsers]        = useState([]);
  const [stores,       setStores]       = useState([]);
  const [lastRefresh,  setLastRefresh]  = useState(new Date());
  const [openTurnDialog,  setOpenTurnDialog]  = useState(false);
  const [selectedStore,   setSelectedStore]   = useState("");
  const [historyStoreFilter, setHistoryStoreFilter] = useState(""); // "" = all stores
  const [openingAdmin,    setOpeningAdmin]    = useState(false);

  const [loading,  setLoading]  = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [eurAllRate, setEurAllRate] = useState(null);

  const intervalRef = useRef(null);

  // ─── Data loading ────────────────────────────────────────────────────────────

  const loadAgentData = useCallback(async () => {
    const turn = await getOpenStoreTurn(storeId);
    setTurnData(turn);
    if (turn) {
      const [o, s, svc] = await Promise.all([getTurnSales(turn.TurnID), getTurnSupplies(turn.TurnID), getTurnClientServices(turn.TurnID)]);
      setOrders(o);
      setSupplies(s);
      setServices(svc);
    } else {
      setOrders([]);
      setSupplies([]);
      setServices([]);
    }
  }, [storeId]);

  const loadAdminLive = useCallback(async () => {
    const turns = await getAllOpenTurns();
    setOpenTurns(turns ?? []);
    setLastRefresh(new Date());
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const rate = await getEurToAllRate();
        setEurAllRate(rate);
        if (isAdmin) {
          const [turns, history, u, storeList] = await Promise.all([getAllOpenTurns(), getAllTurnsAdmin(), getUsers(), getStoresList()]);
          setOpenTurns(turns ?? []);
          setAdminHistory(history ?? []);
          setUsers(u ?? []);
          setStores(storeList ?? []);
        } else {
          const [history] = await Promise.all([
            getStoreTurns(storeId),
            loadAgentData(),
          ]);
          setAllTurns(history ?? []);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // 30-second polling for admin live turns
  useEffect(() => {
    if (!isAdmin) return;
    intervalRef.current = setInterval(loadAdminLive, 30000);
    return () => clearInterval(intervalRef.current);
  }, [loadAdminLive]);

  // ─── Agent actions ────────────────────────────────────────────────────────────

  const handleOpenTurn = useSubmitLock(async () => {
    setOpening(true);
    try {
      const turn = await getOrOpenStoreTurn(storeId, userId);
      if (turn?.TurnID) {
        localStorage.setItem("Turn", turn.TurnID);
        await loadAgentData();
        const history = await getStoreTurns(storeId);
        setAllTurns(history ?? []);
        setSnackbar({ open: true, message: "Turni u hap me sukses!", severity: "success" });
      }
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setOpening(false);
    }
  });

  const handleCloseTurnAgent = useSubmitLock(async () => {
    setClosingTurn(true);
    try {
      await closeStoreTurn(storeId);
      localStorage.removeItem("Turn");
      setTurnData(null);
      setOrders([]);
      setSupplies([]);
      const history = await getStoreTurns(storeId);
      setAllTurns(history ?? []);
      setConfirmClose(false);
      setSnackbar({ open: true, message: "Turni u mbyll.", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setClosingTurn(false);
    }
  });

  // ─── Admin actions ────────────────────────────────────────────────────────────

  const handleCloseStoreTurn = useSubmitLock(async (sid) => {
    try {
      await closeStoreTurn(sid);
      await loadAdminLive();
      const history = await getAllTurnsAdmin();
      setAdminHistory(history ?? []);
      setSnackbar({ open: true, message: "Turni u mbyll.", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    }
  });

  const handleOpenTurnAdmin = useSubmitLock(async () => {
    if (!selectedStore) return;
    setOpeningAdmin(true);
    try {
      await getOrOpenStoreTurn(selectedStore, userId);
      await loadAdminLive();
      const history = await getAllTurnsAdmin();
      setAdminHistory(history ?? []);
      setOpenTurnDialog(false);
      setSelectedStore("");
      setSnackbar({ open: true, message: "Turni u hap me sukses!", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setOpeningAdmin(false);
    }
  });

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  // ─── ADMIN VIEW ───────────────────────────────────────────────────────────────

  if (isAdmin) {
    return (
      <Box>
        <PageHeader title="Turnet" subtitle="Pamje live e të gjitha turneve aktive">
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Përditësuar: {fmtTime(lastRefresh.toISOString())}
            </Typography>
            <IconButton size="small" onClick={loadAdminLive} title="Rifresko tani">
              <Refresh fontSize="small" />
            </IconButton>
            <Button variant="contained" color="success" size="small" startIcon={<Add />} onClick={() => setOpenTurnDialog(true)}>
              Hap Turn
            </Button>
          </Box>
        </PageHeader>

        {/* Live open turns */}
        {openTurns.length === 0 ? (
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Lock color="text.secondary" fontSize="small" />
              <Typography color="text.secondary">Nuk ka asnjë turn aktiv në asnjë dyqan.</Typography>
            </CardContent>
          </Card>
        ) : (
          openTurns.map((turn) => (
            <AdminLiveTurnCard
              key={turn.TurnID}
              turn={turn}
              users={users}
              onClose={handleCloseStoreTurn}
              rate={eurAllRate}
            />
          ))
        )}

        <Divider sx={{ my: 3 }} />

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1.5, mb: 2 }}>
          <Typography fontWeight={700} fontSize={18} color="text.primary">
            Historiku i Turneve — {historyStoreFilter ? (stores.find((s) => s.StoreID === historyStoreFilter)?.StoreName ?? "Dyqani") : "Të gjitha dyqanet"}
          </Typography>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel>Filtro sipas dyqanit</InputLabel>
            <Select
              label="Filtro sipas dyqanit"
              value={historyStoreFilter}
              onChange={(e) => setHistoryStoreFilter(e.target.value)}
            >
              <MenuItem value="">Të gjitha dyqanet</MenuItem>
              {stores.map((s) => (
                <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
        {adminHistory
          .filter((t) => t.ClosedAt && (!historyStoreFilter || t.StoreID === historyStoreFilter))
          .map((turn, i) => (
            <TurnHistoryRow key={turn.TurnID ?? i} turn={turn} index={i} rate={eurAllRate} />
          ))}

        {/* Open turn dialog */}
        <Dialog open={openTurnDialog} onClose={() => { setOpenTurnDialog(false); setSelectedStore(""); }} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>Hap Turn për Dyqan</DialogTitle>
          <DialogContent>
            <FormControl fullWidth sx={{ mt: 1 }}>
              <InputLabel>Dyqani</InputLabel>
              <Select value={selectedStore} label="Dyqani" onChange={(e) => setSelectedStore(e.target.value)}>
                {stores.map((s) => (
                  <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => { setOpenTurnDialog(false); setSelectedStore(""); }} color="inherit">Anulo</Button>
            <Button
              variant="contained" color="success"
              disabled={!selectedStore || openingAdmin}
              startIcon={openingAdmin ? <CircularProgress size={14} color="inherit" /> : <LockOpen />}
              onClick={handleOpenTurnAdmin}
            >
              Hap
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
          <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>{snackbar.message}</Alert>
        </Snackbar>
      </Box>
    );
  }

  // ─── AGENT VIEW ───────────────────────────────────────────────────────────────

  return (
    <Box>
      <PageHeader title="Turni" subtitle="Turni i dyqanit tuaj" />

      {turnData ? (
        <Card sx={{ mb: 3, border: "1px solid rgba(22,163,74,0.30)", bgcolor: "rgba(22,163,74,0.09)" }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LockOpen color="success" />
                <Typography fontWeight={700} color="success.dark">Turni Aktiv</Typography>
                <Chip label="Open" color="success" size="small" />
              </Box>
              <Button variant="contained" color="error" startIcon={<Lock />} onClick={() => setConfirmClose(true)}>
                Mbyll Turnin
              </Button>
            </Box>
            <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
              <StatBox label="Xhiro EUR" value={`€ ${turnData.Balance}`} />
              <StatBox label="Xhiro ALL" value={`${turnData.ALL_Balance} L`} />
              <StatBox label="Hapur Nga" value={fmtDateTime(turnData.OpenedAt)} />
              <StatBox label="Dyqani" value={turnData.stores?.StoreName ?? `#${turnData.StoreID}`} />
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Card sx={{ mb: 3, border: "1px solid rgba(220,38,38,0.14)", bgcolor: "rgba(220,38,38,0.07)" }}>
          <CardContent sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, p: 2.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Lock color="error" fontSize="small" />
              <Typography color="error.main" fontWeight={600}>Nuk ka turn aktiv për dyqanin tuaj.</Typography>
            </Box>
            <Button
              variant="contained" color="success"
              startIcon={opening ? <CircularProgress size={16} color="inherit" /> : <LockOpen />}
              disabled={opening}
              onClick={handleOpenTurn}
            >
              Hap Turnin
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Current turn orders & supplies */}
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
                  <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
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
                  <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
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
          <Card sx={{ flex: "1 1 300px" }}>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ px: 3, py: 2, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                <Build fontSize="small" color="warning" />
                <Typography fontWeight={600}>Shërbime ({services.length})</Typography>
              </Box>
              <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                {services.length === 0 ? (
                  <Typography color="text.secondary" sx={{ p: 3 }}>Nuk ka shërbime.</Typography>
                ) : services.map((svc, i) => (
                  <Box key={i} sx={{ px: 3, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                      <Typography fontWeight={600}>{svc.ClientName}</Typography>
                      <Typography fontWeight={600} color="success.main">{parseFloat(svc.Price || 0).toFixed(2)} {svc.Currency}</Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary">{svc.DeviceName}</Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Box>
      )}

      <Divider sx={{ my: 3 }} />
      <Typography fontWeight={700} fontSize={18} mb={2} color="text.primary">Historiku i Turneve</Typography>
      {allTurns.length === 0 ? (
        <Typography color="text.secondary">Nuk ka historik turnesh.</Typography>
      ) : (
        allTurns.map((turn, i) => <TurnHistoryRow key={turn.TurnID ?? i} turn={turn} index={i} rate={eurAllRate} />)
      )}

      {/* Close confirmation dialog */}
      <Dialog open={confirmClose} onClose={() => setConfirmClose(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Mbyll turnin e dyqanit?</DialogTitle>
        <Box sx={{ px: 3, pb: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Kjo do të mbyllë turnin për të gjithë punonjësit e dyqanit. Të gjithë porositë e ardhshme do të kërkojnë hapjen e një turni të ri.
          </Typography>
        </Box>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmClose(false)} color="inherit">Anulo</Button>
          <Button
            variant="contained" color="error"
            disabled={closingTurn}
            startIcon={closingTurn ? <CircularProgress size={14} color="inherit" /> : null}
            onClick={handleCloseTurnAgent}
          >
            Po, Mbyll
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};

export default TurnPage;
