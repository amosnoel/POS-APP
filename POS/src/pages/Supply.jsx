import {
  Add,
  ArrowBack,
  Delete,
  Download,
  DownloadForOffline,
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
import jsPDF from "jspdf";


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
  const [ALL_Balance, setALL_Balance] = useState(null);
  const [supplierProductsModalOpen, setSupplierProductsModalOpen] =
    useState(false);
  const [currency, setCurrency] = useState("EUR")
  const [duplicateCount, setDuplicateCount] = useState(1);
  const [addAccessoriesOpen, setAddAccessoriesOpen] = useState(false);

  const [newAccessory, setNewAccessory] = useState({
    name: "",
    price: 0,
    Currency: currency,
    color: 'white',
    storage: '25W',
    salePrice: '4000',
    imei: "",  // you can generate or input manually
  });



  const [newSupply, setNewSupply] = useState({
    supplierName: "",
    supplyCurrency: currency,
    storeSupplied: 0,
    date: "",
    products: [],
  });

  const [newAccesoriesSupply, setNewAccesoriesSupply] = useState({
    supplierName: "",
    supplyCurrency: currency,
    storeSupplied: 0,
    date: "",
    accesories: [],
  });

  const [newProduct, setNewProduct] = useState({
    name: "",
    price: 0,
    currency: currency,
    color: "",
    storage: "",
    sale_price: "",
  });

  console.log(currency)

  const [formTabValue, setFormTabValue] = useState(0);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  const supportedCurrencies = ["EUR", "USD", "GBP", "CHF", "ALL"];

  const handleAddProduct = () => {
    const newProducts = Array.from({ length: duplicateCount }, () => ({
      ...newProduct,
    }));

    setNewSupply((prevSupply) => ({
      ...prevSupply,
      products: [...prevSupply.products, ...newProducts],
    }));

    setNewProduct({
      name: "",
      price: 0,
      currency: currency,
      color: "",
      storage: "",
    });
    setDuplicateCount(1); // Reset count
  };

  const handleAddAccesories = () => {
    const newAccessories = Array.from({ length: duplicateCount }, () => ({
      ...newAccessory,
    }));

    setNewAccesoriesSupply((prevAccesorySupply) => ({
      ...prevAccesorySupply,
      accesories: [...prevAccesorySupply.accesories, ...newAccessories],
    }));

    setNewAccessory({
      name: "",
      price: 0,
      currency: currency,
      imei: "",
    });
    setDuplicateCount(1); // Reset count
  };


  const handleRemoveProduct = (index) => {
    setNewSupply((prev) => ({
      ...prev,
      products: prev.products.filter((_, i) => i !== index),
    }));
  };

  useEffect(() => {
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

  useEffect(() => {
    axios.get("http://localhost:5000/ALL_balance")
      .then((res) => setALL_Balance(res.data))
      .catch((err) => console.error("Error fetching balance:", err));
  }, []);

  const handleSubmit = async () => {
    try {
      let total = 0;
      newSupply.products.forEach((product) => {
        total += product.price;
      });

      const finalData = {
        ...newSupply,
        supplyValue: total.toFixed(2),
        products: newSupply.products,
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

  const handleAddAccessory = async () => {
    try {
      let total = 0;
      newAccesoriesSupply.accesories.forEach((item) => {
        total += item.price;
      });

      const finalData = {
        supplierName: newAccesoriesSupply.supplierName,
        supplyCurrency: newAccesoriesSupply.supplyCurrency,
        storeSupplied: newAccesoriesSupply.storeSupplied,
        date: new Date().toISOString().split('T')[0], // optional if backend uses NOW()
        products: newAccesoriesSupply.accesories,
        supplyValue: total.toFixed(2),
      };

      await axios.post("http://localhost:5000/accesories-supply", finalData);

      setSnackbar({
        open: true,
        message: "Furnizimi me aksesorë u shtua me sukses!",
        severity: "success",
      });

      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      console.error("Gabim gjatë shtimit të aksesorëve:", error);
      setSnackbar({
        open: true,
        message: "Gabim gjatë shtimit të furnizimit të aksesorëve.",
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

  useEffect(() => {
    setNewSupply((prev) => ({ ...prev, supplyCurrency: currency }));
    setNewProduct((prev) => ({ ...prev, currency }));
  }, [currency]);

  useEffect(() => {
    console.log("🧾 Current accessories in supply:", newAccesoriesSupply.accesories);
  }, [newAccesoriesSupply.accesories]);

  const handleDownloadUnpaidExcel = async () => {
    try {
      const response = await axios.get("http://localhost:5000/export-unpaid-supply-excel", {
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "unpaid_supplies.xlsx");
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

  const handleDownloadInvoice = async (supply) => {
    try {
      // Fetch products for this supply
      const response = await axios.get(
        `http://localhost:5000/supply-products?supplier=${supply.ID}`
      );
      const products = response.data;

      const doc = new jsPDF();

      // ===== HEADER =====
      doc.setFontSize(18);
      doc.text(`Fatura për Furnizimin #${supply.ID}`, 14, 20);

      doc.setFontSize(12);
      doc.text(`Furnitori: ${supply.SupplierName}`, 14, 30);
      doc.text(`Data: ${supply.Date}`, 14, 38);
      doc.text(`Monedha: ${supply.SupplyCurrency}`, 14, 46);

      // ===== TABLE HEADERS =====
      const startY = 60;
      const rowHeight = 10;
      const headers = ["Emri", "Çmimi", "Monedha", "Ngjyra", "Memoria"];
      const colWidths = [60, 25, 25, 30, 30];
      let x = 14;

      doc.setFillColor(220, 0, 0);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);

      headers.forEach((h, i) => {
        doc.rect(x, startY, colWidths[i], rowHeight, "F");
        doc.text(h, x + 2, startY + 7);
        x += colWidths[i];
      });

      // ===== TABLE BODY =====
      doc.setTextColor(0, 0, 0);
      let y = startY + rowHeight;

      products.forEach((p) => {
        x = 14;
        const row = [p.Name, p.Price, p.Currency, p.Color, p.Storage];

        row.forEach((val, i) => {
          doc.rect(x, y, colWidths[i], rowHeight);
          doc.text(String(val), x + 2, y + 7);
          x += colWidths[i];
        });

        y += rowHeight;

        if (y > 270) {
          doc.addPage();
          y = 20;
        }
      });

      // ===== TOTAL =====
      doc.setFontSize(14);
      doc.setTextColor(220, 0, 0);
      doc.text(
        `Totali: ${supply.SupplyValue} ${supply.SupplyCurrency}`,
        14,
        y + 15
      );

      doc.save(`invoice_${supply.ID}.pdf`);
    } catch (error) {
      console.error("Error generating invoice:", error);
    }
  };


const handleDownloadAllInvoices = async () => {
  if (!supply || supply.length === 0) {
    alert("Nuk ka furnizime për të shkarkuar.");
    return;
  }

  const doc = new jsPDF();

  for (let i = 0; i < supply.length; i++) {
    const s = supply[i];

    // Fetch products for this supply
    const response = await axios.get(
      `http://localhost:5000/supply-products?supplier=${s.ID}`
    );
    const products = response.data;

    // ===== HEADER =====
    doc.setFontSize(18);
    doc.text(`Fatura për Furnizimin #${s.ID}`, 14, 20);

    doc.setFontSize(12);
    doc.text(`Furnitori: ${s.SupplierName}`, 14, 30);
    doc.text(`Data: ${s.Date}`, 14, 38);
    doc.text(`Monedha: ${s.SupplyCurrency}`, 14, 46);

    // ===== TABLE HEADERS =====
    const startY = 60;
    const rowHeight = 10;
    const headers = ["Emri", "Çmimi", "Monedha", "Ngjyra", "Memoria"];
    const colWidths = [60, 25, 25, 30, 30];
    let x = 14;

    doc.setFillColor(220, 0, 0);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12);

    headers.forEach((h, j) => {
      doc.rect(x, startY, colWidths[j], rowHeight, "F");
      doc.text(h, x + 2, startY + 7);
      x += colWidths[j];
    });

    // ===== TABLE BODY =====
    doc.setTextColor(0, 0, 0);
    let y = startY + rowHeight;

    products.forEach((p) => {
      x = 14;
      const row = [p.Name, p.Price, p.Currency, p.Color, p.Storage];

      row.forEach((val, j) => {
        doc.rect(x, y, colWidths[j], rowHeight);
        doc.text(String(val), x + 2, y + 7);
        x += colWidths[j];
      });

      y += rowHeight;

      if (y > 270) {
        doc.addPage();
        y = 20;
      }
    });

    // ===== TOTAL =====
    doc.setFontSize(14);
    doc.setTextColor(220, 0, 0);
    doc.text(
      `Totali: ${s.SupplyValue} ${s.SupplyCurrency}`,
      14,
      y + 15
    );

    // Add new page except after the last invoice
    if (i < supply.length - 1) {
      doc.addPage();
    }
  }

  doc.save("all_invoices.pdf");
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

          {/* Furnizim i ri */}
          <Button
            variant="contained"
            color="secondary"
            endIcon={<Add />}
            onClick={() => setAddSupplyOpen(true)}
            sx={{ ml: "auto" }}
          >
            Furnizim i ri
          </Button>

          {/* Furnizim Aksesorësh */}
          <Button
            variant="contained"
            color="primary"
            endIcon={<Inventory2 />}
            onClick={() => setAddAccessoriesOpen(true)}
            sx={{ ml: 2 }}
          >
            Furnizim Aksesorësh
          </Button>

          {/* Shkarko Excel (Paid) */}
          <Button
            variant="outlined"
            color="primary"
            endIcon={<Download />}
            sx={{ ml: 2 }}
            onClick={handleDownloadExcel}
          >
            Shkarko Furnizimet (Pag)
          </Button>

          {/* Shkarko Unpaid Excel */}
          <Button
            variant="outlined"
            color="error"
            endIcon={<DownloadForOffline />}
            sx={{ ml: 2 }}
            onClick={handleDownloadUnpaidExcel}
          >
            Shkarko Furnizimet (PaPag)
          </Button>

          <Button
            variant="contained"
            color="error"
            startIcon={<Download />}
            sx={{ ml: 2 }}
            onClick={handleDownloadAllInvoices}
          >
            Shkarko të gjitha Faturat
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
            € {balance}  ALL {ALL_Balance}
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
                  <TableCell>
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<Download />}
                      onClick={() => handleDownloadInvoice(supply)}
                    >
                      Shkarko Faturë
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
                    setNewSupply({ ...newSupply, storeSupplied: e.target.value })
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
                  label="Çmimi i Shitjes"
                  fullWidth
                  type="number"
                  margin="dense"
                  value={newProduct.sale_price}
                  onChange={(e) =>
                    setNewProduct({
                      ...newProduct,
                      sale_price: parseFloat(e.target.value),
                    })
                  }
                />
                <TextField
                  label="Numri i produkteve"
                  type="number"
                  fullWidth
                  margin="dense"
                  value={duplicateCount}
                  onChange={(e) => setDuplicateCount(Number(e.target.value))}
                />

                <TextField
                  label="Monedha"
                  fullWidth
                  select
                  margin="dense"
                  value={newProduct.currency}
                  onChange={(e) =>
                    setCurrency(e.target.value)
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
          open={addAccessoriesOpen}
          onClose={() => setAddAccessoriesOpen(false)}
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle>Shto Furnizim Aksesorësh</DialogTitle>
          <DialogContent>
            <TextField
              label="Emri i furnitorit"
              fullWidth
              margin="dense"
              value={newAccesoriesSupply.supplierName}
              onChange={(e) =>
                setNewAccesoriesSupply({ ...newAccesoriesSupply, supplierName: e.target.value })
              }
            />
            <TextField
              select
              label="Monedha"
              fullWidth
              margin="dense"
              value={newAccesoriesSupply.supplyCurrency}
              onChange={(e) =>
                setNewAccesoriesSupply({ ...newAccesoriesSupply, supplyCurrency: e.target.value })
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
              value={newAccesoriesSupply.storeSupplied}
              onChange={(e) =>
                setNewAccesoriesSupply({ ...newAccesoriesSupply, storeSupplied: e.target.value })
              }
            >
              {stores.map((store) => (
                <MenuItem key={store.StoreID} value={store.StoreID}>
                  {store.StoreName}
                </MenuItem>
              ))}
            </TextField>

            <Box mt={2}>
              <TextField
                label="Emri i aksesorit"
                fullWidth
                margin="dense"
                value={newAccessory.name}
                onChange={(e) =>
                  setNewAccessory({ ...newAccessory, name: e.target.value })
                }
              />
              <TextField
                label="Çmimi"
                type="number"
                fullWidth
                margin="dense"
                value={newAccessory.price}
                onChange={(e) =>
                  setNewAccessory({
                    ...newAccessory,
                    price: parseFloat(e.target.value),
                  })
                }
              />
              <TextField
                label="Numri i aksesorëve"
                type="number"
                fullWidth
                margin="dense"
                value={duplicateCount}
                onChange={(e) => setDuplicateCount(Number(e.target.value))}
              />
              <TextField
                select
                label="Monedha"
                fullWidth
                margin="dense"
                value={newAccessory.currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {supportedCurrencies.map((cur) => (
                  <MenuItem key={cur} value={cur}>
                    {cur}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="IMEI (opsionale)"
                fullWidth
                margin="dense"
                value={newAccessory.imei}
                onChange={(e) =>
                  setNewAccessory({ ...newAccessory, imei: e.target.value })
                }
              />
              <Button
                variant="outlined"
                startIcon={<Add />}
                sx={{ mt: 1 }}
                onClick={handleAddAccesories}
              >
                Shto Aksesorin
              </Button>
            </Box>

            <ul>
              {newAccesoriesSupply.accesories.map((acc, index) => (
                <li key={index}>
                  {acc.name} - {acc.price} {acc.currency}
                </li>
              ))}
            </ul>
          </DialogContent>

          <DialogActions>
            <Button onClick={() => setAddAccessoriesOpen(false)}>Anulo</Button>
            <Button variant="contained" color="success" onClick={handleAddAccessory}>
              Shto Furnizim
            </Button>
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
