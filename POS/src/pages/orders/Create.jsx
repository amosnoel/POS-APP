import {
  Add,
  ArrowBack,
  Clear,
  Dangerous,
  Delete,
  PhoneIphone,
  Print,
  Save,
  Tune,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  Snackbar,
  Alert,
  DialogActions,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Card,
  CardContent,
  Divider
} from "@mui/material";
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function CreateOrder() {
  const navigate = useNavigate();
  const handleBackClick = () => {
    navigate("/orders");
  };

  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [customPrices, setCustomPrices] = useState({});
  const [clientName, setClientName] = useState("");
  const [searchTerm, setSearchTerm] = useState('');
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "info",
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [onConfirm, setOnConfirm] = useState(() => () => { });
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [exchangeType, setExchangeType] = useState('normal');
  const [exchangedProducts, setExchangedProducts] = useState([]);
  const [exchangeProductName, setExchangeProductName] = useState("");
  const [exchangeProductQuantity, setExchangeProductQuantity] = useState(1);
  const [exchangeProductPrice, setExchangeProductPrice] = useState("");
  const [exchangeCurrency, setExchangeCurrency] = useState("EUR");
  const [exchangeProductColor, setExchangeProductColor] = useState("");
  const [exchangeProductSalePrice, setExchangeProductSalePrice] = useState("");
  const [status, setStatus] = useState("Paid")
  const [currency, setCurrency] = useState("EUR");

  console.log(currency)
  console.log("paguar", amountPaid)

  const showConfirmDialog = (message, onConfirmAction) => {
    setConfirmOpen(true);
    setOnConfirm(() => () => {
      onConfirmAction();
      setConfirmOpen(false);
    });
  };

  const showSnackbar = (message, severity = "info") => {
    setSnackbar({ open: true, message, severity });
  };

  const handleSnackbarClose = () => {
    setSnackbar({ ...snackbar, open: false });
  };

useEffect(() => {
  const fetchProducts = async () => {
    try {
      const storeId = localStorage.getItem("StoreID"); // 👈 get StoreID from sessionStorage
      const response = await axios.get("http://localhost:5000/products");

      // Filter products for this store
      const filtered = response.data.filter(
        (product) => String(product.StoreID) === String(storeId)
      );

      setProducts(filtered);
    } catch (error) {
      console.error("Error fetching products:", error);
    }
  };

  fetchProducts();
}, []);


  console.log(products)
  const handleOpenMaterialDialog = () => setMaterialDialogOpen(true);
  const handleCloseMaterialDialog = () => setMaterialDialogOpen(false);

  const handleSelectProduct = (product) => {
    if (selectedProducts.some((p) => p.ID === product.ID)) {
      showSnackbar("Ky produkt është shtuar tashmë!", "warning");
      return;
    }

    // Automatically set the currency to the product's currency if it's the first product,
    // or if all selected products have the same currency.
    if (
      selectedProducts.length === 0 ||
      selectedProducts.every((p) => p.Currency === product.Currency)
    ) {
      setCurrency(product.Currency);
    } else {
      showSnackbar("Produktet kanë monedha të ndryshme!", "warning");
      return; // prevent adding mixed-currency products
    }

    setSelectedProducts((prev) => [...prev, { ...product }]);
    setCustomPrices((prev) => ({ ...prev, [product.ID]: product.SalePrice }));
    handleCloseMaterialDialog();
  };


  const handlePriceChange = (productId, newPrice) => {
    const originalPrice = products.find((p) => p.ID === productId)?.Price;

    // Set the custom price if everything is valid
    setCustomPrices((prev) => ({ ...prev, [productId]: newPrice }));
  };

  const handleDeleteProduct = (productId) => {
    setSelectedProducts((prev) => prev.filter((p) => p.ID !== productId));
    setCustomPrices((prev) => {
      const updatedPrices = { ...prev };
      delete updatedPrices[productId];
      return updatedPrices;
    });
  };

  const calculateTotal = () => {
    const total = selectedProducts.reduce((acc, product) => {
      const price = parseFloat(customPrices[product.ID]) || 0;
      return acc + price;
    }, 0);

    if (paymentMethod === 'Card') {
      return total * 1.03;
    }

    return total;
  };


  const total = calculateTotal();
  console.log("Totali", total);
  console.log("Exchange:", exchangeType)

  useEffect(() => {
    setAmountPaid(calculateTotal().toFixed(2)); // Round to 2 decimal places
  }, [selectedProducts, customPrices, paymentMethod]);

  const handleUpdateStatus = () => {
    if (total !== amountPaid) {
      setStatus("Unpaid");
    } else {
      setStatus("Paid");
    }
  };

  const handleCreateOrder = async () => {
    try {
      const orderData = {
        ClientName: clientName,
        TotalValue: calculateTotal(),
        Currency: currency,
        AgentID: localStorage.getItem("ID"),
        StoreID: localStorage.getItem("StoreID"),
        TurnID: localStorage.getItem("Turn"),
        Type: exchangeType,
        AmountPaid: amountPaid,
        Status: status,
        OrderItems: selectedProducts.map((product) => ({
          ProductID: product.ID,
          Price: customPrices[product.ID],
          ProductName: product.Name,
          Color: product.Color,
          Storage: product.Storage,
        })),
        ExchangedProducts: exchangedProducts.map((product) => ({
          ProductName: product.name,
          Quantity: product.quantity,
          Price: product.price,
          Color: product.color,
          Storage: '256GB',
          SalePrice: product.salePrice,
          Currency: product.Currency
        }))
      };


      console.log("Exchanged product")

      // Check for ±100 EUR deviation
      const hasBigPriceDifference = selectedProducts.some((product) => {
        const expected = product.SalePrice;
        const actual = customPrices[product.ID];
        return Math.abs(actual - expected) > 100;
      });

      if (hasBigPriceDifference) {
        showConfirmDialog(
          "Disa çmime janë më shumë se 100€ më shumë ose më pak se çmimi i pritur. Dëshiron të vazhdosh?",
          handleCreateConfirmed
        );
        return;
      }

      console.log("Order", orderData);

      const response = await axios.post(
        "http://localhost:5000/create_order",
        orderData
      );

      if (response.status === 201) {
        showSnackbar("Porosia është krijuar me sukses!", "success");
        navigate("/orders");
      } else {
        showSnackbar("Gabim gjatë krijimit të porosisë.", "error");
      }
    } catch (error) {
      console.error("Error creating order:", error);
      alert("Gabim gjatë krijimit të porosisë.");
    }
  };

  const handleCreateConfirmed = async () => {
    try {
      const orderData = {
        ClientName: clientName,
        TotalValue: calculateTotal(),
        Currency: currency, // <-- Add this
        AgentID: 1,
        StoreID: 1,
        TurnID: localStorage.getItem("Turn"), // <-- Add this
        Type: exchangeType, // <-- Add this
        Status: "Paid", // <-- Add this
        AmountPaid: amountPaid,
        OrderItems: selectedProducts.map((product) => ({
          ProductID: product.ID,
          Price: customPrices[product.ID],
          ProductName: product.Name,
          Color: product.Color,
          Storage: product.Storage,
        })),
        ExchangedProducts: exchangedProducts.map((product) => ({
          ProductName: product.name,
          Quantity: product.quantity,
          Price: product.price,
          Color: product.color,
          Storage: '256GB'
        }))
      };

      console.log(orderData)


      const response = await axios.post(
        "http://localhost:5000/create_order",
        orderData
      );

      if (response.status === 201) {
        showSnackbar("Porosia është krijuar me sukses!", "success");
        navigate("/orders");
      } else {
        showSnackbar("Gabim gjatë krijimit të porosisë.", "error");
      }
    } catch (error) {
      console.error("Error creating order:", error);
      showSnackbar("Gabim gjatë krijimit të porosisë.", "error");
    }
  };

  const filteredProducts = products.filter((product) =>
    product.Name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handlePrintInvoice = () => {
    const doc = new jsPDF();

    // ===== HEADER =====
    // Draw a circle
    doc.setFillColor(255, 255, 255); // White fill
    doc.circle(22.5, 22.5, 12.5, 'F'); // centerX, centerY, radius, Fill

    // Add the logo inside the circle
    doc.addImage("/logo.png", "PNG", 10, 10, 25, 25);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(clientName || "-", 10, 45);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Data e faturës: `, 10, 52);
    doc.setFont("helvetica", "bold");
    doc.text(
      `${new Date().toLocaleDateString("en-GB", { month: "short", day: "2-digit", year: "numeric" })}`,
      45,
      52
    );

    doc.setFont("helvetica", "normal");
    doc.text(`Numri i faturës: `, 10, 59);
    doc.setFont("helvetica", "bold");
    doc.text(`${Date.now()}`, 45, 59);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("3V Fejzo Muhamet Gjollesha", 150, 50);
    doc.text("Muhamet Gjollesha", 150, 56);
    doc.text("Tirane, Tirane", 150, 62);

    // ===== TABLE HEADER =====
    let startY = 110;
    const colWidths = [35, 35, 25, 25, 15, 25, 25];
    const headers = ["ARTIKULLI", "IMEI", "GJENDJA", "GARANCIA", "SASIA", "ÇMIMI", "NËNTOTALI"];

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    let x = 10;
    headers.forEach((header, i) => {
      doc.text(header, x + 1, startY);
      x += colWidths[i];
    });

    // Draw header line
    doc.setLineWidth(0.2);
    doc.line(10, startY + 2, 200, startY + 2);

    // ===== TABLE BODY =====
    doc.setFont("helvetica", "normal");
    startY += 8;

    selectedProducts.forEach((product, rowIndex) => {
      let xPos = 10;
      const price = parseFloat(customPrices[product.ID]) || 0;
      const rowData = [
        product.Name || "-",
        product.IMEI || "-",
        product.Quality || "-",
        product.Warranty || "-",
        "1",
        `${price.toFixed(2)} ${currency}`,
        `${price.toFixed(2)} ${currency}`
      ];

      rowData.forEach((text, colIndex) => {
        doc.text(String(text), xPos + 1, startY);
        xPos += colWidths[colIndex];
      });

      // Horizontal line after row
      doc.line(10, startY + 2, 200, startY + 2);
      startY += 8;
    });

    // ===== PAYMENT DATE =====
    startY += 5;
    doc.setFont("helvetica", "bold");
    doc.text("DATA E PAGESËS", 10, startY);
    startY += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.text(new Date().toLocaleString("en-GB"), 10, startY);

    // ===== TOTAL =====
    doc.setFont("helvetica", "bold");
    doc.setTextColor(200, 0, 0);
    doc.setFontSize(16);
    doc.text(`${calculateTotal().toFixed(2)} ${currency}`, 200 - 10, startY, { align: "right" });
    doc.setTextColor(0, 0, 0);

    // ===== SIGNATURES =====
    startY += 50;
    doc.setFontSize(11);
    doc.text("Zotërues", 10, startY);
    doc.text("Klient", 200 - 10, startY, { align: "right" });

    startY += 6;
    doc.setFont("helvetica", "bold");
    doc.text("3V Fejzo Muhamet Gjollesha", 10, startY);
    doc.text(clientName || "-", 200 - 10, startY, { align: "right" });

    // ===== FOOTER =====
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Faleminderit!", 10, 280);

    doc.setFontSize(9);
    doc.text("info@3vfejzo.al   |   +355696644433   |   https://3vfejzoshop.com/", 105, 280, { align: "center" });

    // Add new page for warranty
    doc.addPage();

    // Warranty title centered and bold
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Kushtet e Garancisë", 105, 20, { align: "center" });

    // Set normal font for content
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);

    // Define the warranty text content matching your image, broken into paragraphs
    const warrantyTexts = [
      "Përpara përdorimit të produktit që keni blerë, lexoni me kujdes manualin/udhëzimet e prodhuesit dhe më pas veproni në përputhje me rregullat e përcaktuara për të përfituar rezultatet maksimale te pajisjes tuaj si dhe përdorim te sigurt.",
      "Periudha e Garancisë fillon nga data e blerjes dhe përfundon në afatin e shprehur në Fletën e Garancisë.",
      "Garancia hyn ne fuqi vetëm per produktet qe shiten nga dyqani, duke paraqitur fletën e garancisë. Ruani paketimin origjinal derisa të siguroheni që pajisja që keni blerë funksionon në rregull.",
      "Garancia mbulohet sipas kushteve me poshtë:",
      "Garancia mbulon riparimin ( kthimin në gjendje pune) falas të produkteve të shitura nga 3V Fejzo Mobile Shop (brenda 1-7 dite pune nga momenti i blerjes, ne rast se konstatohen probleme me origjine fabrike/prodhimi).",
      "Produkti dorëzohet pranë dyqanit brenda periudhës së Garancisë. Sherbimi i garancise kryhet vetëm kur klienti paraqet fletën e garancise dhe produktin.",
      "Klienti njoftohet per problemin pasi diagnostifikohet nga servisi per 1 deri ne 2 dite pune (sherbimi kryhet brenda afatit kohor 1 deri ne 21 dite pune.)",
      "Per cdo produkt telefon apo pajisje elektronike, malli nuk kthehet mbrapsht (ne rast defekti me origjine fabrike/prodhimi vetëm nderrohet brenda 7 diteve)",
      "Sigurohuni që të keni bërë backup të të dhënave në kompjuterin tuaj. 3V Fejzo Mobile Shop nuk mban përgjegjësi për humbjen e të dhënave tuaja.  Hiqni fjalëkalimin ose pajisni punonjësin e qendrës së servisit me fjalëkalimin përkatës."
    ];

    // Starting vertical position for warranty text
    let yPos = 40;
    const lineHeight = 8;
    const maxWidth = 190;

    // Loop through each paragraph and add text with wrapping
    warrantyTexts.forEach(paragraph => {
      doc.text(paragraph, 10, yPos, { maxWidth });
      yPos += lineHeight + 2; // Add some spacing after each paragraph
    });

    // Add a signature line area at the bottom (optional)
    doc.setFont("helvetica", "bold");
    doc.text("3V Fejzo Mobile Shop", 10, 280);
    doc.text("Klienti", 190, 280, { align: "right" });


    // ===== PRINT =====
    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

  console.log(exchangedProducts)

  return (
    <Container
      maxWidth={false}
      disableGutters
      sx={{ height: "100%", display: "flex", flexDirection: "column" }}
    >
      {/* Top Toolbar */}
      <Toolbar
        component={Paper}
        square
        sx={{
          mb: 3,
          paddingBlock: 1,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <Box display="flex" alignItems="center">
          <IconButton onClick={handleBackClick}>
            <ArrowBack />
          </IconButton>
          <Box display="flex" flexDirection="column" ml={2}>
            <Typography variant="h5" component="h1">
              Porosi e re
            </Typography>
            <Typography variant="body2">Porosi #1</Typography>
          </Box>
        </Box>

        <Box>
          <Button
            variant="text"
            color="primary"
            endIcon={<Print />}
            onClick={handlePrintInvoice}
          >
            Printo faturën
          </Button>


          <Button
            variant="text"
            color="success"
            endIcon={<Save />}
            onClick={handleCreateOrder}
          >
            Ruaj porosinë
          </Button>
        </Box>
      </Toolbar>

      {/* Add Product / Settings Toolbar */}
      <Container maxWidth="xl">
        {/* Main Grid */}
        <Grid container spacing={2}>
          {/* Left Panel: Search & Product List */}
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 2, height: "80vh", overflow: "auto" }}>
              <Typography variant="h6" mb={2}>
                Artikujt
              </Typography>
              <TextField
                fullWidth
                variant="outlined"
                placeholder="Kërko artikull..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                sx={{ mb: 2 }}
              />
              <List>
                {filteredProducts.map((product) => (
                  <ListItemButton
                    key={product.ID}
                    onClick={() => handleSelectProduct(product)}
                    sx={{ mb: 1, border: "1px solid #ccc", borderRadius: 2 }}
                  >
                    <PhoneIphone sx={{ mr: 2 }} />
                    <ListItemText
                      primary={<Typography fontWeight="bold">{product.Name}</Typography>}
                      secondary={
                        <Typography variant="body2" color="textSecondary">
                          Çmimi: {product.SalePrice} {product.Currency}
                        </Typography>
                      }
                    />
                  </ListItemButton>
                ))}
              </List>
            </Paper>
          </Grid>
          {/* Products Table */}
          <Grid item xs={12} md={8} minWidth={700}>
            {selectedProducts.length === 0 ? (
              <Chip
                label="No product selected"
                icon={<Dangerous />}
                color="error"
                style={{ margin: "10px" }}
              />
            ) : (
              <TableContainer component={Paper} sx={{ borderRadius: 2 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Emri i produktit</TableCell>
                      <TableCell>Memoria</TableCell>
                      <TableCell>Çmimi</TableCell>
                      <TableCell>Veprime</TableCell>
                    </TableRow>
                  </TableHead>

                  <TableBody>
                    {selectedProducts.map((product) => (
                      <TableRow key={product.ID}>
                        <TableCell>{product.Name}</TableCell>
                        <TableCell>{product.Storage}</TableCell>
                        <TableCell>
                          <TextField
                            type="number"
                            size="small"
                            value={customPrices[product.ID] || ""}
                            onChange={(e) =>
                              handlePriceChange(product.ID, e.target.value)
                            } // Use onBlur here
                            sx={{ width: 100 }}
                          />
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Fshije">
                            <IconButton
                              color="error"
                              onClick={() => handleDeleteProduct(product.ID)}
                            >
                              <Delete />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {exchangedProducts.length > 0 && (
              <Box mt={4}>
                <Typography variant="h5" fontWeight="bold" gutterBottom>
                  Produkte për Shkëmbim
                </Typography>

                <Grid container spacing={2}>
                  {exchangedProducts.map((prod, index) => (
                    <Grid item xs={12} key={index}>
                      <Card variant="outlined" sx={{ borderRadius: 2, boxShadow: 1 }}>
                        <CardContent sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <Box>
                            <Typography variant="subtitle1" fontWeight={600}>
                              {prod.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Sasia: {prod.quantity} | Çmimi: {prod.price}
                            </Typography>
                          </Box>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => {
                              setExchangedProducts(prev => prev.filter((_, i) => i !== index));
                            }}
                          >
                            <Delete />
                          </IconButton>
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            )}
          </Grid>

          {/* Configuration and Total */}
          <Grid item xs={12} md={4}>
            <Paper
              elevation={3}
              sx={{
                p: 2,
                borderRadius: 2,
                // position: "fixed", // Make it fixed
                top: "auto", // Adjust the top value as needed
                right: "20px", // Adjust the right value as needed
                width: "300px", // Ensure the width is set to keep it from shrinking too much
                zIndex: 1300, // To make sure it's above other content
              }}
            >
              <Typography variant="h6" gutterBottom>
                Konfigurimet
              </Typography>

              <TextField
                fullWidth
                label="Emri i klientit"
                variant="outlined"
                size="small"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                sx={{ mb: 2 }}
              />
              <FormControl component="fieldset" sx={{ mb: 2 }}>
                <FormLabel>Lloji i Shitjes</FormLabel>
                <RadioGroup
                  value={exchangeType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setExchangeType(val);
                    if (val === "exchange") {
                      setShowAddProductModal(true);
                    } else {
                      // clear exchanged products when switching back to normal sale
                      setExchangedProducts([]);
                    }
                  }}
                >
                  <FormControlLabel value="normal" control={<Radio />} label="Shitje Normale" />
                  <FormControlLabel value="exchange" control={<Radio />} label="Shkëmbim Produkti" />
                </RadioGroup>
              </FormControl>

              <TextField
                fullWidth
                label="Pagesa këtë herë"
                type="number"
                variant="outlined"
                size="small"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                sx={{ mb: 2 }}
              />

              <TextField
                select
                fullWidth
                label="Mënyra e pagesës"
                variant="outlined"
                size="small"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                sx={{ mb: 2 }}
              >
                <MenuItem value="Cash">Cash</MenuItem>
                <MenuItem value="Card">Kartë</MenuItem>
              </TextField>
              <TextField
                select
                fullWidth
                label="Monedha"
                variant="outlined"
                size="small"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                sx={{ mb: 2 }}
              >
                <MenuItem value="EUR">EUR (€)</MenuItem>
                <MenuItem value="ALL">ALL (ALL)</MenuItem>
              </TextField>


              <Box mt={3}>
                <Typography variant="subtitle1" fontWeight="bold">
                  Totali:
                </Typography>
                <Typography variant="h5" color="primary">
                  {calculateTotal().toFixed(2)} {currency}
                </Typography>

              </Box>
            </Paper>
          </Grid>
        </Grid>
      </Container>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={handleSnackbarClose}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Konfirmo veprimin</DialogTitle>
        <DialogContent>
          <Typography>
            Disa çmime janë më shumë se 100€ më shumë ose më pak se çmimi i
            pritur. Dëshiron të vazhdosh?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Jo</Button>
          <Button onClick={onConfirm} autoFocus>
            Po
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={showAddProductModal} onClose={() => setShowAddProductModal(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Shto Produkt për Shkëmbim</DialogTitle>
        <DialogContent>
          <TextField
            label="Emri i produktit"
            fullWidth
            value={exchangeProductName}
            onChange={(e) => setExchangeProductName(e.target.value)}
            sx={{ mt: 2 }}
          />
          <TextField
            label="Sasia"
            type="number"
            fullWidth
            value={exchangeProductQuantity}
            onChange={(e) => setExchangeProductQuantity(Number(e.target.value))}
            sx={{ mt: 2 }}
          />
          <TextField
            select
            fullWidth
            label="Monedha"
            variant="outlined"
            size="small"
            value={exchangeCurrency}
            onChange={(e) => setExchangeCurrency(e.target.value)}
            sx={{ mb: 2 }}
          >
            <MenuItem value="EUR">EUR (€)</MenuItem>
            <MenuItem value="ALL">ALL (ALL)</MenuItem>
          </TextField>
          <TextField
            label="Çmimi"
            type="number"
            fullWidth
            value={exchangeProductPrice}
            onChange={(e) => setExchangeProductPrice(Number(e.target.value))}
            sx={{ mt: 2 }}
          />
          <TextField
            label="Ngjyra"
            fullWidth
            value={exchangeProductColor}
            onChange={(e) => setExchangeProductColor(e.target.value)}
            sx={{ mt: 2 }}
          />
          <TextField
            label="Çmimi i Shitjes"
            type="number"
            fullWidth
            value={exchangeProductSalePrice}
            onChange={(e) => setExchangeProductSalePrice(Number(e.target.value))}
            sx={{ mt: 2 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowAddProductModal(false)} color="secondary">
            Anulo
          </Button>
          <Button
            onClick={() => {
              if (exchangeProductName.trim() !== "") {
                setExchangedProducts((prev) => [
                  ...prev,
                  {
                    name: exchangeProductName,
                    quantity: exchangeProductQuantity,
                    price: exchangeProductPrice,
                    color: exchangeProductColor,
                    salePrice: exchangeProductSalePrice,
                    Currency: exchangeCurrency
                  },
                ]);
                // Clear fields
                setExchangeProductName("");
                setExchangeProductQuantity(1);
                setExchangeProductPrice("");
                setExchangeProductColor("");
                setShowAddProductModal(false);
              }
            }}
            color="primary"
          >
            Shto
          </Button>
        </DialogActions>
      </Dialog>


    </Container>
  );
}
