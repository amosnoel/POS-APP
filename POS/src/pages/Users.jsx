import { useState, useEffect } from "react";
import {
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Button,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
  Breadcrumbs,
  Link,
  CircularProgress,
  Stack,
  IconButton,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import axios from "axios";
// import AddUserModal from "../components/AddUsersModa";

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [alert, setAlert] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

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

  const handleOpenConfirm = (userId) => {
    setSelectedUser(userId);
    setIsConfirmOpen(true);
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;

    try {
      await axios.delete(`http://localhost:5000/users/${selectedUser}`);
      setAlert({ type: "success", message: "User deleted successfully!" });
      setUsers((prevUsers) => prevUsers.filter((user) => user.ID !== selectedUser));
    } catch (error) {
      setAlert({ type: "error", message: "Error deleting user!" });
    } finally {
      setIsConfirmOpen(false);
      setSelectedUser(null);
    }
  };

  const columns = [
    { key: "Name", label: "Emri i Përdoruesit" },
    { key: "Email", label: "Email" },
    { key: "StoreName", label: "Dyqani" },
    { key: "Location", label: "Vendndodhja" },
    { key: "Role", label: "Roli" },
  ];

  return (
    <>
      <Stack direction="column" spacing={2} mb={4}>
        <Breadcrumbs aria-label="breadcrumb">
          <Link underline="hover" color="inherit" href="/">
            Kreu
          </Link>
          <Typography color="text.primary">Përdoruesit</Typography>
        </Breadcrumbs>

        {alert && <Alert severity={alert.type}>{alert.message}</Alert>}

        <Typography variant="h5" fontWeight="bold">
          Përdoruesit dhe Dyqanet
        </Typography>

        {loading ? (
          <CircularProgress />
        ) : (
          <>
            <Table>
              <TableHead>
                <TableRow>
                  {columns.map((column) => (
                    <TableCell key={column.key}>{column.label}</TableCell>
                  ))}
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.ID}>
                    {columns.map((column) => (
                      <TableCell key={column.key}>{user[column.key] || "N/A"}</TableCell>
                    ))}
                    <TableCell>
                      <IconButton
                        color="error"
                        onClick={() => handleOpenConfirm(user.ID)}
                        aria-label="delete"
                      >
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <Button variant="contained" color="primary" sx={{ mt: 4 }} onClick={() => setIsModalOpen(true)}>
              Shto Përdorues
            </Button>
          </>
        )}
      </Stack>

      <Dialog
        open={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        aria-labelledby="confirm-dialog-title"
      >
        <DialogTitle id="confirm-dialog-title">Confirm Deletion</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete this user?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsConfirmOpen(false)} color="primary">
            Cancel
          </Button>
          <Button onClick={handleDeleteUser} color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* <AddUserModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} /> */}
    
    </>
  );
}