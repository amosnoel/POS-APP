import { useState, useEffect } from "react";
import {
    Table,
    TableHead,
    TableRow,
    TableCell,
    TableBody,
    Typography,
    IconButton,
    Container,
    Toolbar,
    Tooltip,
    Paper,
    TableContainer,
    CircularProgress,
    Button,
    Dialog,
} from "@mui/material";
import axios from "axios";
import { ArrowBack, ChangeCircle, CurrencyExchange } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";

export default function ProductsPage() {
    const [products, setProducts] = useState([]);
    const [stores, setStores] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();
    const [supplies, setSupplies] = useState([])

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

    useEffect(() => {
        const fetchProducts = async () => {
            try {
                const response = await axios.get("http://localhost:5000/products");
                setProducts(response.data);
            } catch (error) {
                console.error("Error fetching users:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchProducts();
    }, []);

    useEffect(() => {
        const fetchSupplies = async () => {
            try {
                const response = await axios.get("http://localhost:5000/supply"); // Replace with your backend URL
                setSupplies(response.data);
            } catch (error) {
                console.error("Error fetching supplies:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchSupplies();
    }, []);

    const [openDialog, setOpenDialog] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [targetProductId, setTargetProductId] = useState("");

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

        try {
            await axios.post("http://localhost:5000/requests", {
                admin_id: 1, // Replace with actual logged-in admin/user ID
                user_id: 2,  // Replace with actual user ID if needed
                product1_id: selectedProduct.ID,
                product2_id: parseInt(targetProductId),
            });

            alert("Kerkesa u dergua me sukses!");
            handleCloseDialog();
        } catch (error) {
            console.error("Error sending request:", error);
            alert("Deshtoi kerkesa.");
        }
    };


    return (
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
                    Produktet
                </Typography>
            </Toolbar>
            {loading ? (
                <CircularProgress />
            ) : (
                stores.map((store) => {
                    const filteredProducts = products.filter(
                        (product) => product.StoreID === store.StoreID
                    );

                    return (
                        <div key={store.StoreID} style={{ marginBottom: "40px" }}>
                            <Typography
                                variant="h6"
                                component="h2"
                                sx={{ textAlign: "center", mt: 2, mb: 1 }}
                            >
                                {store.StoreName}
                            </Typography>

                            <TableContainer
                                component={Paper}
                                sx={{
                                    minHeight: 350,
                                    maxHeight: "calc(100vh - 200px)",
                                    width: "80%",
                                    justifySelf: "center",
                                    alignSelf: "center",
                                    margin: "auto",
                                }}
                            >
                                <Table stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>NR</TableCell>
                                            <TableCell>Emri</TableCell>
                                            <TableCell>Cmimi</TableCell>
                                            <TableCell>Monedha</TableCell>
                                            <TableCell>Ngjyra</TableCell>
                                            <TableCell>Memoria</TableCell>
                                            <TableCell>Dyqani</TableCell>
                                            <TableCell>Furnitori</TableCell>
                                            <TableCell></TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {filteredProducts.map((product, index) => (
                                            <TableRow key={index}>
                                                <TableCell>{product.ID}</TableCell>
                                                <TableCell>{product.Name}</TableCell>
                                                <TableCell>{product.Price}</TableCell>
                                                <TableCell>{product.Currency}</TableCell>
                                                <TableCell>{product.Color}</TableCell>
                                                <TableCell>{product.Storage}</TableCell>
                                                <TableCell>{store.StoreName}</TableCell>
                                                <TableCell>
                                                    {supplies.find((s) => s.ID === product.SupplierID)?.SupplierName || "Unknown"}
                                                </TableCell>
                                                <TableCell>
                                                    <Button
                                                        variant="contained"
                                                        color="primary"
                                                        startIcon={<ChangeCircle />}
                                                        sx={{
                                                            borderRadius: "12px",
                                                            padding: "10px 20px",
                                                            fontWeight: "bold",
                                                            fontSize: "16px",
                                                            textTransform: "none",
                                                            boxShadow: "0 4px 10px rgba(0, 0, 0, 0.1)",
                                                            transition: "all 0.3s ease",
                                                        }}
                                                        onClick={() => handleOpenDialog(product)}
                                                    >
                                                        Nderro produkt
                                                    </Button>

                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </div>
                    );
                })
            )}
            <Dialog open={openDialog} onClose={handleCloseDialog}>
                <Paper sx={{ padding: 4, minWidth: 400 }}>
                    <Typography variant="h6" mb={2}>
                        Zgjidh produktin me të cilin do të ndërrosh:
                    </Typography>

                    <select
                        value={targetProductId}
                        onChange={(e) => setTargetProductId(e.target.value)}
                        style={{ width: "100%", padding: "8px", marginBottom: "20px" }}
                    >
                        <option value="">-- Zgjidh produktin --</option>
                        {products
                            .filter(
                                (p) =>
                                    p.StoreID !== selectedProduct?.StoreID && // different store
                                    p.ID !== selectedProduct?.ID // not same product
                            )
                            .map((product) => (
                                <option key={product.ID} value={product.ID}>
                                    {product.Name} - {product.Price} {product.Currency} ({stores.find(s => s.StoreID === product.StoreID)?.StoreName})
                                </option>
                            ))}
                    </select>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                        <Button variant="outlined" onClick={handleCloseDialog}>
                            Anulo
                        </Button>
                        <Button variant="contained" onClick={handleSubmitRequest} disabled={!targetProductId}>
                            Dërgo Kërkesën
                        </Button>
                    </div>
                </Paper>
            </Dialog>

        </Container>
    );
}
