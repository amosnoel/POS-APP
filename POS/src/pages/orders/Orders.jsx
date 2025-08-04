import { Add, ArrowBack } from "@mui/icons-material";
import {
    Button, Container, IconButton, MenuItem, Paper,
    Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, TextField, Toolbar, Tooltip, Typography
} from "@mui/material";
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from "dayjs";

export default function Orders() {
    const navigate = useNavigate();
    const handleBackClick = () => {
        navigate("/");
    };

    const [orders, setOrders] = useState([]);
    const [users, setUsers] = useState([]);
    const [stores, setStores] = useState([]);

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
                const response = await axios.get(`http://localhost:5000/users`);
                setUsers(response.data);
            } catch (error) {
                console.error("Error fetching users:", error);
            }
        };
        fetchUsers();
    }, []);

    useEffect(() => {
        const fetchStores = async () => {
            try {
                const response = await axios.get(`http://localhost:5000/stores`);
                setStores(response.data);
            } catch (error) {
                console.error("Error fetching stores:", error);
            }
        };
        fetchStores();
    }, []);

    // Initial empty filter state
    const initialFilters = {
        clientName: "",
        store: "",
        status: "",
        salesman: "",
        date: null,
    };

    const [filters, setFilters] = useState(initialFilters);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters(prev => ({ ...prev, [name]: value }));
    };

    const handleDateChange = (newValue) => {
        setFilters(prev => ({ ...prev, date: newValue }));
    };

    const filteredOrders = orders.filter((order) => {
        const clientMatch = order.ClientName.toLowerCase().includes(filters.clientName.toLowerCase());
        const storeMatch = filters.store === "" || stores.find((s) => s.StoreID === order.StoreID)?.StoreName === filters.store;
        const statusMatch = filters.status === "" || order.Status.toLowerCase() === filters.status.toLowerCase();
        const salesmanMatch = filters.salesman === "" || users.find((u) => u.ID === order.AgentID)?.Name === filters.salesman;
        const dateMatch =
            !filters.date ||
            (order.OrderDate && dayjs(order.OrderDate).isSame(dayjs(filters.date), 'day'));

        return clientMatch && storeMatch && statusMatch && salesmanMatch && dateMatch;
    });



    const clearFilters = () => {
        setFilters(initialFilters);
    };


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
                    onClick={() => navigate("/orders-create")}
                    sx={{ ml: "auto" }}
                >
                    Krijo Porosi
                </Button>
            </Toolbar>

            <Paper
                sx={{
                    width: "80%",
                    mx: "auto",
                    mb: 2,
                    p: 2,
                    display: "flex",
                    gap: 2,
                    flexWrap: "wrap"
                }}
            >
                <TextField
                    label="Klienti"
                    name="clientName"
                    value={filters.clientName}
                    onChange={handleFilterChange}
                    size="small"
                />
                <TextField
                    label="Dyqani"
                    name="store"
                    select
                    value={filters.store}
                    onChange={handleFilterChange}
                    size="small"
                    sx={{ minWidth: 120 }}
                >
                    <MenuItem value="">Të gjitha</MenuItem>
                    {stores.map((store) => (
                        <MenuItem key={store.StoreID} value={store.StoreName}>
                            {store.StoreName}
                        </MenuItem>
                    ))}
                </TextField>
                <TextField
                    label="Statusi"
                    name="status"
                    select
                    value={filters.status}
                    onChange={handleFilterChange}
                    size="small"
                    sx={{ minWidth: 120 }}
                >
                    <MenuItem value="">Të gjitha</MenuItem>
                    <MenuItem value="paid">Paguar</MenuItem>
                    <MenuItem value="unpaid">Papaguar</MenuItem>
                </TextField>
                <TextField
                    label="Shitësi"
                    name="salesman"
                    select
                    value={filters.salesman}
                    onChange={handleFilterChange}
                    size="small"
                    sx={{ minWidth: 120 }}
                >
                    <MenuItem value="">Të gjithë</MenuItem>
                    {users.map((user) => (
                        <MenuItem key={user.ID} value={user.Name}>
                            {user.Name}
                        </MenuItem>
                    ))}
                </TextField>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DatePicker
                        label="Data"
                        value={filters.date}
                        onChange={handleDateChange}
                        slotProps={{
                            textField: {
                                size: "small",
                                sx: { minWidth: 150 }
                            }
                        }}
                    />
                </LocalizationProvider>
                <Button
                    variant="outlined"
                    color="secondary"
                    onClick={clearFilters}
                    sx={{ minWidth: 120 }}
                >
                    Clear Filters
                </Button>

            </Paper>

            <TableContainer component={Paper} sx={{ width: "80%", justifySelf: "center", alignSelf: "center" }}>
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
                        {filteredOrders.map((order, index) => (
                            <TableRow key={index}>
                                <TableCell>{order.ID}</TableCell>
                                <TableCell>{order.ClientName}</TableCell>
                                <TableCell>{order.TotalValue}</TableCell>
                                <TableCell>{order.Currency}</TableCell>
                                <TableCell>
                                    {users.find((user) => user.ID === order.AgentID)?.Name || "Unknown"}
                                </TableCell>
                                <TableCell>
                                    {stores.find((store) => store.StoreID === order.StoreID)?.StoreName || "Unknown"}
                                </TableCell>
                                <TableCell>{order.AmountPaid}</TableCell>
                                <TableCell>{order.Status}</TableCell>
                                <TableCell></TableCell>
                                <TableCell>
                                    {order.Status.toLowerCase() === "unpaid" && (
                                        <Button
                                            variant="contained"
                                            color="primary"
                                            size="small"
                                            onClick={() => navigate(`/pay-order/${order.ID}`)}
                                        >
                                            Paguaj
                                        </Button>
                                    )}
                                </TableCell>

                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Container>
    );
}
