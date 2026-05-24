import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box, Card, CardContent, Chip, CircularProgress, Divider,
  Grid, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Typography, Button,
} from "@mui/material";
import { ArrowBack, Print } from "@mui/icons-material";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getOrder, getOrderItems, getUsers, getStores } from "../../services/api";
import PageHeader from "../../components/PageHeader";

const STATUS_COLOR = { Paid: "success", Unpaid: "warning", Partial: "info" };

export default function OrderDetail() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getOrder(orderId), getOrderItems(orderId), getUsers(), getStores()])
      .then(([o, i, u, s]) => { setOrder(o); setItems(i); setUsers(u); setStores(s); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [orderId]);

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
    doc.text(new Date(order.OrderDate).toLocaleDateString("en-GB", { month: "short", day: "2-digit", year: "numeric" }), 45, 52);
    doc.setFont("helvetica", "normal");
    doc.text("Numri i faturës: ", 10, 59);
    doc.setFont("helvetica", "bold");
    doc.text(`#${order.ID}`, 45, 59);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("3V Fejzo Muhamet Gjollesha", 150, 50);
    doc.text("Muhamet Gjollesha", 150, 56);
    doc.text("Tirane, Tirane", 150, 62);

    let startY = 110;
    const colWidths = [35, 35, 25, 25, 15, 25, 25];
    const headers = ["ARTIKULLI", "IMEI", "GJENDJA", "GARANCIA", "SASIA", "ÇMIMI", "NËNTOTALI"];
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    let x = 10;
    headers.forEach((h, i) => { doc.text(h, x + 1, startY); x += colWidths[i]; });
    doc.setLineWidth(0.2);
    doc.line(10, startY + 2, 200, startY + 2);
    doc.setFont("helvetica", "normal");
    startY += 8;

    items.forEach((item) => {
      let xPos = 10;
      const price = parseFloat(item.SalePrice ?? item.Price ?? 0);
      [
        item.ProductName || "-",
        item.IMEI || "-",
        item.Color || "-",
        "-",
        "1",
        `${price.toFixed(2)} ${order.Currency}`,
        `${price.toFixed(2)} ${order.Currency}`,
      ].forEach((text, i) => { doc.text(String(text), xPos + 1, startY); xPos += colWidths[i]; });
      doc.line(10, startY + 2, 200, startY + 2);
      startY += 8;
    });

    startY += 5;
    doc.setFont("helvetica", "bold");
    doc.text("DATA E PAGESËS", 10, startY);
    startY += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.text(new Date(order.OrderDate).toLocaleString("en-GB"), 10, startY);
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

    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Kushtet e Garancisë", 105, 20, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    const warrantyTexts = [
      "Përpara përdorimit të produktit që keni blerë, lexoni me kujdes manualin/udhëzimet e prodhuesit dhe më pas veproni në përputhje me rregullat e përcaktuara për të përfituar rezultatet maksimale te pajisjes tuaj si dhe përdorim te sigurt.",
      "Periudha e Garancisë fillon nga data e blerjes dhe përfundon në afatin e shprehur në Fletën e Garancisë.",
      "Garancia hyn ne fuqi vetëm per produktet qe shiten nga dyqani, duke paraqitur fletën e garancisë.",
      "Garancia mbulohet sipas kushteve me poshtë:",
      "Garancia mbulon riparimin ( kthimin në gjendje pune) falas të produkteve të shitura nga 3V Fejzo Mobile Shop.",
      "Produkti dorëzohet pranë dyqanit brenda periudhës së Garancisë. Sherbimi i garancise kryhet vetëm kur klienti paraqet fletën e garancise dhe produktin.",
      "Per cdo produkt telefon apo pajisje elektronike, malli nuk kthehet mbrapsht.",
      "Sigurohuni që të keni bërë backup të të dhënave. 3V Fejzo Mobile Shop nuk mban përgjegjësi për humbjen e të dhënave tuaja.",
    ];
    let yPos = 40;
    warrantyTexts.forEach((p) => { doc.text(p, 10, yPos, { maxWidth: 190 }); yPos += 10; });
    doc.setFont("helvetica", "bold");
    doc.text("3V Fejzo Mobile Shop", 10, 280);
    doc.text("Klienti", 190, 280, { align: "right" });

    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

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
              <Typography fontWeight={700}>{new Date(order.OrderDate).toLocaleDateString("en-GB")}</Typography>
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
                  <TableCell align="right">Çmimi</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.ID}>
                    <TableCell sx={{ fontWeight: 500 }}>{item.ProductName || "—"}</TableCell>
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13, color: "text.secondary" }}>
                      {item.IMEI || "—"}
                    </TableCell>
                    <TableCell>{item.Color || "—"}</TableCell>
                    <TableCell>{item.Storage || "—"}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {parseFloat(item.SalePrice ?? item.Price ?? 0).toFixed(2)} {order.Currency}
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka produkte.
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
