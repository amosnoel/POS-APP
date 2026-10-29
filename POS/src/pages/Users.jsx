import { useState, useEffect } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Table, TableHead, TableRow, TableCell, TableBody,
  Button, IconButton, TableContainer, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, DialogContentText, Snackbar, Alert,
  Card, CardContent, Chip, Box,
} from "@mui/material";
import { Add, Delete } from "@mui/icons-material";
import { getUsers, getStores, addUser, deleteUser } from "../services/api";
import PageHeader from "../components/PageHeader";

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", username: "", phone: "", email: "", role: "", password: "", StoreID: "" });
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [selectedUser, setSelectedUser] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    Promise.all([getUsers(), getStores()])
      .then(([u, s]) => { setUsers(u); setStores(s); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleAddUser = useSubmitLock(async () => {
    try {
      const created = await addUser(newUser);
      setUsers((prev) => [
        ...prev,
        { ...created, StoreName: stores.find((s) => s.StoreID === created.StoreID)?.StoreName },
      ]);
      setSnackbar({ open: true, message: "Përdoruesi u shtua!", severity: "success" });
      setAddOpen(false);
      setNewUser({ name: "", username: "", phone: "", email: "", role: "", password: "", StoreID: "" });
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë shtimit.", severity: "error" });
    }
  });

  const handleDeleteUser = useSubmitLock(async (userId) => {
    try {
      await deleteUser(userId);
      setUsers((prev) => prev.filter((u) => u.ID !== userId));
      setSnackbar({ open: true, message: "Përdoruesi u fshi!", severity: "success" });
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë fshirjes.", severity: "error" });
    } finally {
      setConfirmOpen(false);
      setSelectedUser(null);
    }
  });

  const ROLE_COLOR = { admin: "primary", Admin: "primary", Agjent: "secondary" };

  return (
    <Box>
      <PageHeader title="Përdoruesit" subtitle={`${users.length} përdorues gjithsej`}>
        <Button variant="contained" startIcon={<Add />} onClick={() => setAddOpen(true)}>
          Shto
        </Button>
      </PageHeader>

      <Card>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Emri</TableCell>
                    <TableCell>Emri i Përdoruesit</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Dyqani</TableCell>
                    <TableCell>Vendndodhja</TableCell>
                    <TableCell>Roli</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.ID}>
                      <TableCell sx={{ fontWeight: 500 }}>{user.Name}</TableCell>
                      <TableCell sx={{ fontFamily: "monospace", color: "text.secondary" }}>{user.Username || "—"}</TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{user.Email || "—"}</TableCell>
                      <TableCell>{user.StoreName || "—"}</TableCell>
                      <TableCell sx={{ color: "text.secondary" }}>{user.Location || "—"}</TableCell>
                      <TableCell>
                        <Chip
                          label={user.Role}
                          size="small"
                          color={ROLE_COLOR[user.Role] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => { setSelectedUser(user.ID); setConfirmOpen(true); }}
                        >
                          <Delete fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                  {users.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                        Nuk u gjet asnjë përdorues.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Add User Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Përdorues të Ri</DialogTitle>
        <DialogContent>
          <TextField label="Emri i Plotë" fullWidth margin="dense" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
          <TextField label="Emri i Përdoruesit (Username)" fullWidth margin="dense" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} inputProps={{ style: { fontFamily: "monospace" } }} />
          <TextField label="Telefoni" fullWidth margin="dense" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} />
          <TextField label="Email" type="email" fullWidth margin="dense" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
          <TextField label="Fjalëkalimi" type="password" fullWidth margin="dense" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          <TextField label="Roli" select fullWidth margin="dense" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
            <MenuItem value="Admin">Admin</MenuItem>
            <MenuItem value="Agjent">Agjent</MenuItem>
          </TextField>
          <TextField label="Dyqani" select fullWidth margin="dense" value={newUser.StoreID} onChange={(e) => setNewUser({ ...newUser, StoreID: e.target.value })}>
            {stores.map((s) => (
              <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddOpen(false)} color="inherit">Anulo</Button>
          <Button onClick={handleAddUser} variant="contained">Shto</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Konfirmo Fshirjen</DialogTitle>
        <DialogContent>
          <DialogContentText>Dëshironi të fshini këtë përdorues?</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmOpen(false)} color="inherit">Jo</Button>
          <Button color="error" variant="contained" onClick={() => handleDeleteUser(selectedUser)}>Po, Fshi</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
