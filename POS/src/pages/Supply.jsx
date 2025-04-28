import { Add, ArrowBack, Delete, Inventory2, Payment, Payments } from "@mui/icons-material";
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
    const [addSupplyOpen, setAddSupplyOpen] = useState(false);
    const [paymentAmount, setPaymentAmount] = useState(0);
    const [isPaySupplyOpen, setIsPaySupplyOpen] = useState(false);
    const [selectedSupplier, setSelectedSupplier] = useState(null);
    const [supplierProducts, setSupplierProducts] = useState([]);
    const [supplierProductsModalOpen, setSupplierProductsModalOpen] =
        useState(false);
    const [newSupply, setNewSupply] = useState({
        supplierName: "",
        supplyCurrency: "",
        storeSupplied: 0,
        date: "",
        products: [],
    });
    const [newProduct, setNewProduct] = useState({
        name: "",
        price: 0,
        currency: "",
        color: "",
        storage: "",
    });
    const [formTabValue, setFormTabValue] = useState(0);
    const [snackbar, setSnackbar] = useState({
        open: false,
        message: "",
        severity: "success", // 'success' | 'error' | 'warning' | 'info'
    });
    const handleAddProduct = () => {
        setNewSupply((prev) => ({
            ...prev,
            products: [...prev.products, newProduct],
        }));
        setNewProduct({ name: "", price: 0, currency: "", color: "", storage: "" });
    };

    const handleRemoveProduct = (index) => {
        setNewSupply((prev) => ({
            ...prev,
            products: prev.products.filter((_, i) => i !== index),
        }));
    };

      useEffect(() => {
        const fetchStores = async () => {
          try {
            const res = await axios.get('http://127.0.0.1:5000/stores');
            setStores(res.data); // Assuming res.data is an array of stores like [{ id, name }]
          } catch (err) {
            console.error("Failed to fetch stores", err);
          }
        };
        fetchStores();
      }, []);
    

    //   const handleSubmit = () => {
    //     // Handle submission (POST to your API)
    //     console.log(newSupply);
    //     setAddSupplyOpen(false);
    //   };

    const handleSubmit = async () => {
        try {
            // Calculate total supply value
            const totalValue = newSupply.products.reduce(
                (acc, product) => acc + Number(product.price),
                0
            );

            // Prepare final data to send
            const finalData = {
                ...newSupply,
                supplyValue: totalValue,
            };

            await axios.post("http://localhost:5000/supply", finalData);
            window.location.reload(); // Refresh the page
            onClose(); // Close modal
        } catch (error) {
            console.error("Error adding supply:", error);
        }
    };

    // console.log(formTabValue);
    // console.log("Form data", newSupply);

    useEffect(() => {
        const fetchSupplies = async () => {
            try {
                const response = await axios.get("http://localhost:5000/supply"); // Replace with your backend URL
                setSupplies(response.data);
                // Assuming the response.data is an array of supplies/suppliers
                const dueAmounts = {};

                // Loop over each supplier and calculate payment due
                response.data.forEach((supply) => {
                    dueAmounts[supply.ID] = supply.AmountDue;
                });
                // console.log("Amont Due", dueAmounts);
                setPaymentDue(dueAmounts);
            } catch (error) {
                console.error("Error fetching supplies:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchSupplies();
    }, []);

    useEffect(() => {
        const fetchStores = async () => {
            try {
                const res = await axios.get("http://127.0.0.1:5000/stores");
                setStores(res.data); // Assuming res.data is an array of stores like [{ id, name }]
            } catch (err) {
                console.error("Failed to fetch stores", err);
            }
        };
        fetchStores();
    }, []);

    // const paySupply = async () => {
    //   console.log(paymentAmount)
    // }

    const paySupply = async () => {
        if (!selectedSupplier) {
            console.error("No supplier selected.");
            return;
        }

        try {
            // console.log("Selected supplier ID:", selectedSupplier.ID);
            // console.log("Payment amount:", paymentAmount);

            const response = await axios.post(
                `http://localhost:5000/supply-samount-paid?supplier=${selectedSupplier.ID}`,
                { amountPaid: paymentAmount }
            );

            setSnackbar({
                severity: "success",
                message: "Pagesa u krye me sukses!",
                open: true,
            });

            setTimeout(() => {
                window.location.reload();
            }, 10000); // wait 2 seconds before reloading

            // console.log("Payment success", response.data);
        } catch (error) {
            console.error("Payment failed:", error);

            if (error.response) {
                console.error("Response data:", error.response.data);
                console.error("Status:", error.response.status);
                console.error("Headers:", error.response.headers);
            } else if (error.request) {
                console.error("Request sent but no response received:", error.request);
            } else {
                console.error("Error setting up request:", error.message);
            }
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

    console.log("Produktet", supplierProducts)

    // console.log("Dyqanet: ", stores);
    // console.log("Pagesa", paymentAmount);
    // console.log("Supplier: ", selectedSupplier);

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
                </Toolbar>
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
                                <TableRow
                                    key={index}
                                >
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
                                        { supply.SupplyStat === "unpaid" ? (

                                        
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
                                            onClick={() => fetchSupplyProducts(supply.ID)}>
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
                                    value={newSupply.supplyCurrency}
                                    onChange={(e) =>
                                        setNewSupply({
                                            ...newSupply,
                                            supplyCurrency: e.target.value,
                                        })
                                    }
                                />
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
                                    margin="dense"
                                    value={newProduct.currency}
                                    onChange={(e) =>
                                        setNewProduct({ ...newProduct, currency: e.target.value })
                                    }
                                />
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
                                            <TableCell>{stores.find((s) => s.StoreID === product.StoreID) ?.StoreName || "Unknown"}</TableCell>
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
                        <Button onClick={() => setSupplierProductsModalOpen(false)} color="primary" variant="outlined">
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
