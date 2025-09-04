import { useState, useEffect } from "react";
import {
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Button,
  Typography,
  IconButton,
  Container,
  Toolbar,
  Tooltip,
  Paper,
  TableContainer,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  DialogContentText,
  Box,
  Card, CardContent, Divider
} from "@mui/material";
import {
  Add,
  ArrowBack,
  Delete as DeleteIcon,
} from "@mui/icons-material";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { LineChart } from '@mui/x-charts/LineChart';


export default function StoresPage() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addStoreDialogOpen, setAddStoreDialogOpen] = useState(false);
  const [newStore, setNewStore] = useState({ storeName: "", location: "" });
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [selectedStore, setSelectedStore] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await axios.get("http://127.0.0.1:5000/stores");
        setStores(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleExcelDownload = async (storeId, reportType) => {
    try {
      const res = await axios.get(
        `http://127.0.0.1:5000/download/${reportType}/${storeId}`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${reportType}_${storeId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Download failed:", error);
    }
  };

  const handleAddStore = async () => {
    try {
      await axios.post("http://127.0.0.1:5000/stores", {
        StoreName: newStore.storeName,
        Location: newStore.location,
      });
      setSnackbar({ open: true, message: "Dyqan i shtuar!", severity: "success" });
      setAddStoreDialogOpen(false);
      setStores((prev) => [...prev, { ...newStore, StoreID: prev.length + 1, Balance: 0, ALL_Balance: 0 }]);
      setNewStore({ storeName: "", location: "" });
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim gjatë shtimit.", severity: "error" });
    }
  };

  const confirmDelete = (id) => {
    setSelectedStore(id);
    setIsConfirmOpen(true);
  };

  const [dailySales, setDailySales] = useState([]);
const [weeklySales, setWeeklySales] = useState([]);

useEffect(() => {
  const fetchSales = async () => {
    try {
      const daily = await axios.get("http://127.0.0.1:5000/sales_turns/daily");
      const weekly = await axios.get("http://127.0.0.1:5000/sales_turns/weekly");
      setDailySales(daily.data);
      setWeeklySales(weekly.data);
    } catch (err) {
      console.error(err);
    }
  };
  fetchSales();
}, []);


  const handleDeleteStore = async (id) => {
    try {
      await axios.delete(`http://127.0.0.1:5000/stores/${id}`);
      setStores((prev) => prev.filter((s) => s.StoreID !== id));
      setSnackbar({ open: true, message: "Dyqan u fshi.", severity: "success" });
    } catch {
      setSnackbar({ open: true, message: "Gabim gjatë fshirjes.", severity: "error" });
    } finally {
      setIsConfirmOpen(false);
      setSelectedStore(null);
    }
  };

  return (
    <Container maxWidth={false} disableGutters sx={{ display: "flex", flexDirection: "column" }}>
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
          startIcon={<Add />}
          sx={{ ml: "auto" }}
          onClick={() => setAddStoreDialogOpen(true)}
        >
          Shto
        </Button>
      </Toolbar>

      {loading ? (
        <CircularProgress />
      ) : (
        <TableContainer component={Paper} sx={{ width: "100%", maxWidth: 1000, mx: "auto" }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>NR</TableCell>
                <TableCell>Emri</TableCell>
                <TableCell>Vendndodhja</TableCell>
                <TableCell>Balanca EUR</TableCell>
                <TableCell>Balanca ALL</TableCell>
                <TableCell>Shkarko Excel</TableCell>
                <TableCell>Veprime</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {stores.map((store) => (
                <TableRow key={store.StoreID}>
                  <TableCell>{store.StoreID}</TableCell>
                  <TableCell>{store.StoreName}</TableCell>
                  <TableCell>{store.Location}</TableCell>
                  <TableCell>{store.Balance}</TableCell>
                  <TableCell>{store.ALL_Balance}</TableCell>
                  <TableCell>
                    <TextField
                      select
                      variant="standard"
                      size="small"
                      fullWidth
                      label="Zgjidh..."
                      onChange={(e) => handleExcelDownload(store.StoreID, e.target.value)}
                    >
                      <MenuItem value="paid_orders">Porositë e Paguar</MenuItem>
                      <MenuItem value="paid_supplies">Furnizimet e Paguar</MenuItem>
                      <MenuItem value="balance">Balanca</MenuItem>
                    </TextField>
                  </TableCell>
                  <TableCell>
                    <IconButton color="error" onClick={() => confirmDelete(store.StoreID)}>
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Add Store Dialog */}
      <Dialog open={addStoreDialogOpen} onClose={() => setAddStoreDialogOpen(false)}>
        <DialogTitle>Shto Dyqan të Ri</DialogTitle>
        <DialogContent>
          <TextField
            label="Emri i dyqanit"
            fullWidth
            margin="dense"
            value={newStore.storeName}
            onChange={(e) => setNewStore({ ...newStore, storeName: e.target.value })}
          />
          <TextField
            label="Vendndodhja"
            fullWidth
            margin="dense"
            value={newStore.location}
            onChange={(e) => setNewStore({ ...newStore, location: e.target.value })}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddStoreDialogOpen(false)}>Anulo</Button>
          <Button onClick={handleAddStore} variant="contained" color="success">
            Shto
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={isConfirmOpen} onClose={() => setIsConfirmOpen(false)}>
        <DialogTitle>Konfirmo Fshirjen</DialogTitle>
        <DialogContent>
          <DialogContentText>
            A jeni i sigurt që doni të fshini këtë dyqan?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsConfirmOpen(false)}>Jo</Button>
          <Button color="error" onClick={() => handleDeleteStore(selectedStore)}>
            Po, Fshi
          </Button>
        </DialogActions>
      </Dialog>
    <Box sx={{ width: "100%", mt: 4, display: "grid", gap: 3 }}>
      <Typography variant="h5" fontWeight="bold" gutterBottom color="dark.dark" align="center">
        Shitjet Ditore
      </Typography>

      {/* EUR Chart */}
      <Card sx={{ borderRadius: 3, boxShadow: 4, margin: 5 }}>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom color="primary">
            EUR
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <LineChart
            xAxis={[
              {
                dataKey: "day",
                scaleType: "band",
                label: "Data",
                tickPlacement: "middle",
              },
            ]}
            series={[
              { dataKey: "total_eur", label: "Shitje EUR", color: "#1976d2" },
            ]}
            dataset={dailySales}
            height={250}
            margin={{ top: 20, right: 20, bottom: 40, left: 50 }}
            sx={{ ".MuiLineElement-root": { strokeWidth: 2.5 } }}
          />
        </CardContent>
      </Card>

      {/* ALL Chart */}
      <Card sx={{ borderRadius: 3, boxShadow: 4, margin: 5 }}>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom color="success.main">
            ALL
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <LineChart
            xAxis={[
              {
                dataKey: "day",
                scaleType: "band",
                label: "Data",
                tickPlacement: "middle",
              },
            ]}
            series={[
              { dataKey: "total_all", label: "Shitje ALL", color: "#2e7d32" },
            ]}
            dataset={dailySales}
            height={250}
            margin={{ top: 20, right: 20, bottom: 40, left: 50 }}
            sx={{ ".MuiLineElement-root": { strokeWidth: 2.5 } }}
          />
        </CardContent>
      </Card>
    </Box>


    </Container>
  );
}
