import { useState, useEffect } from "react";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Typography, IconButton,
  Paper, TableContainer, CircularProgress, Button, Dialog, DialogTitle,
  DialogContent, FormControl, InputLabel, Select, MenuItem, DialogActions,
  Box, Card, CardContent, Chip, Snackbar, Alert, TextField,
} from "@mui/material";
import { ChangeCircle, Download } from "@mui/icons-material";
import { getProducts, getStores, getSupply, createRequest, downloadStockExcel, getPhoneModels } from "../services/api";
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

  const handleOpenDialog = (product) => {
    setSelectedProduct(product);
    setTargetProductId("");
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedProduct(null);
    setTargetProductId("");
  };

  const handleSubmitRequest = async () => {
    if (!targetProductId || !selectedProduct) return;
    const userId = parseInt(localStorage.getItem("ID"));
    try {
      await createRequest({
        admin_id: userId,
        user_id: userId,
        product1_id: selectedProduct.ID,
        product2_id: parseInt(targetProductId),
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
          Shkarko Stokun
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
              {products
                .filter((p) => p.StoreID !== selectedProduct?.StoreID && p.ID !== selectedProduct?.ID)
                .map((product) => (
                  <MenuItem key={product.ID} value={product.ID}>
                    {product.Name} — {product.Price} {product.Currency} ({stores.find((s) => s.StoreID === product.StoreID)?.StoreName}){product.IMEI ? ` · …${product.IMEI.slice(-6)}` : ""}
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
