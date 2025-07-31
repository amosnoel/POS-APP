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
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import axios from "axios";
import { Add, ArrowBack, Delete, Padding } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";

export default function StoresPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const [addStoreDialogOpen, setAddStoreDialogOpen] = useState(false);
  const [stores, setStores] = useState([]);
  const [newStore, setNewStore] = useState({
    storeName: '',
    location: '',
    Balance: 0
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: '',
    severity: 'success', // 'success' | 'error' | 'warning' | 'info'
  });
  const [selectedStore, setSelectedStore] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

  
  useEffect(() => {
    const fetchStores = async () => {
      try {
        const res = await axios.get('http://127.0.0.1:5000/stores');
        setStores(res.data); // Assuming res.data is an array of stores like [{ id, name }]
      } catch (err) {
        console.error("Failed to fetch stores", err);
      }
    };
    fetchStores();
  }, []);



  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await axios.get("http://localhost:5000/users");
        setUsers(response.data);
      } catch (error) {
        console.error("Error fetching users:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, []);

  const handleAddStore = async () => {
    try {
      const res = await axios.post('http://127.0.0.1:5000/stores', newStore);
  
      setSnackbar({
        open: true,
        message: 'User added successfully!',
        severity: 'success',
      });
  
      setAddStoreDialogOpen(false);
      setNewStore({
        name: '',
        phone: '',
        email: '',
        role: '',
        password: '',
        StoreID: '',
      });
    } catch (error) {
      console.error(error);
      setSnackbar({
        open: true,
        message: 'Error adding user. Please try again.',
        severity: 'error',
      });
    }
  };

  const handleDeleteStore = async (storeId) => {
    if (!storeId) return;
  
    try {
      await axios.delete(`http://localhost:5000/stores/${storeId}`);
      setSnackbar({ severity: "success", message: "Store deleted successfully!", open: true });
      setStores((prevStores) => prevStores.filter((store) => store.StoreID !== storeId));
    } catch (error) {
      setSnackbar({ severity: "danger", message: "Error deleting user!", open: true });
    } finally {
      setIsConfirmOpen(false);
      setSelectedStore(null);
    }
  };
  
  const confirmDelete = (id) => {
    setSelectedStore(id);
    setIsConfirmOpen(true);
  };

  console.log("SelectedStore:", selectedStore)
  
  
  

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
          Dyqanet
        </Typography>

        <Button
          variant="contained"
          color="secondary"
          endIcon={<Add />}
        //   onClick={handleCreate}
        onClick={() => setAddStoreDialogOpen(true)}

          sx={{ ml: "auto" }}
        >
          Shto
        </Button>
      </Toolbar>
      {loading ? (
        <CircularProgress />
      ) : (
        <TableContainer component={Paper} sx={{ width: "80%", justifySelf:"center", alignSelf: "center" }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>NR</TableCell>
                <TableCell>Emri</TableCell>
                <TableCell>Vendndodhja</TableCell>
                <TableCell>Balanca EUR</TableCell>
                <TableCell>Balanca ALL</TableCell>
                <TableCell></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {stores.map((store, index) => (
                <TableRow key={index}>
                  <TableCell>{store.StoreID}</TableCell>
                  <TableCell>{store.StoreName}</TableCell>
                  <TableCell>{store.Location}</TableCell>
                  <TableCell>{store.Balance}</TableCell>
                  <TableCell>{store.ALL_Balance}</TableCell>
                  <TableCell>
                  <IconButton 
                  key={store.id}
                  size="small"
                  color="error"
                  sx={{ml:3}}
                  onClick={() => confirmDelete(store.StoreID)}
                  >
                    <Delete/>
                  </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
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
                type="location"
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
        <Dialog
          open={isConfirmOpen}
          onClose={() => setIsConfirmOpen(false)}
        >
          <DialogTitle>Konfirmo Fshirjen</DialogTitle>
          <DialogContent>
            <DialogContentText>
                Dëshironi të fshini këtë përdorues?
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setIsConfirmOpen(false)}>JO</Button>
            <Button color="error" onClick={() => handleDeleteStore(selectedStore)}>PO</Button>
          </DialogActions>
        </Dialog>
    </Container>
  );
}
