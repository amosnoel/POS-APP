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

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const [addUserDialogOpen, setAddUserDialogOpen] = useState(false);
  const [stores, setStores] = useState([]);
  const [newUser, setNewUser] = useState({
    name: "",
    phone: "",
    email: "",
    role: "",
    password: "",
    StoreID: "",
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success", // 'success' | 'error' | 'warning' | 'info'
  });
  const [selectedUser, setSelectedUser] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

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

  const handleAddUser = async () => {
    try {
      const res = await axios.post("http://127.0.0.1:5000/users", newUser);

      setSnackbar({
        open: true,
        message: "User added successfully!",
        severity: "success",
      });

      setAddUserDialogOpen(false);
      setNewUser({
        name: "",
        phone: "",
        email: "",
        role: "",
        password: "",
        StoreID: "",
      });
    } catch (error) {
      console.error(error);
      setSnackbar({
        open: true,
        message: "Error adding user. Please try again.",
        severity: "error",
      });
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!userId) return;

    try {
      await axios.delete(`http://localhost:5000/users/${userId}`);
      setSnackbar({
        severity: "success",
        message: "User deleted successfully!",
        open: true,
      });
      setUsers((prevUsers) => prevUsers.filter((user) => user.ID !== userId));
    } catch (error) {
      setAlert({
        severity: "danger",
        message: "Error deleting user!",
        open: true,
      });
    } finally {
      setIsConfirmOpen(false);
      setSelectedUser(null);
    }
  };

  const confirmDelete = (id) => {
    setSelectedUser(id);
    setIsConfirmOpen(true);
  };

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
          Përdoruesit
        </Typography>

        <Button
          variant="contained"
          color="secondary"
          endIcon={<Add />}
          //   onClick={handleCreate}
          onClick={() => setAddUserDialogOpen(true)}
          sx={{ ml: "auto" }}
        >
          Shto
        </Button>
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
                <TableCell>Emri</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Dyqani</TableCell>
                <TableCell>Vendndodhja</TableCell>
                <TableCell>Roli</TableCell>
                <TableCell></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((user, index) => (
                <TableRow key={index}>
                  <TableCell>{user.Name}</TableCell>
                  <TableCell>{user.Email}</TableCell>
                  <TableCell>{user.StoreName}</TableCell>
                  <TableCell>{user.Location}</TableCell>
                  <TableCell>{user.Role}</TableCell>
                  <TableCell>
                    <IconButton
                      key={user.id}
                      size="small"
                      color="error"
                      sx={{ ml: 3 }}
                      onClick={() => confirmDelete(user.ID)}
                    >
                      <Delete />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Dialog
        open={addUserDialogOpen}
        onClose={() => setAddUserDialogOpen(false)}
      >
        <DialogTitle>Shto Përdorues të Ri</DialogTitle>
        <DialogContent>
          <TextField
            label="Emri i Plotë"
            fullWidth
            margin="dense"
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
          />
          <TextField
            label="Telefoni"
            fullWidth
            margin="dense"
            value={newUser.phone}
            onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
          />
          <TextField
            label="Email"
            type="email"
            fullWidth
            margin="dense"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
          />
          <TextField
            label="Fjalëkalimi"
            type="password"
            fullWidth
            margin="dense"
            value={newUser.password}
            onChange={(e) =>
              setNewUser({ ...newUser, password: e.target.value })
            }
          />
          <TextField
            label="Roli"
            select
            fullWidth
            margin="dense"
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
          >
            <MenuItem value="Admin">Admin</MenuItem>
            <MenuItem value="Agjent">User</MenuItem>
          </TextField>
          <TextField
            label="Zgjedh Dyqanin"
            select
            fullWidth
            margin="dense"
            value={newUser.StoreID}
            onChange={(e) =>
              setNewUser({ ...newUser, StoreID: e.target.value })
            }
          >
            {stores.map((store) => (
              <MenuItem key={store.StoreID} value={store.StoreID}>
                {store.StoreName}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddUserDialogOpen(false)}>Anulo</Button>
          <Button onClick={handleAddUser} variant="contained" color="success">
            Shto
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={isConfirmOpen} onClose={() => setIsConfirmOpen(false)}>
        <DialogTitle>Konfirmo Fshirjen</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Dëshironi të fshini këtë përdorues?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsConfirmOpen(false)}>JO</Button>
          <Button color="error" onClick={() => handleDeleteUser(selectedUser)}>
            PO
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
