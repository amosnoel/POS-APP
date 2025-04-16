import { Add, ArrowBack, Delete, Payment, Payments } from "@mui/icons-material"
import { Button, Container, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Toolbar, Tooltip, Typography } from "@mui/material"
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom"

export default function SupplyPage() {
    const navigate = useNavigate()
    const [supply, setSupplies] = useState([]);
    const [paymentDue, setPaymentDue] = useState(0);
    const [loading, setLoading] = useState(true);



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
           console.log("Amont Due", dueAmounts)
           setPaymentDue(dueAmounts)
          } catch (error) {
            console.error("Error fetching supplies:", error);
          } finally {
            setLoading(false);
          }
        };
    
        fetchSupplies();
      }, []);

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
                    // onClick={() => setAddStoreDialogOpen(true)}
                    sx={{ ml: "auto" }}
                    >
                    Furnizim i ri
                    </Button>
                </Toolbar>
                <TableContainer component={Paper} sx={{ width: "80%", justifySelf:"center", alignSelf: "center" }}>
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
                            <TableCell></TableCell>
                        </TableRow>
                        </TableHead>
                        <TableBody>
                        {supply.map((supply, index) => (
                            <TableRow key={index}>
                                <TableCell>{supply.ID}</TableCell>
                                <TableCell>{supply.SupplierName}</TableCell>
                                <TableCell>{supply.SupplyValue}</TableCell>
                                <TableCell>{supply.SuppllyCurrency}</TableCell>
                                <TableCell>{supply.StoreID}</TableCell>
                                <TableCell>{new Date(supply.Date).toLocaleDateString('en-GB')}</TableCell>
                                <TableCell>{supply.SupplyStat}</TableCell>
                                <TableCell>{supply.AmountDue}</TableCell>
                                <TableCell>{supply.AmountPaid}</TableCell>
                                <TableCell>{supply.SupplierName}</TableCell>
                                <TableCell>
                                <Button
                                    variant="contained"
                                    color="primary"
                                    startIcon={<Payment />}
                                    sx={{
                                        borderRadius: '12px',
                                        padding: '10px 20px',
                                        fontWeight: 'bold',
                                        fontSize: '16px',
                                        textTransform: 'none',
                                        boxShadow: '0 4px 10px rgba(0, 0, 0, 0.1)',
                                        transition: 'all 0.3s ease',
                                        '&:hover': {
                                        backgroundColor: '#0040cc',
                                        },
                                    }}
                                    >
                                    Pay Now
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Container>
        </>
    )
}