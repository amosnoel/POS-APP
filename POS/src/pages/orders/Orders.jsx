import { Add, ArrowBack } from "@mui/icons-material";
import { Button, Container, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Toolbar, Tooltip, Typography } from "@mui/material";
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function Orders() {
    const navigate = useNavigate()
    const handleBackClick = () => {
        navigate("/")
    }
    const [orders, setOrders] = useState([])
    const [users, setUsers] = useState([])
    const [stores, setStores] = useState([])




    useEffect(() => {
        const fetchOrders = async () => {
            try {
                const response = await axios.get(`http://localhost:5000/orders`);
                setOrders(response.data.orders);
            } catch (error) {
                console.error("Error fetching orders:", error);
            }
        };
        fetchOrders();
    }, []);

    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const response = await axios.get(
                    `http://localhost:5000/users`
                );
                setUsers(response.data);
            } catch (error) {
                console.error("Error fetching orders:", error);
            }
        };
        fetchUsers()
    }, [])

    useEffect(() => {
        const fetchStores = async () => {
            try {
                const response = await axios.get(
                    `http://localhost:5000/stores`
                );
                setStores(response.data);
            } catch (error) {
                console.error("Error fetching orders:", error);
            }
        };
        fetchStores()
    }, [])

    return (
        <Container
            maxWidth={false}
            disableGutters
            sx={{ height: "100%", display: "flex", flexDirection: "column" }}
        >
            <Toolbar component={Paper} square sx={{ mb: 3, paddingBlock: 1 }}>
                <Tooltip title="Faqja kryesore">
                    <IconButton color="dark" onClick={handleBackClick}>
                        <ArrowBack />
                    </IconButton>
                </Tooltip>

                <Typography variant="pageHeading" component="h1" ml={3} mr={1}>
                    Porositë
                </Typography>

                <Button
                    variant="contained"
                    color="success"
                    endIcon={<Add />}
                    onClick={()=> navigate("/orders-create")}
                    sx={{ ml: "auto" }}
                >
                    Krijo Porosi
                </Button>
            </Toolbar>
            <TableContainer component={Paper} sx={{ width: "80%", justifySelf: "center", alignSelf: "center" }}
            >
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Nr. Porosi</TableCell>
                            <TableCell>Klienti</TableCell>
                            <TableCell>Vlera e Porosisë</TableCell>
                            <TableCell>Monedha</TableCell>
                            <TableCell>Shitësi</TableCell>
                            <TableCell>Dyqani</TableCell>
                            <TableCell>Shuma e Paguar</TableCell>
                            <TableCell>Statusi</TableCell>
                            <TableCell></TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {orders.map((order, index) => (
                            <TableRow
                                key={index}
                            >
                                <TableCell>{order.ID}</TableCell>
                                <TableCell>{order.ClientName}</TableCell>
                                <TableCell>{order.TotalValue}</TableCell>
                                <TableCell>{order.Currency}</TableCell>
                                <TableCell>
                                    {users.find((user) => user.ID === order.AgentID)
                                        ?.Name || "Unknown"}
                                </TableCell>
                                <TableCell>
                                    {stores.find((store) => store.StoreID === order.StoreID)
                                        ?.StoreName || "Unknown"}
                                </TableCell>
                                <TableCell>{order.AmountPaid}</TableCell>
                                <TableCell>{order.Status}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

        </Container>
    )
}