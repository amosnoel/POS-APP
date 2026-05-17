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
  const [orders, setOrders] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const user = localStorage.getItem("ID");
  const navigate = useNavigate();

  const fetchTurnData = async () => {
    try {
      console.log("🔄 Fetching current turn for user:", user);
      const res = await axios.get(
        `http://localhost:5000/current-turn?userId=${user}`
      );
      console.log("✅ Current turn response:", res.data);
      setTurnData(res.data.turn);
    } catch (error) {
      console.error("❌ Failed to fetch current turn:", error.message);
      if (error.response) {
        console.log("📦 Error response data:", error.response.data);
        console.log("📡 Status:", error.response.status);
      }
      setSnackbar({
        open: true,
        message: "Gabim gjatë marrjes së të dhënave të turnit aktiv.",
        severity: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchAllTurns = async () => {
    try {
      console.log("🔄 Fetching all turns for user:", user);
      const res = await axios.get(
        `http://localhost:5000/all-turns?userId=${user}`
      );
      console.log("✅ All turns response:", res.data);
      setAllTurns(res.data.turns || []);
    } catch (error) {
      console.error("❌ Failed to fetch all turns:", error.message);
      if (error.response) {
        console.log("📦 Error response data:", error.response.data);
        console.log("📡 Status:", error.response.status);
      }
      setSnackbar({
        open: true,
        message: "Gabim gjatë marrjes së historikut të turneve.",
        severity: "error",
      });
    }
  };

  const fetchOrdersAndSupplies = async () => {
    if (!turnData?.TurnID) {
      console.warn("⚠️ Nuk ka turn të hapur për të marrë të dhëna.");
      return;
    }

    try {
      console.log("🔄 Fetching orders and supplies for TurnID:", turnData.TurnID);
      const resOrders = await axios.get(
        `http://localhost:5000/turn-details-sales?turnId=${turnData.TurnID}`
      );
      const resSupplies = await axios.get(
        `http://localhost:5000/turn-details?turnId=${turnData.TurnID}`
      );
      console.log("✅ Orders:", resOrders.data);
      console.log("✅ Supplies:", resSupplies.data);
      setOrders(resOrders.data);
      setSupplies(resSupplies.data);
    } catch (err) {
      console.error("❌ Error fetching orders or supplies:", err.message);
      if (err.response) {
        console.log("📦 Error response data:", err.response.data);
        console.log("📡 Status:", err.response.status);
      }
      setSnackbar({
        open: true,
        message: "Gabim gjatë marrjes së porosive ose furnizimeve për këtë turn.",
        severity: "error",
      });
    }
  };

  const closeTurn = async () => {
    try {
      console.log("🔐 Attempting to close turn for user:", user);
      const response = await axios.post(
        "http://localhost:5000/close-turn",
        { userId: user },
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );
      console.log("✅ Backend response:", response.data);
      setSnackbar({
        open: true,
        message: "Turn closed successfully.",
        severity: "success",
      });

      setTurnData(null);
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");

      fetchAllTurns(); // Refresh all turns
      navigate("/");
      window.location.reload();
    } catch (error) {
      console.error("❌ Failed to close turn:", error.message);
      if (error.response) {
        console.log("📦 Error response data:", error.response.data);
        console.log("📡 Status:", error.response.status);
      } else {
        console.log("⚠️ No response from backend");
      }

      let errorMessage = "Gabim gjatë mbylljes së turnit.";

      if (error.response?.status === 404) {
        errorMessage = "Nuk u gjet asnjë turn aktiv për të mbyllur.";
      } else if (error.response?.status === 400) {
        errorMessage = "Kërkesa nuk përmban userId.";
      }

      setSnackbar({
        open: true,
        message: errorMessage,
        severity: "error",
      });
    }
  };

  useEffect(() => {
    if (!user) {
      console.warn("⚠️ Nuk u gjet ID e përdoruesit në localStorage.");
      setSnackbar({
        open: true,
        message: "Nuk u gjet ID e përdoruesit.",
        severity: "warning",
      });
      setLoading(false);
      return;
    }

    fetchTurnData();
    fetchAllTurns();
  }, []);

  useEffect(() => {
    if (turnData) {
      fetchOrdersAndSupplies();
    }
  }, [turnData]);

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
        <Container sx={{ display: "flex", gap: 2, mt: 3, mb: 5, ml: 2, mr: 2 }}>
          <Box sx={{ flex: "1 1 25%", minWidth: 350 }}>
            <Card sx={{ maxWidth: 500, mt: 2, ml: 3 }}>
              <CardContent>
                <Typography color="black">
                  <strong>User ID:</strong> {turnData.UserID}
                </Typography>
                <Typography color="black">
                  <strong>Store ID:</strong> {turnData.StoreID}
                </Typography>
                <Typography color="black">
                  <strong>Opened At:</strong>{" "}
                  {new Date(turnData.OpenedAt).toLocaleString()}
                </Typography>
                <Typography color="black">
                  <strong>Xhiro EUR:</strong> {turnData.Balance} €
                </Typography>
                <Typography color="black">
                  <strong>Xhiro ALL:</strong> {turnData.ALL_Balance} ALL
                </Typography>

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
          </Box>

          <Box sx={{ flex: "1 1 35%", minWidth: 350 }}>
            <Typography variant="h6" sx={{ ml: 3, mb: 2, color: "black" }}>
              Sales (Shitje)
            </Typography>
            {orders.map((order, index) => (
              <Card
                key={index}
                sx={{
                  maxWidth: 600,
                  mb: 2,
                  ml: 3,
                  borderLeft: "6px solid green",
                }}
              >
                <CardContent>
                  <Typography color="black">
                    <strong>Total:</strong> {order.AmountPaid} {order.Currency}
                  </Typography>
                  <Typography sx={{ mt: 1 }} color="black">
                    <strong>Products:</strong>
                  </Typography>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {order.Products && order.Products.length > 0 ? (
                      order.Products.map((productName, i) => (
                        <li key={i}>
                          <Typography color="black">{productName}</Typography>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Typography color="text.secondary">
                          No products
                        </Typography>
                      </li>
                    )}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </Box>

          <Box sx={{ flex: "1 1 35%", minWidth: 350 }}>
            <Typography variant="h6" sx={{ ml: 3, mb: 2, color: "black" }}>
              Purchases (Blerje)
            </Typography>
            {supplies.map((supply, index) => (
              <Card
                key={index}
                sx={{
                  maxWidth: 600,
                  mb: 2,
                  ml: 3,
                  borderLeft: "6px solid red",
                }}
              >
                <CardContent>
                  <Typography color="black">
                    <strong>Total:</strong> {supply.SupplyValue} {supply.SupplyCurrency}
                  </Typography>
                  <Typography sx={{ mt: 1 }} color="black">
                    <strong>Products:</strong>
                  </Typography>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {supply.Products && supply.Products.length > 0 ? (
                      supply.Products.map((Name, i) => (
                        <li key={i}>
                          <Typography color="black">{Name}</Typography>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Typography color="text.secondary">
                          No products found
                        </Typography>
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
              <Typography>
                <strong>ALL Balance:</strong> {turn.ALL_Balance}
              </Typography>
              <Typography>
                <strong>EUR Balance:</strong> {turn.Balance}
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
