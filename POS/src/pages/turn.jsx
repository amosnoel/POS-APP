import React, { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Snackbar,
  Alert,
  Divider,
  Paper,
  Toolbar,
  Tooltip,
  IconButton,
  Container,
} from "@mui/material";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowBack } from "@mui/icons-material";

const TurnPage = () => {
  const [turnData, setTurnData] = useState(null);
  const [allTurns, setAllTurns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });
  const user = localStorage.getItem("ID");
  const navigate = useNavigate();

  const fetchTurnData = async () => {
    try {
      const res = await axios.get(
        `http://localhost:5000/current-turn?userId=${user}`
      );
      setTurnData(res.data.turn);
    } catch (error) {
      console.error("Failed to fetch current turn:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllTurns = async () => {
    try {
      const res = await axios.get(
        `http://localhost:5000/all-turns?userId=${user}`
      );
      setAllTurns(res.data.turns || []);
    } catch (error) {
      console.error("Failed to fetch all turns:", error);
    }
  };

  const closeTurn = async () => {
    try {
      await axios.post(`http://localhost:5000/close-turn`, { userId: user });
      setSnackbar({
        open: true,
        message: "Turn closed successfully.",
        severity: "success",
      });
      setTurnData(null);
      localStorage.removeItem("name")
      localStorage.removeItem("ID")
      localStorage.removeItem("StoreID")
      localStorage.removeItem("role")
      navigate("/")
      window.location.reload()
      fetchAllTurns(); // Refresh all turns
    } catch (error) {
      console.error("Failed to close turn:", error);
      setSnackbar({
        open: true,
        message: "Error closing turn.",
        severity: "error",
      });
    }
  };

  useEffect(() => {
    fetchTurnData();
    fetchAllTurns();
  }, []);
  const [orders, setOrders] = useState([]);
  const [supplies, setSupplies] = useState([]);

  const fetchOrdersAndSupplies = async () => {
    try {
      const resOrders = await axios.get(`http://localhost:5000/turn-details-sales?turnId=${turnData.TurnID}`);
      const resSupplies = await axios.get(`http://localhost:5000/turn-details?turnId=${turnData.TurnID}`);
      setOrders(resOrders.data);
      setSupplies(resSupplies.data);
    } catch (err) {
      console.error("Error fetching orders or supplies", err);
    }
  };

  useEffect(() => {
    if (turnData) {
      fetchOrdersAndSupplies();
    }
  }, [turnData]);

  console.log("Porosite", orders)



  if (loading) return <CircularProgress />;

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
          Turnet
        </Typography>
      </Toolbar>
      <Typography
        variant="pageHeading"
        component="h4"
        ml={3}
        mr={1}
        color="dark.dark"
        gutterBottom
      >
        Turni Tani
      </Typography>

      {turnData ? (
        <Container sx={{ display: 'flex', gap: 2, mt: 3, mb: 5, ml: 2, mr: 2 }}>
          {/* Turn info column */}
          <Box sx={{ flex: '1 1 25%', minWidth: 350 }}>
            {turnData && (
              <Card sx={{ maxWidth: 500, mt: 2, ml: 3 }}>
                <CardContent>
                  <Typography color="black"><strong>User ID:</strong> {turnData.UserID}</Typography>
                  <Typography color="black"><strong>Store ID:</strong> {turnData.StoreID}</Typography>
                  <Typography color="black">
                    <strong>Opened At:</strong> {new Date(turnData.OpenedAt).toLocaleString()}
                  </Typography>
                  <Typography color="black"><strong>Xhiro:</strong> {turnData.Balance} €</Typography>

                  <Button
                    variant="contained"
                    color="error"
                    onClick={closeTurn}
                    sx={{ mt: 2 }}
                  >
                    Close Turn
                  </Button>
                </CardContent>
              </Card>
            )}
          </Box>

          {/* Sales column */}
          <Box sx={{ flex: '1 1 35%', minWidth: 350 }}>
            <Typography variant="h6" sx={{ ml: 3, mb: 2, color: 'black' }}>
              Sales (Shitje)
            </Typography>
            {orders.map((order, index) => (
              <Card
                key={index}
                sx={{ maxWidth: 600, mb: 2, ml: 3, borderLeft: '6px solid green' }}
              >
                <CardContent>
                  <Typography color="black"><strong>Total:</strong> {order.TotalValue} €</Typography>
                  <Typography sx={{ mt: 1 }} color="black"><strong>Products:</strong></Typography>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {order.Products && order.Products.length > 0 ? (
                      order.Products.map((productName, i) => (
                        <li key={i}>
                          <Typography color="black">{productName}</Typography>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Typography color="text.secondary">No products</Typography>
                      </li>
                    )}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </Box>

          {/* Purchases column */}
          <Box sx={{ flex: '1 1 35%', minWidth: 350 }}>
            <Typography variant="h6" sx={{ ml: 3, mb: 2, color: 'black' }}>
              Purchases (Blerje)
            </Typography>
            {supplies.map((supply, index) => (
              <Card
                key={index}
                sx={{ maxWidth: 600, mb: 2, ml: 3, borderLeft: '6px solid red' }}
              >
                <CardContent>
                  <Typography color="black"><strong>Total:</strong> {supply.SupplyValue} €</Typography>
                  <Typography sx={{mt: 1}} color="black"><strong>Products:</strong></Typography>
                  <ul style={{margin: 0, paddingLeft: 20 }}>
                    {supply.Products && supply.Products.length > 0 ? (
                      supply.Products.map((Name, i) => (
                        <li key={i}>
                          <Typography color="black">{Name}</Typography>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Typography color="text.secondary">No products found</Typography>
                      </li>
                    )}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Container>

      ) : (
        <Typography
          variant="pageHeading"
          component="h6"
          ml={3}
          mr={1}
          color="dark.dark"
        >
          Asnje turn aktiv.
        </Typography>
      )}

      <Divider sx={{ my: 4 }} />

      <Typography
        variant="pageHeading"
        component="h1"
        ml={3}
        mr={1}
        color="dark.dark"
        gutterBottom
      >
        Turnet e meparshme
      </Typography>

      {allTurns.length > 0 ? (
        allTurns.map((turn, index) => (
          <Card key={index} sx={{ maxWidth: 600, mb: 2, ml: 3, mt: 2 }}>
            <CardContent>
              <Typography>
                <strong>Opened At:</strong>{" "}
                {new Date(turn.OpenedAt).toLocaleString()}
              </Typography>
              <Typography>
                <strong>Closed At:</strong>{" "}
                {turn.ClosedAt
                  ? new Date(turn.ClosedAt).toLocaleString()
                  : "Still Open"}
              </Typography>
              <Typography>
                <strong>Store ID:</strong> {turn.StoreID}
              </Typography>
            </CardContent>
          </Card>
        ))
      ) : (
        <Typography>No turns history found.</Typography>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
};

export default TurnPage;
