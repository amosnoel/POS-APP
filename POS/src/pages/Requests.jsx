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
} from "@mui/material";
import axios from "axios";
import { ArrowBack, Block, ChangeCircle, CheckCircle, CurrencyExchange } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";

export default function Requests() {
  const [requests, setRequests] = useState([]);
  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const [supplies, setSupplies] = useState([]);

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        const res = await axios.get("http://127.0.0.1:5000/requests");
        setRequests(res.data); // Assuming res.data is an array of stores like [{ id, name }]
      } catch (err) {
        console.error("Failed to fetch stores", err);
      }
    };
    fetchRequests();
  }, []);

  const handleApprove = async (id, status) => {
    try {
      await axios.put(`http://localhost:5000/requests/${id}`, { status });
    } catch (error) {
      console.error(`Error updating request ${id}:`, error);
    }
  };

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await axios.get("http://127.0.0.1:5000/products");
        setProducts(res.data); // Assuming res.data is an array of stores like [{ id, name }]
      } catch (err) {
        console.error("Failed to fetch stores", err);
      }
    };
    fetchProducts();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await axios.get("http://127.0.0.1:5000/users");
        setUsers(res.data); // Assuming res.data is an array of stores like [{ id, name }]
      } catch (err) {
        console.error("Failed to fetch stores", err);
      }
    };
    fetchUsers();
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
          Kerkesat per nderrim produkti
        </Typography>
      </Toolbar>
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
              <TableCell>Emri i Eprorit</TableCell>
              <TableCell>Emri i Perdoruesit</TableCell>
              <TableCell>Produkti 1</TableCell>
              <TableCell>Produkti 2</TableCell>
              <TableCell>Statusi</TableCell>
              <TableCell>Dyqani</TableCell>
              <TableCell></TableCell>
              <TableCell></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {requests.map((request, index) => (
              <TableRow key={index}>
                <TableCell>{request.RequestID}</TableCell>
                <TableCell>
                  {users.find((u) => u.ID === request.AdminID)?.Name ||
                    "Unknown"}
                </TableCell>
                <TableCell>
                  {users.find((u) => u.ID === request.UserID)?.Name ||
                    "Unknown"}
                </TableCell>
                <TableCell>
                  {products.find((p) => p.ID === request.Product1ID)?.Name ||
                    "Unknown"}
                </TableCell>
                <TableCell>
                  {products.find((p) => p.ID === request.Product2ID)?.Name ||
                    "Unknown"}
                </TableCell>
                <TableCell>{request.Status}</TableCell>
                <TableCell>{request.RequestDate}</TableCell>
                <TableCell>
                  {request.Status === "Pending" ? (
                    <>
                      <Button
                        variant="contained"
                        color="error"
                        startIcon={<Block />}
                        sx={{
                          borderRadius: "12px",
                          padding: "10px 20px",
                          fontWeight: "bold",
                          fontSize: "16px",
                          textTransform: "none",
                          boxShadow: "0 4px 10px rgba(0, 0, 0, 0.1)",
                          transition: "all 0.3s ease",
                          marginRight: "15px"
                        }}
                        onClick={() =>
                          handleApprove(request.RequestID, "Rejected")
                        }
                      >
                        Refuzo
                      </Button>
                      <Button
                        variant="contained"
                        color="success"
                        startIcon={<CheckCircle />}
                        sx={{
                          borderRadius: "12px",
                          padding: "10px 20px",
                          fontWeight: "bold",
                          fontSize: "16px",
                          textTransform: "none",
                          boxShadow: "0 4px 10px rgba(0, 0, 0, 0.1)",
                          transition: "all 0.3s ease",
                        }}
                        onClick={() =>
                          handleApprove(request.RequestID, "Approved")
                        }
                      >
                        Aprovo
                      </Button>
                    </>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Container>
  );
}
