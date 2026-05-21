import { useState, useEffect } from "react";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Typography, IconButton,
  Paper, TableContainer, CircularProgress, Button, Dialog, DialogTitle,
  DialogContent, FormControl, InputLabel, Select, MenuItem, DialogActions,
  Box, Card, CardContent, Chip, Snackbar, Alert,
} from "@mui/material";
import { ChangeCircle, Download } from "@mui/icons-material";
import { getProducts, getStores, getSupply, createRequest, downloadStockExcel } from "../services/api";
import PageHeader from "../components/PageHeader";

export default function ProductsPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = localStorage.getItem("StoreID");
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [targetProductId, setTargetProductId] = useState("");
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  useEffect(() => {
    Promise.all([getProducts(), getStores(), getSupply()])
      .then(([p, s, sup]) => { setProducts(p); setStores(s); setSupplies(sup); })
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

  return (
    <Box>
      <PageHeader title="Produktet" subtitle={`${isAdmin ? products.length : products.filter((p) => String(p.StoreID) === String(myStoreId)).length} produkte gjithsej`}>
        <Button variant="outlined" startIcon={<Download />} onClick={handleDownloadStock}>
          Shkarko Stokun
        </Button>
      </PageHeader>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        (isAdmin ? stores : stores.filter((s) => String(s.StoreID) === String(myStoreId))).map((store) => {
          const filtered = products.filter((p) => p.StoreID === store.StoreID);
          return (
            <Box key={store.StoreID} sx={{ mb: 3 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
                <Typography fontWeight={700} fontSize={16} color="#0f172a">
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
                          <TableCell>Çmimi</TableCell>
                          <TableCell>Ngjyra</TableCell>
                          <TableCell>Memoria</TableCell>
                          <TableCell>Furnitori</TableCell>
                          {isAdmin && <TableCell />}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filtered.map((product) => (
                          <TableRow key={product.ID}>
                            <TableCell sx={{ color: "text.secondary" }}>{product.ID}</TableCell>
                            <TableCell sx={{ fontWeight: 500 }}>{product.Name}</TableCell>
                            <TableCell>{product.Price} {product.Currency}</TableCell>
                            <TableCell>{product.Color || "—"}</TableCell>
                            <TableCell>{product.Storage || "—"}</TableCell>
                            <TableCell sx={{ color: "text.secondary" }}>
                              {supplies.find((s) => s.ID === product.SupplierID)?.SupplierName ?? "—"}
                            </TableCell>
                            {isAdmin && (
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
                            )}
                          </TableRow>
                        ))}
                        {filtered.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={isAdmin ? 7 : 6} align="center" sx={{ py: 3, color: "text.secondary" }}>
                              Nuk ka produkte në këtë dyqan.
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
                    {product.Name} — {product.Price} {product.Currency} ({stores.find((s) => s.StoreID === product.StoreID)?.StoreName})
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
