import { useState, useEffect } from "react";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Typography, IconButton,
  Paper, TableContainer, CircularProgress, Button, Dialog, DialogTitle,
  DialogContent, FormControl, InputLabel, Select, MenuItem, DialogActions,
  Box, Card, CardContent, Chip, Snackbar, Alert, TextField,
} from "@mui/material";
import { ChangeCircle, Download, PictureAsPdf } from "@mui/icons-material";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtDate } from "../lib/date";
import { getProducts, getChainProducts, getStores, getSupply, createRequest, downloadStockExcel, getPhoneModels } from "../services/api";
import PageHeader from "../components/PageHeader";

export default function ProductsPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = localStorage.getItem("StoreID");
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [phoneModels, setPhoneModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [targetProductId, setTargetProductId] = useState("");
  const [chainProducts, setChainProducts] = useState([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  // Filters
  const [brandFilter, setBrandFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [imeiFilter, setImeiFilter] = useState("");

  useEffect(() => {
    Promise.all([getProducts(), getStores(), getSupply(), getPhoneModels()])
      .then(([p, s, sup, models]) => {
        setProducts(p);
        setStores(s);
        setSupplies(sup);
        setPhoneModels(models);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleOpenDialog = async (product) => {
    setSelectedProduct(product);
    setTargetProductId("");
    setOpenDialog(true);
    // Load chain-wide products (includes sibling businesses in the same chain)
    try {
      const cp = await getChainProducts();
      setChainProducts(cp);
    } catch {
      setChainProducts(products); // fallback to own-business products
    }
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedProduct(null);
    setTargetProductId("");
  };

  const handleSubmitRequest = async () => {
    if (!targetProductId || !selectedProduct) return;
    const userId = parseInt(localStorage.getItem("ID"));
    const product2 = chainProducts.find((p) => p.ID === parseInt(targetProductId));
    try {
      await createRequest({
        admin_id: userId,
        user_id: userId,
        product1_id: selectedProduct.ID,
        product2_id: parseInt(targetProductId),
        product1_name: selectedProduct.Name,
        product1_imei: selectedProduct.IMEI ?? null,
        product2_name: product2?.Name ?? null,
        product2_imei: product2?.IMEI ?? null,
      });
      setSnackbar({ open: true, message: "Kërkesa u dërgua me sukses!", severity: "success" });
      handleCloseDialog();
    } catch (err) {
      setSnackbar({ open: true, message: "Dështoi kërkesa: " + err.message, severity: "error" });
    }
  };

  const handleDownloadStock = async () => {
    try {
      await downloadStockExcel();
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim gjatë shkarkimit.", severity: "error" });
    }
  };

  const buildStockGrouped = () => {
    const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
    const allProducts = isAdmin
      ? products
      : products.filter((p) => String(p.StoreID) === String(myStoreId));

    const groupBy = (list, keyFn, rowFn) => {
      const map = {};
      for (const p of list) {
        const k = keyFn(p);
        if (!map[k]) map[k] = { ...p, count: 0, colors: new Set(), stores: new Set() };
        map[k].count++;
        if (p.Color) map[k].colors.add(p.Color);
        if (p.stores?.StoreName) map[k].stores.add(p.stores.StoreName);
      }
      return Object.values(map).sort((a, b) => (a.Name || "").localeCompare(b.Name || "")).map(rowFn);
    };

    const phones = allProducts.filter(isPhone);
    const accs   = allProducts.filter((p) => !isPhone(p));

    const phoneRows = groupBy(
      phones,
      (p) => `${p.Name}||${p.Storage || ""}`,
      (g) => [g.Name || "—", g.Storage || "—", g.count, [...g.colors].join(", ") || "—", parseFloat(g.SalePrice || g.Price || 0).toFixed(2), g.Currency || "EUR", [...g.stores].join(", ") || "—"]
    );
    const accRows = groupBy(
      accs,
      (p) => `${p.Name}||${p.Color || ""}`,
      (g) => [g.Name || "—", g.Color || "—", g.count, parseFloat(g.SalePrice || g.Price || 0).toFixed(2), g.Currency || "EUR", [...g.stores].join(", ") || "—"]
    );

    return { phoneRows, accRows, phoneCount: phones.length, accCount: accs.length };
  };

  const dateStr = fmtDate(new Date().toISOString()).replace(/\//g, "-");

  const handleDownloadPhonesPdf = () => {
    const { phoneRows, phoneCount } = buildStockGrouped();
    const doc = new jsPDF();
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text("Stoku — Telefona", 14, 18);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Data: ${fmtDate(new Date().toISOString())}   Gjithsej: ${phoneCount} telefona`, 14, 26);
    autoTable(doc, {
      startY: 32,
      head: [["Modeli", "Kapaciteti", "Sasia", "Ngjyrat", "Çmimi Shitje", "Monedha", "Dyqani"]],
      body: phoneRows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
      margin: { left: 14, right: 14 },
    });
    doc.save(`stoku_telefona_${dateStr}.pdf`);
  };

  const handleDownloadAccPdf = () => {
    const { accRows, accCount } = buildStockGrouped();
    const doc = new jsPDF();
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text("Stoku — Aksesorë", 14, 18);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Data: ${fmtDate(new Date().toISOString())}   Gjithsej: ${accCount} aksesorë`, 14, 26);
    autoTable(doc, {
      startY: 32,
      head: [["Emri", "Ngjyra", "Sasia", "Çmimi Shitje", "Monedha", "Dyqani"]],
      body: accRows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [16, 150, 72] },
      margin: { left: 14, right: 14 },
    });
    doc.save(`stoku_aksesoret_${dateStr}.pdf`);
  };

  // Unique brands from phone_models
  const brands = [...new Set(phoneModels.map((m) => m.brand))].sort();

  // Model names for the selected brand (for matching)
  const brandModelNames = brandFilter
    ? new Set(phoneModels.filter((m) => m.brand === brandFilter).map((m) => m.model_name))
    : null;

  const applyFilters = (list) =>
    list.filter((p) => {
      const brandMatch = !brandFilter || brandModelNames.has(p.Name);
      const nameMatch = !nameFilter || p.Name?.toLowerCase().includes(nameFilter.toLowerCase());
      const imeiMatch = !imeiFilter || p.IMEI?.toLowerCase().includes(imeiFilter.toLowerCase());
      return brandMatch && nameMatch && imeiMatch;
    });

  const visibleStores = isAdmin ? stores : stores.filter((s) => String(s.StoreID) === String(myStoreId));
  const anyFilterActive = brandFilter || nameFilter || imeiFilter;

  const totalVisible = visibleStores.reduce(
    (sum, store) => sum + applyFilters(products.filter((p) => p.StoreID === store.StoreID)).length,
    0
  );

  return (
    <Box>
      <PageHeader
        title="Produktet"
        subtitle={`${totalVisible} produkte${anyFilterActive ? " (filtruara)" : " gjithsej"}`}
      >
        <Button variant="outlined" startIcon={<Download />} onClick={handleDownloadStock}>
          Excel
        </Button>
        <Button variant="outlined" color="primary" startIcon={<PictureAsPdf />} onClick={handleDownloadPhonesPdf}>
          PDF Telefona
        </Button>
        <Button variant="outlined" color="success" startIcon={<PictureAsPdf />} onClick={handleDownloadAccPdf}>
          PDF Aksesorë
        </Button>
      </PageHeader>

      {/* Filter bar */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              label="Marka" select value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              sx={{ flex: "1 1 140px" }}
            >
              <MenuItem value="">Të gjitha markat</MenuItem>
              {brands.map((b) => <MenuItem key={b} value={b}>{b}</MenuItem>)}
            </TextField>
            <TextField
              label="Kërko sipas modelit"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              sx={{ flex: "2 1 180px" }}
            />
            <TextField
              label="Kërko sipas IMEI"
              value={imeiFilter}
              onChange={(e) => setImeiFilter(e.target.value)}
              sx={{ flex: "2 1 180px", "& input": { fontFamily: "monospace" } }}
              inputProps={{ maxLength: 15 }}
            />
            {anyFilterActive && (
              <Button
                variant="outlined" color="inherit"
                onClick={() => { setBrandFilter(""); setNameFilter(""); setImeiFilter(""); }}
                sx={{ height: 40 }}
              >
                Pastro
              </Button>
            )}
          </Box>
        </CardContent>
      </Card>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        visibleStores.map((store) => {
          const filtered = applyFilters(products.filter((p) => p.StoreID === store.StoreID));
          return (
            <Box key={store.StoreID} sx={{ mb: 3 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
                <Typography fontWeight={700} fontSize={16} color="text.primary">
                  {store.StoreName}
                </Typography>
                <Chip label={`${filtered.length} produkte`} size="small" variant="outlined" />
              </Box>
              <Card>
                <CardContent sx={{ p: 0 }}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>NR</TableCell>
                          <TableCell>Emri</TableCell>
                          <TableCell sx={{ fontFamily: "monospace" }}>IMEI</TableCell>
                          <TableCell>Çmimi</TableCell>
                          <TableCell>Ngjyra</TableCell>
                          <TableCell>Memoria</TableCell>
                          <TableCell>Furnitori</TableCell>
                          <TableCell />
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filtered.map((product) => (
                          <TableRow key={product.ID}>
                            <TableCell sx={{ color: "text.secondary" }}>{product.ID}</TableCell>
                            <TableCell sx={{ fontWeight: 500 }}>{product.Name}</TableCell>
                            <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>
                              {product.IMEI || "—"}
                            </TableCell>
                            <TableCell>{product.Price} {product.Currency}</TableCell>
                            <TableCell>{product.Color || "—"}</TableCell>
                            <TableCell>{product.Storage || "—"}</TableCell>
                            <TableCell sx={{ color: "text.secondary" }}>
                              {supplies.find((s) => s.ID === product.SupplierID)?.SupplierName ?? "—"}
                            </TableCell>
                            <TableCell align="right">
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<ChangeCircle fontSize="small" />}
                                onClick={() => handleOpenDialog(product)}
                              >
                                Ndrysho
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {filtered.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={8} align="center" sx={{ py: 3, color: "text.secondary" }}>
                              {anyFilterActive ? "Nuk ka produkte që përputhen me filtrat." : "Nuk ka produkte në këtë dyqan."}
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
        })
      )}

      {/* Swap request dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Ndrysho Produkt</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Zgjidhni produktin me të cilin doni të ndërroni <strong>{selectedProduct?.Name}</strong>:
          </Typography>
          <FormControl fullWidth>
            <InputLabel>Zgjidh produktin</InputLabel>
            <Select
              value={targetProductId}
              label="Zgjidh produktin"
              onChange={(e) => setTargetProductId(e.target.value)}
            >
              <MenuItem value=""><em>— Zgjidh —</em></MenuItem>
              {chainProducts
                .filter((p) => p.StoreID !== selectedProduct?.StoreID && p.ID !== selectedProduct?.ID)
                .map((product) => (
                  <MenuItem key={product.ID} value={product.ID}>
                    {product.Name} — {product.Price} {product.Currency} ({stores.find((s) => s.StoreID === product.StoreID)?.StoreName ?? `Dyqan #${product.StoreID}`}){product.IMEI ? ` · …${product.IMEI.slice(-6)}` : ""}
                  </MenuItem>
                ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseDialog} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={handleSubmitRequest} disabled={!targetProductId}>
            Dërgo Kërkesën
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
