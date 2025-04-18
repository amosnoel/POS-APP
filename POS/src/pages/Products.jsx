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
} from "@mui/material";
import axios from "axios";
import { ArrowBack } from "@mui/icons-material";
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
                <TableContainer
                    component={Paper}
                    sx={{
                        minHeight: 350,
                        maxHeight: "calc(100vh - 200px)",
                        width: "80%",
                        justifySelf: "center",
                        alignSelf: "center",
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
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {products.map((product, index) => (
                                <TableRow key={index}>
                                    <TableCell>{product.ID}</TableCell>
                                    <TableCell>{product.Name}</TableCell>
                                    <TableCell>{product.Price}</TableCell>
                                    <TableCell>{product.Currency}</TableCell>
                                    <TableCell>{product.Color}</TableCell>
                                    <TableCell>{product.Storage}</TableCell>
                                    <TableCell>
                                        {stores.find((store) => store.StoreID === product.StoreID)
                                            ?.StoreName || "Unknown"}
                                    </TableCell>
                                    <TableCell>
                                        {supplies.find((supply) => supply.ID === product.SupplierID)
                                            ?.SupplierName || "Unknown"}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Container>
    );
}
