import {
  Add,
  ArrowBack,
  Delete,
  Inventory2,
  Payment,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Snackbar,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function SupplyPage() {
  const navigate = useNavigate();
  const [supply, setSupplies] = useState([]);
  const [paymentDue, setPaymentDue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState([]);
  const [exchangeRates, setExchangeRates] = useState({});
  const [addSupplyOpen, setAddSupplyOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [isPaySupplyOpen, setIsPaySupplyOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [supplierProducts, setSupplierProducts] = useState([]);
  const [balance, setBalance] = useState(null);
  const [supplierProductsModalOpen, setSupplierProductsModalOpen] =
    useState(false);

  const [newSupply, setNewSupply] = useState({
    supplierName: "",
    supplyCurrency: "EUR",
    storeSupplied: 0,
    date: "",
    products: [],
  });

  const [newProduct, setNewProduct] = useState({
    name: "",
    price: 0,
    currency: "EUR",
    color: "",
    storage: "",
  });

  const [formTabValue, setFormTabValue] = useState(0);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  const supportedCurrencies = ["EUR", "USD", "GBP", "CHF", "ALL"];

  const handleAddProduct = () => {
    setNewSupply((prev) => ({
      ...prev,
      products: [...prev.products, newProduct],
    }));
    setNewProduct({
      name: "",
      price: 0,
      currency: newSupply.supplyCurrency,
      color: "",
      storage: "",
    });
  };

  const handleRemoveProduct = (index) => {
    setNewSupply((prev) => ({
      ...prev,
      products: prev.products.filter((_, i) => i !== index),
    }));
  };

  const fetchExchangeRates = async () => {
    try {
      const response = await axios.get(
        "https://api.currencylayer.com/live",
        {
          params: {
            access_key: "a73d1dcacb4e245dfb03ed929fed53ff", // Replace this with your real key
          },
        }
      );

      if (response.data && response.data.success) {
        const usdRates = response.data.quotes;
        // Convert from USD to each currency
        const rates = {};
        Object.keys(usdRates).forEach((key) => {
          const currency = key.replace("USD", "");
          rates[currency] = usdRates[key];
        });
        // Now rates['EUR'], rates['ALL'], etc.
        setExchangeRates(rates);
        console.log("Converted Rates:", rates);
      } else {
        console.error("CurrencyLayer Error:", response.data.error);
      }
    } catch (err) {
      console.error("Failed to fetch exchange rates", err);
    }
  };


  useEffect(() => {
    fetchExchangeRates();
    axios.get("http://localhost:5000/stores")
      .then((res) => setStores(res.data))
      .catch((err) => console.error("Failed to fetch stores", err));
  }, []);

  useEffect(() => {
    axios.get("http://localhost:5000/supply")
      .then((response) => {
        setSupplies(response.data);
        const dueAmounts = {};
        response.data.forEach((supply) => {
          dueAmounts[supply.ID] = supply.AmountDue;
        });
        setPaymentDue(dueAmounts);
      })
      .catch((error) => console.error("Error fetching supplies:", error))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    axios.get("http://localhost:5000/balance")
      .then((res) => setBalance(res.data))
      .catch((err) => console.error("Error fetching balance:", err));
  }, []);

  const handleSubmit = async () => {
    if (Object.keys(exchangeRates).length === 0) {
      console.error("Exchange rates not loaded yet!");
      setSnackbar({
        open: true,
        message: "Kurset e këmbimit nuk janë ngarkuar ende.",
        severity: "error",
      });
      return;
    }

    try {
      let totalInEUR = 0;
      const convertedProducts = newSupply.products.map((product) => {
        const rate = exchangeRates[product.currency];
        if (!rate) {
          throw new Error(`Missing exchange rate for: ${product.currency}`);
          console.log(rate)
        }
        const priceInEUR = product.price / rate;
        totalInEUR += priceInEUR;
        return { ...product, priceInEUR };
      });

      const finalData = {
        ...newSupply,
        supplyValue: totalInEUR.toFixed(2),
        products: convertedProducts,
      };

      await axios.post("http://localhost:5000/supply", finalData);

      setSnackbar({
        open: true,
        message: "Furnizimi u shtua me sukses!",
        severity: "success",
      });

      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      console.error("Error adding supply:", error);
      setSnackbar({
        open: true,
        message: "Gabim gjatë shtimit të furnizimit.",
        severity: "error",
      });
    }
  };

  const storeId = localStorage.getItem("StoreID");

  const paySupply = async () => {
    if (!selectedSupplier || !storeId) {
      console.error("Missing supplier or store ID");
      return;
    }

    try {
      await axios.post(
        `http://localhost:5000/supply-samount-paid?supplier=${selectedSupplier.ID}&store=${storeId}`,
        { amountPaid: paymentAmount }
      );

      setSnackbar({
        severity: "success",
        message: "Pagesa u krye me sukses!",
        open: true,
      });

      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      console.error("Payment failed:", error);
    }
  };

  const handleOpenSupplyPay = (supply) => {
    setIsPaySupplyOpen(true);
    setSelectedSupplier(supply);
  };

  const fetchSupplyProducts = async (ID) => {
    try {
      const response = await axios.get(
        `http://localhost:5000/supply-products?supplier=${ID}`
      );
      setSupplierProducts(response.data);
      setSelectedSupplier(ID);
      setSupplierProductsModalOpen(true);
    } catch (error) {
      console.error("Error fetching supplier's products:", error);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      const response = await axios.get("http://localhost:5000/export-supply-excel", {
        responseType: "blob", // Important for downloading files
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "paid_supplies.xlsx");
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Failed to download Excel:", error);
      setSnackbar({
        open: true,
        message: "Gabim gjatë shkarkimit të Excel-it",
        severity: "error",
      });
    }
  };

  return (
    <>
      <Container
        maxWidth={false}
        disableGutters
        sx={{ height: "100%", display: "flex", flexDirection: "column" }}
      >
        <Toolbar component={Paper} square sx={{ mb: 3, paddingBlock: 1 }}>
          <Tooltip title="Faqja kryesore">
            <IconButton color="dark" onClick={() => navigate("/")}>
              <ArrowBack />
            </IconButton>
          </Tooltip>

          <Typography
            variant="pageHeading"
            component="h1"
            ml={3}
            mr={1}
            color="dark.dark"
          >
            Furnizim
          </Typography>

          <Button
            variant="contained"
            color="secondary"
            endIcon={<Add />}
            //   onClick={handleCreate}
            onClick={() => setAddSupplyOpen(true)}
            sx={{ ml: "auto" }}
          >
            Furnizim i ri
          </Button>
          <Button
            variant="outlined"
            color="primary"
            sx={{ ml: 2 }}
            onClick={handleDownloadExcel}
          >
            Shkarko Excel
          </Button>

        </Toolbar>
        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          bgcolor="#fff"
          borderRadius="12px"
          p={3}
          mx={3}
          my={2}
          boxShadow={3}
        >
          <Typography
            variant="h6"
            component="h1"
            color="text.primary"
            fontWeight="bold"
          >
            Balanca:
          </Typography>

          <Typography
            variant="h5"
            color="success.main" // You can dynamically change this based on balance being negative/positive
            fontWeight="bold"
          >
            € {balance}
          </Typography>
        </Box>

        <TableContainer
          component={Paper}
          sx={{ width: "80%", justifySelf: "center", alignSelf: "center" }}
        >
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>NR</TableCell>
                <TableCell>Emri</TableCell>
                <TableCell>Vlera</TableCell>
                <TableCell>Monedha</TableCell>
                <TableCell>Dyqani</TableCell>
                <TableCell>Data</TableCell>
                <TableCell>Statusi</TableCell>
                <TableCell>Pa Paguar</TableCell>
                <TableCell>Paguar</TableCell>
                <TableCell>Furnitor</TableCell>
                <TableCell></TableCell>
                <TableCell></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {supply.map((supply, index) => (
                <TableRow key={index}>
                  <TableCell>{supply.ID}</TableCell>
                  <TableCell>{supply.SupplierName}</TableCell>
                  <TableCell>{supply.SupplyValue}</TableCell>
                  <TableCell>{supply.SupplyCurrency}</TableCell>
                  <TableCell>
                    {stores.find((store) => store.StoreID === supply.StoreID)
                      ?.StoreName || "Unknown"}
                  </TableCell>
                  <TableCell>
                    {new Date(supply.Date).toLocaleDateString("en-GB")}
                  </TableCell>
                  <TableCell>{supply.SupplyStat}</TableCell>
                  <TableCell>{supply.AmountDue}</TableCell>
                  <TableCell>{supply.AmountPaid}</TableCell>
                  <TableCell>{supply.SupplierName}</TableCell>
                  <TableCell>
                    {supply.SupplyStat === "unpaid" ? (
                      <Button
                        variant="contained"
                        color="primary"
                        startIcon={<Payment />}
                        sx={{
                          borderRadius: "12px",
                          padding: "10px 20px",
                          fontWeight: "bold",
                          fontSize: "16px",
                          textTransform: "none",
                          boxShadow: "0 4px 10px rgba(0, 0, 0, 0.1)",
                          transition: "all 0.3s ease",
                          "&:hover": {
                            backgroundColor: "#0040cc",
                          },
                        }}
                        onClick={() => handleOpenSupplyPay(supply)}
                      >
                        Pay Now
                      </Button>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="contained"
                      color="primary"
                      startIcon={<Inventory2 />}
                      sx={{
                        borderRadius: "12px",
                        padding: "10px 20px",
                        fontWeight: "bold",
                        fontSize: "16px",
                        textTransform: "none",
                        boxShadow: "0 4px 10px rgba(0, 0, 0, 0.1)",
                      }}
                      onClick={() => fetchSupplyProducts(supply.ID)}
                    >
                      Shih produktet
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Dialog
          open={addSupplyOpen}
          onClose={() => setAddSupplyOpen(false)}
          fullWidth
          maxWidth="md"
        >
          <DialogTitle>Shto Furnizim</DialogTitle>
          <DialogContent>
            <Tabs
              value={formTabValue}
              onChange={(e, newValue) => setFormTabValue(newValue)}
            >
              <Tab label="Të dhënat" />
              <Tab label="Produkte" />
            </Tabs>

            {formTabValue === 0 && (
              <Box sx={{ mt: 2 }}>
                <TextField
                  label="Emri i furnitorit"
                  fullWidth
                  margin="dense"
                  value={newSupply.supplierName}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, supplierName: e.target.value })
                  }
                />
                <TextField
                  label="Monedha"
                  fullWidth
                  margin="dense"
                  select
                  value={newSupply.supplyCurrency}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, supplyCurrency: e.target.value })
                  }
                >
                  {supportedCurrencies.map((cur) => (
                    <MenuItem key={cur} value={cur}>
                      {cur}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  select
                  label="Zgjedh Dyqanin"
                  fullWidth
                  margin="dense"
                  value={newSupply.storeSupplied}
                  onChange={(e) =>
                    setNewSupply({
                      ...newSupply,
                      storeSupplied: Number(e.target.value),
                    })
                  }
                >
                  {stores.map((store) => (
                    <MenuItem key={store.StoreID} value={store.StoreID}>
                      {store.StoreName}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            )}

            {formTabValue === 1 && (
              <Box sx={{ mt: 2 }}>
                <TextField
                  label="Emri i produktit"
                  fullWidth
                  margin="dense"
                  value={newProduct.name}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, name: e.target.value })
                  }
                />
                <TextField
                  label="Çmimi"
                  fullWidth
                  type="number"
                  margin="dense"
                  value={newProduct.price}
                  onChange={(e) =>
                    setNewProduct({
                      ...newProduct,
                      price: parseFloat(e.target.value),
                    })
                  }
                />
                <TextField
                  label="Monedha"
                  fullWidth
                  select
                  margin="dense"
                  value={newProduct.currency}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, currency: e.target.value })
                  }
                >
                  {supportedCurrencies.map((cur) => (
                    <MenuItem key={cur} value={cur}>
                      {cur}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Ngjyra"
                  fullWidth
                  margin="dense"
                  value={newProduct.color}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, color: e.target.value })
                  }
                />
                <TextField
                  label="Memoria"
                  fullWidth
                  margin="dense"
                  value={newProduct.storage}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, storage: e.target.value })
                  }
                />
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  sx={{ mt: 1 }}
                  onClick={handleAddProduct}
                >
                  Shto Produktin
                </Button>

                <ul>
                  {newSupply.products.map((prod, index) => (
                    <li key={index}>
                      {prod.name} - {prod.price} {prod.currency} ({prod.color},{" "}
                      {prod.storage})
                      <IconButton
                        color="error"
                        onClick={() => handleRemoveProduct(index)}
                      >
                        <Delete fontSize="small" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              </Box>
            )}
          </DialogContent>

          <DialogActions>
            <Button onClick={() => setAddSupplyOpen(false)}>Anulo</Button>
            {formTabValue === 0 ? (
              <Button variant="contained" onClick={() => setFormTabValue(1)}>
                Vazhdo
              </Button>
            ) : (
              <Button
                variant="contained"
                color="success"
                onClick={handleSubmit}
              >
                Shto
              </Button>
            )}
          </DialogActions>
        </Dialog>
        <Dialog
          open={isPaySupplyOpen}
          onClose={() => setIsPaySupplyOpen(false)}
          fullWidth
          maxWidth="md"
        >
          <DialogTitle>Paguaj Furnizimin</DialogTitle>
          <DialogContent>
            <TextField
              label="Paguaj"
              type="number"
              fullWidth
              margin="dense"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(Number(e.target.value))}
            ></TextField>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => paySupply(selectedSupplier)}>Paguaj</Button>
          </DialogActions>
        </Dialog>
        <Dialog
          open={supplierProductsModalOpen}
          onClose={() => setSupplierProductsModalOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>Produkte në Furnizim</DialogTitle>
          <DialogContent>
            {supplierProducts.length > 0 ? (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Nr</TableCell>
                    <TableCell>Emri</TableCell>
                    <TableCell>Cmimi</TableCell>
                    <TableCell>Monedha</TableCell>
                    <TableCell>Ngjyra</TableCell>
                    <TableCell>Memoria</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {supplierProducts.map((product) => (
                    <TableRow key={product.ID}>
                      <TableCell>{product.ID}</TableCell>
                      <TableCell>{product.Name}</TableCell>
                      <TableCell>{product.Price}</TableCell>
                      <TableCell>{product.Currency}</TableCell>
                      <TableCell>{product.Color}</TableCell>
                      <TableCell>{product.Storage}</TableCell>
                      <TableCell>
                        {stores.find((s) => s.StoreID === product.StoreID)
                          ?.StoreName || "Unknown"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Typography variant="body2" color="textSecondary">
                Produktet e ketij furnizimi jane shitur.
              </Typography>
            )}
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => setSupplierProductsModalOpen(false)}
              color="primary"
              variant="outlined"
            >
              Mbyll
            </Button>
          </DialogActions>
        </Dialog>
        <Snackbar
          open={snackbar.open}
          autoHideDuration={3000}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
        >
          <Alert
            onClose={() => setSnackbar({ ...snackbar, open: false })}
            severity={snackbar.severity}
            sx={{ width: "100%" }}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Container>
    </>
  );
}
