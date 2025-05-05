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
} from "@mui/material";
import axios from "axios";

const TurnPage = ({ user }) => {
  const [turnData, setTurnData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const user = localStorage.getItem("ID")
  const fetchTurnData = async () => {
    try {
      const res = await axios.get(`http://localhost:5000/current-turn?userId=${user}`);
      setTurnData(res.data.turn);
    } catch (error) {
      console.error("Failed to fetch turn:", error);
    } finally {
      setLoading(false);
    }
  };

  const closeTurn = async () => {
    try {
      await axios.post(`http://localhost:5000/close-turn`, { userId: user });
      setSnackbar({ open: true, message: "Turn closed successfully.", severity: "success" });
      setTurnData(null);
    } catch (error) {
      console.error("Failed to close turn:", error);
      setSnackbar({ open: true, message: "Error closing turn.", severity: "error" });
    }
  };

  useEffect(() => {
    fetchTurnData();
  }, []);

  if (loading) return <CircularProgress />;

  return (
    <Box m={4}>
      <Typography variant="h4" gutterBottom>
        Current Turn
      </Typography>

      {turnData ? (
        <Card sx={{ maxWidth: 500, mt: 2 }}>
          <CardContent>
            <Typography><strong>User:</strong> {user.Name}</Typography>
            <Typography><strong>Store:</strong> {user.StoreID}</Typography>
            <Typography><strong>Opened At:</strong> {new Date(turnData.OpenedAt).toLocaleString()}</Typography>

            <Button variant="contained" color="error" onClick={closeTurn} sx={{ mt: 2 }}>
              Close Turn
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Typography>No active turn found.</Typography>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TurnPage;
