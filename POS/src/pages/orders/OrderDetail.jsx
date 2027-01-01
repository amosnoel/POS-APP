import { useEffect, useState } from "react";
import useSubmitLock from "../../hooks/useSubmitLock";
import { useParams, useNavigate } from "react-router-dom";
import { fmtDateTime } from "../../lib/date";
import {
  Box, Card, CardContent, Chip, CircularProgress, Divider,
  Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Typography, Button, Snackbar, Alert,
} from "@mui/material";
import { ArrowBack, Edit, Print, Undo } from "@mui/icons-material";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getOrder, getOrderItems, getExchangedProducts, getUsers, getStores, processReturn, updateOrder, updateOrderItem, getEurToAllRate, FALLBACK_EUR_ALL_RATE } from "../../services/api";
import { itemCostProfit, fmtProfit } from "../../lib/profit";
import PageHeader from "../../components/PageHeader";

const STATUS_COLOR = { Paid: "success", Unpaid: "warning", Partial: "info" };

export default function OrderDetail() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const [order, setOrder] = useState(null);
  const [eurAllRate, setEurAllRate] = useState(FALLBACK_EUR_ALL_RATE);
  useEffect(() => { if (isAdmin) getEurToAllRate().then(setEurAllRate).catch(() => {}); }, [isAdmin]);
  const [items, setItems] = useState([]);
  const [exchanged, setExchanged] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [returning, setReturning] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [editOrderOpen, setEditOrderOpen] = useState(false);
  const [editOrderForm, setEditOrderForm] = useState({ ClientName: "", Notes: "", Currency: "EUR" });
  const [savingOrder, setSavingOrder] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [editItemForm, setEditItemForm] = useState({ ProductName: "", IMEI: "", Color: "", ProductSpec: "", Price: "" });
  const [savingItem, setSavingItem] = useState(false);

  const reload = () =>
    Promise.all([getOrder(orderId), getOrderItems(orderId)]).then(([o, i]) => { setOrder(o); setItems(i); });

  useEffect(() => {
    Promise.all([getOrder(orderId), getOrderItems(orderId), getUsers(), getStores()])
      .then(([o, i, u, s]) => { setOrder(o); setItems(i); setUsers(u); setStores(s); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    setExchanged([]);
    getExchangedProducts(order).then(setExchanged).catch(console.error);
  }, [order?.ID]);

  const handleOpenEditOrder = () => {
    setEditOrderForm({ ClientName: order.ClientName || "", Notes: order.Notes || "", Currency: order.Currency || "EUR" });
    setEditOrderOpen(true);
  };

  const handleSaveOrder = useSubmitLock(async () => {
    setSavingOrder(true);
    try {
      await updateOrder(order.ID, { ClientName: editOrderForm.ClientName.trim(), Notes: editOrderForm.Notes.trim() || null, Currency: editOrderForm.Currency });
      await reload();
      setEditOrderOpen(false);
      setSnackbar({ open: true, message: "Porosia u përditësua.", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setSavingOrder(false);
    }
  });

  const handleOpenEditItem = (item) => {
    setEditItem(item);
    setEditItemForm({
      ProductName: item.ProductName || "",
      IMEI:        item.IMEI || "",
      Color:       item.Color || "",
      ProductSpec: item.ProductSpec || "",
      Price:       item.Price ?? item.SalePrice ?? "",
    });
  };

  const handleSaveItem = useSubmitLock(async () => {
    setSavingItem(true);
    try {
      await updateOrderItem(editItem.ID, {
        ProductName: editItemForm.ProductName.trim(),
        IMEI:        editItemForm.IMEI.trim() || null,
        Color:       editItemForm.Color.trim() || null,
        ProductSpec: editItemForm.ProductSpec.trim() || null,
        Price:       parseFloat(editItemForm.Price) || 0,
      });
      await reload();
      setEditItem(null);
      setSnackbar({ open: true, message: "Artikulli u përditësua.", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setSavingItem(false);
    }
  });

  const agentName = users.find((u) => u.ID === order?.AgentID)?.Name ?? "—";
  const storeName = stores.find((s) => s.StoreID === order?.StoreID)?.StoreName ?? "—";
  const remaining = order ? parseFloat(order.TotalValue) - parseFloat(order.AmountPaid || 0) : 0;

  const handlePrint = () => {
    const doc = new jsPDF();

    doc.addImage("/logo.png", "PNG", 10, 10, 25, 25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(order.ClientName || "-", 10, 45);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text("Data e faturës: ", 10, 52);
    doc.setFont("helvetica", "bold");
    doc.text(fmtDateTime(order.OrderDate), 45, 52);
    doc.setFont("helvetica", "normal");
    doc.text("Numri i faturës: ", 10, 59);
    doc.setFont("helvetica", "bold");
    doc.text(`#${order.ID}`, 45, 59);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("3V Fejzo Muhamet Gjollesha", 150, 50);
    doc.text("Muhamet Gjollesha", 150, 56);
    doc.text("Tirane, Tirane", 150, 62);

    autoTable(doc, {
      startY: 110,
      margin: { left: 10, right: 10 },
      head: [["ARTIKULLI", "IMEI", "GJENDJA", "GARANCIA", "SASIA", "ÇMIMI", "NËNTOTALI"]],
      body: items.map((item) => {
        const price = parseFloat(item.Price ?? item.SalePrice ?? 0);
        return [
          item.ProductName || "-",
          item.IMEI || "-",
          item.Condition || "I ri",
          item.IMEI && item.WarrantyMonths ? `${item.WarrantyMonths} muaj` : "-",
          "1",
          `${price.toFixed(2)} ${order.Currency}`,
          `${price.toFixed(2)} ${order.Currency}`,
        ];
      }),
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 10,
        cellPadding: { top: 2, right: 1, bottom: 2, left: 1 },
        lineWidth: { bottom: 0.2 },
        lineColor: [0, 0, 0],
        overflow: "linebreak",
      },
      headStyles: { fontStyle: "bold", lineWidth: { bottom: 0.2 } },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 35 },
        2: { cellWidth: 25 },
        3: { cellWidth: 25 },
        4: { cellWidth: 15 },
        5: { cellWidth: 25 },
        6: { cellWidth: 25 },
      },
    });

    let startY = doc.lastAutoTable.finalY + 6;
    startY += 5;
    doc.setFont("helvetica", "bold");
    doc.text("DATA E PAGESËS", 10, startY);
    startY += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.text(fmtDateTime(order.OrderDate), 10, startY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(200, 0, 0);
    doc.setFontSize(16);
    doc.text(`${parseFloat(order.TotalValue).toFixed(2)} ${order.Currency}`, 200 - 10, startY, { align: "right" });
    doc.setTextColor(0, 0, 0);

    startY += 50;
    doc.setFontSize(11);
    doc.text("Zotërues", 10, startY);
    doc.text("Klient", 200 - 10, startY, { align: "right" });
    startY += 6;
    doc.setFont("helvetica", "bold");
    doc.text("3V Fejzo Muhamet Gjollesha", 10, startY);
    doc.text(order.ClientName || "-", 200 - 10, startY, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Faleminderit!", 10, 280);
    doc.setFontSize(9);
    doc.text("info@3vfejzo.al   |   +355696644433   |   https://3vfejzoshop.com/", 105, 280, { align: "center" });

    // Warranty terms page only when the order has a phone (accessories have no warranty)
    if (items.some((item) => item.IMEI)) {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Kushtet e Garancise", 105, 15, { align: "center" });
    doc.setLineWidth(0.3);
    doc.line(10, 19, 200, 19);

    const wLineH = 4.5;
    const wGap = 2.5;
    let yPos = 26;

    const wPrint = (text, bold = false, size = 8.5) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, 190);
      doc.text(lines, 10, yPos);
      yPos += lines.length * wLineH + wGap;
    };

    wPrint("Perpara perdorimit te produktit qe keni blere, lexoni me kujdes manualin/udhëzimet e prodhuesit dhe me pas veproni ne perputhje me rregullat e percaktuara per te perfituar rezultate maksimale te pajisjes tuaj si dhe perdorim te sigurt.");
    wPrint("Periudha e Garancise fillon nga data e blerjes dhe perfundon ne afatin e shprehur ne Fleten e Garancise.");
    wPrint("Garancia hyn ne fuqi vetem per produktet qe shiten nga dyqani, duke paraqitur fleten e garancise. Ruani paketimin origjinal derisa te siguroheni qe pajisja qe keni blere funksionon ne rregull.");
    wPrint("Garancia mbulohet sipas kushteve me poshte:", true);
    wPrint("• Garancia mbulon riparimin (kthimin ne gjendje pune) falas te produkteve te shitura nga 3V Fejzo Mobile Shop (brenda 1-7 dite pune nga momenti i blerjes, ne rast se konstatohen probleme me origjine fabrike/prodhimi).");
    wPrint("• Produkti dorezohet prane dyqanit brenda periudhes se Garancise. Sherbimi i garancise kryhet vetem kur klienti paraqet fleten e garancise dhe produktin.");
    wPrint("• Klienti njoftohet per problemin pasi diagnostifikohet nga servisi per 1 deri ne 2 dite pune (sherbimi kryhet brenda afatit kohor 1 deri ne 21 dite pune).");
    wPrint("• Per cdo produkt telefon apo pajisje elektronike, malli nuk kthehet mbrapsht (ne rast defekti me origjine fabrike/prodhimi vetem nderrohet brenda 7 diteve).");
    wPrint("• Sigurohuni qe te keni bere backup te te dhenave ne kompjuterin tuaj. 3V Fejzo Mobile Shop nuk mban pergjegjesi per humbjen e te dhenave tuaja. Hiqni fjalekalimin ose pajisni punonjesin e qendres se servisit me fjalekalimin perkates.");

    yPos += 1;
    wPrint("CFFARE NUK MBULON KJO GARANCI?", true, 9);

    wPrint("• Pajisjet/produktet te cilave u eshte demtuar/hequr/fshire Numri Serial. Nderhyrje ne sistem (IOS, Android).");
    wPrint("• Pjeset e konsumueshme te produkteve: Bateri, Karikues, Baze Karikimi, etj. 3V Fejzo Mobile Shop nuk mban pergjegjesi per baterine e telefonit pas 30 diteve perdorimi.");
    wPrint("• Demtime fizike (te jashtme dhe te brendshme) nga keqeperdorimi, perplasjet, goditjet, shtypjet, tronditjet e forta ose transporti i papershtatshem.");
    wPrint("• 3V Fejzo Mobile Shop nuk mban pergjegjesi per Ekranin ne rast se shfaq probleme si pasoje e demtimeve fizike, te brendshme dhe te jashtme.");
    wPrint("• Demet nga viruset. Tjetersimi i funksionalitetit apo keqperdorimi i kapaciteteve te produktit. Demtimet e shkaktuara ne sistemin software nga keqeperdorimi.");
    wPrint("• Perdorimi i produktit ne ambiente te papershtatshme (pluhur, lageshtire, dridhje, nxehtesi, fusha magnetike, etj). Materiale te lengshme (uje, etj), zjarri, shkaqe natyrore apo vjedhje.");
    wPrint("• 3V Fejzo Mobile Shop nuk mund te mbaje garanci nese telefoni demtohet nga kontakti me ujin.");
    wPrint("• Ne rast se telefoni eshte hapur ne servis tjeter garancia bie automatikisht. Nese produktit i jane kryer sherbime nga persona te pa autorizuar me shkrim nga 3V Fejzo Mobile Shop.");
    wPrint("• Defektet e shkaktuara per shkak te lidhjes se tij me produkte te tjera jo te blera ose jo kompatibel me produktin.");
    wPrint("• Demtimet per shkak te mbitensionit elektrik. Instalimi ne nje rrjet elektrik jo te tokezuar, perdorimi ne ambjente te papershtatshme. Fusha te fuqishme Magnetike, Viruse apo Malware.");
    wPrint("• 3V Fejzo Mobile Shop nuk mban asnje pergjegjesi per demtimet eventuale te softeve aplikative dhe te informacioneve qe klienti ka te rezervuara ne paisje.");

    yPos = Math.max(yPos + 4, 248);
    doc.setLineWidth(0.2);
    doc.line(10, yPos, 85, yPos);
    doc.line(125, yPos, 200, yPos);
    yPos += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("3V Fejzo Mobile Shop", 10, yPos);
    doc.text("3vfejzo_muhametgjollesha  |  069 66 444 33", 47, yPos);
    doc.text("Klienti", 200, yPos, { align: "right" });

    }

    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

  const handleReturn = useSubmitLock(async () => {
    setReturning(true);
    try {
      await processReturn({
        OrderID:      order.ID,
        ClientName:   order.ClientName,
        RefundAmount: parseFloat(order.AmountPaid || 0),
        Currency:     order.Currency,
        Reason:       returnReason,
        StoreID:      order.StoreID,
        AgentID:      parseInt(localStorage.getItem("ID")),
        TurnID:       order.TurnID,
        items,
      });
      setReturnOpen(false);
      setReturnReason("");
      // Re-fetch order to reflect Returned status
      const updated = await getOrder(orderId);
      setOrder(updated);
      setSnackbar({ open: true, message: "Kthimi u krye me sukses.", severity: "success" });
    } catch (e) {
      setSnackbar({ open: true, message: "Gabim: " + e.message, severity: "error" });
    } finally {
      setReturning(false);
    }
  });

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!order) {
    return (
      <Box>
        <Typography color="error">Porosia nuk u gjet.</Typography>
        <Button onClick={() => navigate("/orders")} sx={{ mt: 2 }}>Kthehu</Button>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader title={`Porosi #${order.ID}`} subtitle={order.ClientName}>
        <Button startIcon={<ArrowBack />} variant="outlined" onClick={() => navigate("/orders")}>
          Kthehu
        </Button>
        {isAdmin && (
          <Button startIcon={<Edit />} variant="outlined" onClick={handleOpenEditOrder}>
            Ndrysho
          </Button>
        )}
        {isAdmin && order.Status !== "Returned" && (
          <Button startIcon={<Undo />} variant="outlined" color="error" onClick={() => setReturnOpen(true)}>
            Kthe Porosinë
          </Button>
        )}
        <Button startIcon={<Print />} variant="contained" onClick={handlePrint}>
          Printo faturën
        </Button>
      </PageHeader>

      {/* Order summary cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} sm={3}>
          <Card>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="caption" color="text.secondary" display="block">Klienti</Typography>
              <Typography fontWeight={700}>{order.ClientName}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Card>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
              <Typography fontWeight={700}>{fmtDateTime(order.OrderDate)}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Card>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="caption" color="text.secondary" display="block">Shitësi</Typography>
              <Typography fontWeight={700}>{agentName}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Card>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="caption" color="text.secondary" display="block">Dyqani</Typography>
              <Typography fontWeight={700}>{storeName}</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Payment summary */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">Statusi</Typography>
              <Chip label={order.Status} size="small" color={STATUS_COLOR[order.Status] ?? "default"} variant="outlined" />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">Totali</Typography>
              <Typography fontWeight={700} fontSize={18}>{parseFloat(order.TotalValue).toFixed(2)} {order.Currency}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">Paguar</Typography>
              <Typography fontWeight={700} fontSize={18} color="success.main">{parseFloat(order.AmountPaid || 0).toFixed(2)} {order.Currency}</Typography>
            </Box>
            {remaining > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary" display="block">Mbetur</Typography>
                <Typography fontWeight={700} fontSize={18} color="warning.main">{remaining.toFixed(2)} {order.Currency}</Typography>
              </Box>
            )}
          </Box>
        </CardContent>
      </Card>

      {/* Note */}
      {order.Notes && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="caption" color="text.secondary" display="block" fontWeight={600} textTransform="uppercase" letterSpacing={0.5} mb={0.5}>
              Shënim
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{order.Notes}</Typography>
          </CardContent>
        </Card>
      )}

      {/* Order items */}
      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={600} color="text.primary">
              Produktet ({items.length})
            </Typography>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Emri</TableCell>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Ngjyra</TableCell>
                  <TableCell>Memoria</TableCell>
                  {isAdmin && <TableCell align="right">Blerë</TableCell>}
                  <TableCell align="right">Çmimi</TableCell>
                  {isAdmin && <TableCell align="right">Fitimi</TableCell>}
                  {isAdmin && <TableCell />}
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const cp = isAdmin ? itemCostProfit(item, order.Currency, eurAllRate) : null;
                  return (
                  <TableRow key={item.ID}>
                    <TableCell sx={{ fontWeight: 500 }}>{item.ProductName || "—"}</TableCell>
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13, color: "text.secondary" }}>
                      {item.IMEI || "—"}
                    </TableCell>
                    <TableCell>{item.Color || "—"}</TableCell>
                    <TableCell>{item.ProductSpec || "—"}</TableCell>
                    {isAdmin && (
                      <TableCell align="right">
                        {cp ? `${cp.costRaw.toFixed(2)} ${cp.costCurrency}` : "—"}
                      </TableCell>
                    )}
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {parseFloat(item.Price ?? item.SalePrice ?? 0).toFixed(2)} {order.Currency}
                    </TableCell>
                    {isAdmin && (
                      <TableCell align="right" sx={{ fontWeight: 600, color: cp ? (cp.profit >= 0 ? "success.main" : "error.main") : "text.secondary" }}>
                        {cp ? `${fmtProfit(cp.profit)} ${order.Currency}` : "—"}
                      </TableCell>
                    )}
                    {isAdmin && (
                      <TableCell align="right">
                        <IconButton size="small" onClick={() => handleOpenEditItem(item)}>
                          <Edit fontSize="small" />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                  );
                })}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={isAdmin ? 8 : 5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka produkte.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Products received from the client (exchange orders) */}
      {exchanged.length > 0 && (
        <Card sx={{ mt: 3 }}>
          <CardContent sx={{ p: 0 }}>
            <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
              <Typography fontWeight={600} color="text.primary">
                Marrë nga klienti ({exchanged.length})
              </Typography>
            </Box>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Emri</TableCell>
                    <TableCell>IMEI</TableCell>
                    <TableCell>Ngjyra</TableCell>
                    <TableCell>Memoria</TableCell>
                    <TableCell align="right">Vlera</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {exchanged.map((p) => (
                    <TableRow key={p.ID}>
                      <TableCell sx={{ fontWeight: 500 }}>{p.Name || "—"}</TableCell>
                      <TableCell sx={{ fontFamily: "monospace", fontSize: 13, color: "text.secondary" }}>{p.IMEI || "—"}</TableCell>
                      <TableCell>{p.Color || "—"}</TableCell>
                      <TableCell>{p.Storage || "—"}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>{parseFloat(p.Price || 0).toFixed(2)} {p.Currency}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Return dialog */}
      <Dialog open={returnOpen} onClose={() => setReturnOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Kthe Porosinë #{order.ID}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Kjo do të shënojë porosinë si të kthyer, do të heqë {parseFloat(order.AmountPaid || 0).toFixed(2)} {order.Currency} nga turni dhe do të kthejë {items.length} produkt(e) në stok.
          </Typography>
          <TextField
            label="Arsyeja e kthimit"
            fullWidth
            multiline
            rows={2}
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            placeholder="p.sh. produkt i dëmtuar, klient i pakënaqur..."
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReturnOpen(false)} color="inherit" disabled={returning}>Anulo</Button>
          <Button
            variant="contained" color="error"
            disabled={returning || !returnReason.trim()}
            startIcon={returning ? <CircularProgress size={14} color="inherit" /> : <Undo />}
            onClick={handleReturn}
          >
            Konfirmo Kthimin
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit order dialog — admin only */}
      <Dialog open={editOrderOpen} onClose={() => setEditOrderOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Ndrysho Porosinë #{order.ID}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField
            label="Klienti"
            fullWidth
            value={editOrderForm.ClientName}
            onChange={(e) => setEditOrderForm({ ...editOrderForm, ClientName: e.target.value })}
          />
          <TextField
            label="Shënim"
            fullWidth
            multiline
            rows={2}
            value={editOrderForm.Notes}
            onChange={(e) => setEditOrderForm({ ...editOrderForm, Notes: e.target.value })}
          />
          <TextField
            select
            label="Monedha"
            fullWidth
            value={editOrderForm.Currency}
            onChange={(e) => setEditOrderForm({ ...editOrderForm, Currency: e.target.value })}
            helperText="Ndryshon monedhën e porosisë dhe të gjithë artikujve — shumat mbeten të njëjta, nuk konvertohen."
          >
            {["ALL", "EUR"].map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEditOrderOpen(false)} color="inherit" disabled={savingOrder}>Anulo</Button>
          <Button
            variant="contained"
            disabled={savingOrder || !editOrderForm.ClientName.trim()}
            startIcon={savingOrder ? <CircularProgress size={14} color="inherit" /> : null}
            onClick={handleSaveOrder}
          >
            Ruaj
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit order item dialog — admin only */}
      <Dialog open={!!editItem} onClose={() => setEditItem(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Ndrysho Artikullin</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField
            label="Emri"
            fullWidth
            value={editItemForm.ProductName}
            onChange={(e) => setEditItemForm({ ...editItemForm, ProductName: e.target.value })}
          />
          <TextField
            label="IMEI"
            fullWidth
            value={editItemForm.IMEI}
            onChange={(e) => setEditItemForm({ ...editItemForm, IMEI: e.target.value })}
          />
          <Box sx={{ display: "flex", gap: 2 }}>
            <TextField
              label="Ngjyra"
              fullWidth
              value={editItemForm.Color}
              onChange={(e) => setEditItemForm({ ...editItemForm, Color: e.target.value })}
            />
            <TextField
              label="Memoria"
              fullWidth
              value={editItemForm.ProductSpec}
              onChange={(e) => setEditItemForm({ ...editItemForm, ProductSpec: e.target.value })}
            />
          </Box>
          <TextField
            label={`Çmimi (${order.Currency})`}
            type="number"
            fullWidth
            value={editItemForm.Price}
            onChange={(e) => setEditItemForm({ ...editItemForm, Price: e.target.value })}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEditItem(null)} color="inherit" disabled={savingItem}>Anulo</Button>
          <Button
            variant="contained"
            disabled={savingItem || !editItemForm.ProductName.trim()}
            startIcon={savingItem ? <CircularProgress size={14} color="inherit" /> : null}
            onClick={handleSaveItem}
          >
            Ruaj
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
