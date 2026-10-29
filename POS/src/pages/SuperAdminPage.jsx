import { useState, useEffect } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Box, Card, CardContent, Typography, Button, IconButton, Chip,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer,
  Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
  TextField, MenuItem, CircularProgress, Snackbar, Alert, Collapse,
} from "@mui/material";
import {
  Add, Delete, ExpandMore, ExpandLess, AccountTree, Store, People,
} from "@mui/icons-material";
import {
  getChains, addChain, deleteChain,
  getBusinesses, addBusiness, deleteBusiness,
  getBusinessStores, getBusinessUsers,
  addStore, addUser,
} from "../services/api";
import PageHeader from "../components/PageHeader";

function Section({ title, icon, children }) {
  return (
    <Card sx={{ mb: 3 }}>
      <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", gap: 1 }}>
        {icon}
        <Typography fontWeight={700} fontSize={16}>{title}</Typography>
      </Box>
      <CardContent sx={{ p: 0 }}>{children}</CardContent>
    </Card>
  );
}

function BusinessRow({ business, chains, onDelete, snack }) {
  const [expanded, setExpanded] = useState(false);
  const [stores, setStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Add store dialog
  const [addStoreOpen, setAddStoreOpen] = useState(false);
  const [newStore, setNewStore] = useState({ storeName: "", location: "" });

  // Add user dialog
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", phone: "", email: "", role: "admin", password: "", StoreID: "" });

  const chainName = chains.find((c) => c.ChainID === business.ChainID)?.ChainName ?? "—";

  const loadDetail = async () => {
    if (expanded) { setExpanded(false); return; }
    setLoadingDetail(true);
    try {
      const [s, u] = await Promise.all([
        getBusinessStores(business.BusinessID),
        getBusinessUsers(business.BusinessID),
      ]);
      setStores(s);
      setUsers(u);
      setExpanded(true);
    } catch (err) {
      snack("error", err.message || "Gabim gjatë ngarkimit.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAddStore = useSubmitLock(async () => {
    try {
      const created = await addStore({ storeName: newStore.storeName, location: newStore.location, businessId: business.BusinessID });
      setStores((p) => [...p, created]);
      snack("success", "Dyqan i shtuar!");
      setAddStoreOpen(false);
      setNewStore({ storeName: "", location: "" });
    } catch (err) {
      snack("error", err.message || "Gabim.");
    }
  });

  const handleAddUser = useSubmitLock(async () => {
    try {
      const created = await addUser({ ...newUser, businessId: business.BusinessID });
      setUsers((p) => [...p, created]);
      snack("success", "Përdorues i shtuar!");
      setAddUserOpen(false);
      setNewUser({ name: "", phone: "", email: "", role: "admin", password: "", StoreID: "" });
    } catch (err) {
      snack("error", err.message || "Gabim.");
    }
  });

  return (
    <>
      <TableRow hover sx={{ cursor: "pointer" }} onClick={loadDetail}>
        <TableCell>#{business.BusinessID}</TableCell>
        <TableCell sx={{ fontWeight: 600 }}>{business.BusinessName}</TableCell>
        <TableCell>
          {business.ChainID ? (
            <Chip label={chainName} size="small" color="primary" variant="outlined" />
          ) : (
            <Typography variant="caption" color="text.secondary">Vetëm</Typography>
          )}
        </TableCell>
        <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
          {business.CreatedAt ? new Date(business.CreatedAt).toLocaleDateString("en-GB") : "—"}
        </TableCell>
        <TableCell align="right">
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1 }}>
            {loadingDetail && <CircularProgress size={16} />}
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); onDelete(business.BusinessID); }}>
              <Delete fontSize="small" color="error" />
            </IconButton>
            <IconButton size="small">{expanded ? <ExpandLess /> : <ExpandMore />}</IconButton>
          </Box>
        </TableCell>
      </TableRow>

      {expanded && (
        <TableRow>
          <TableCell colSpan={5} sx={{ p: 0, bgcolor: "background.default" }}>
            <Box sx={{ p: 2 }}>
              {/* Stores */}
              <Box sx={{ mb: 2 }}>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Store fontSize="small" color="primary" />
                    <Typography fontWeight={600} fontSize={14}>Dyqanet ({stores.length})</Typography>
                  </Box>
                  <Button size="small" startIcon={<Add />} onClick={(e) => { e.stopPropagation(); setAddStoreOpen(true); }}>
                    Shto dyqan
                  </Button>
                </Box>
                {stores.length === 0 ? (
                  <Typography variant="caption" color="text.secondary">Nuk ka dyqane.</Typography>
                ) : (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {stores.map((s) => (
                      <Chip key={s.StoreID} label={`${s.StoreName} — ${s.Location || "—"}`} size="small" />
                    ))}
                  </Box>
                )}
              </Box>

              {/* Users */}
              <Box>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <People fontSize="small" color="secondary" />
                    <Typography fontWeight={600} fontSize={14}>Përdoruesit ({users.length})</Typography>
                  </Box>
                  <Button size="small" startIcon={<Add />} onClick={(e) => { e.stopPropagation(); setAddUserOpen(true); }}>
                    Shto përdorues
                  </Button>
                </Box>
                {users.length === 0 ? (
                  <Typography variant="caption" color="text.secondary">Nuk ka përdorues.</Typography>
                ) : (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {users.map((u) => (
                      <Chip key={u.ID} label={`${u.Name} (${u.Role})`} size="small" color={u.Role?.toLowerCase() === "admin" ? "primary" : "default"} />
                    ))}
                  </Box>
                )}
              </Box>
            </Box>
          </TableCell>
        </TableRow>
      )}

      {/* Add store dialog */}
      <Dialog open={addStoreOpen} onClose={() => setAddStoreOpen(false)} fullWidth maxWidth="xs" onClick={(e) => e.stopPropagation()}>
        <DialogTitle>Shto dyqan — {business.BusinessName}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          <TextField label="Emri i dyqanit" fullWidth value={newStore.storeName} onChange={(e) => setNewStore((p) => ({ ...p, storeName: e.target.value }))} />
          <TextField label="Vendndodhja" fullWidth value={newStore.location} onChange={(e) => setNewStore((p) => ({ ...p, location: e.target.value }))} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddStoreOpen(false)}>Anulo</Button>
          <Button variant="contained" onClick={handleAddStore} disabled={!newStore.storeName}>Shto</Button>
        </DialogActions>
      </Dialog>

      {/* Add user dialog */}
      <Dialog open={addUserOpen} onClose={() => setAddUserOpen(false)} fullWidth maxWidth="xs" onClick={(e) => e.stopPropagation()}>
        <DialogTitle>Shto përdorues — {business.BusinessName}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          <TextField label="Emri" fullWidth value={newUser.name} onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))} />
          <TextField label="Telefoni" fullWidth value={newUser.phone} onChange={(e) => setNewUser((p) => ({ ...p, phone: e.target.value }))} />
          <TextField label="Email" fullWidth value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} />
          <TextField
            label="Roli"
            select
            fullWidth
            value={newUser.role}
            onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}
          >
            <MenuItem value="admin">Admin</MenuItem>
            <MenuItem value="Agjent">Agjent</MenuItem>
          </TextField>
          <TextField
            label="Dyqani (opsional)"
            select
            fullWidth
            value={newUser.StoreID}
            onChange={(e) => setNewUser((p) => ({ ...p, StoreID: e.target.value }))}
          >
            <MenuItem value="">— Asnjë —</MenuItem>
            {stores.map((s) => (
              <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>
            ))}
          </TextField>
          <TextField label="Fjalëkalimi" fullWidth value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddUserOpen(false)}>Anulo</Button>
          <Button variant="contained" onClick={handleAddUser} disabled={!newUser.name || !newUser.password}>Shto</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default function SuperAdminPage() {
  const [chains, setChains] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  // Chain dialogs
  const [addChainOpen, setAddChainOpen] = useState(false);
  const [newChainName, setNewChainName] = useState("");
  const [deleteChainTarget, setDeleteChainTarget] = useState(null);

  // Business dialogs
  const [addBizOpen, setAddBizOpen] = useState(false);
  const [newBiz, setNewBiz] = useState({ businessName: "", chainId: "" });
  const [deleteBizTarget, setDeleteBizTarget] = useState(null);

  const snack = (severity, message) => setSnackbar({ open: true, severity, message });

  useEffect(() => {
    Promise.all([getChains(), getBusinesses()])
      .then(([c, b]) => { setChains(c); setBusinesses(b); })
      .catch((e) => snack("error", e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleAddChain = useSubmitLock(async () => {
    try {
      const created = await addChain({ chainName: newChainName });
      setChains((p) => [...p, created]);
      snack("success", "Zinxhir i shtuar!");
      setAddChainOpen(false);
      setNewChainName("");
    } catch (err) {
      snack("error", err.message || "Gabim.");
    }
  });

  const handleDeleteChain = useSubmitLock(async () => {
    try {
      await deleteChain(deleteChainTarget);
      setChains((p) => p.filter((c) => c.ChainID !== deleteChainTarget));
      setBusinesses((p) => p.map((b) => b.ChainID === deleteChainTarget ? { ...b, ChainID: null } : b));
      snack("success", "Zinxhiri u fshi.");
    } catch (err) {
      snack("error", err.message || "Gabim.");
    } finally {
      setDeleteChainTarget(null);
    }
  });

  const handleAddBusiness = useSubmitLock(async () => {
    try {
      const created = await addBusiness({ businessName: newBiz.businessName, chainId: newBiz.chainId || null });
      setBusinesses((p) => [...p, { ...created, chains: chains.find((c) => c.ChainID === created.ChainID) ?? null }]);
      snack("success", "Biznes i shtuar!");
      setAddBizOpen(false);
      setNewBiz({ businessName: "", chainId: "" });
    } catch (err) {
      snack("error", err.message || "Gabim.");
    }
  });

  const handleDeleteBusiness = useSubmitLock(async () => {
    try {
      await deleteBusiness(deleteBizTarget);
      setBusinesses((p) => p.filter((b) => b.BusinessID !== deleteBizTarget));
      snack("success", "Biznesi u fshi.");
    } catch (err) {
      snack("error", err.message || "Gabim.");
    } finally {
      setDeleteBizTarget(null);
    }
  });

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Super Admin"
        subtitle="Menaxho zinxhirët dhe bizneset e platformës"
      />

      {/* ── Chains ── */}
      <Section title="Zinxhirët" icon={<AccountTree color="primary" fontSize="small" />}>
        <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
          <Button size="small" variant="contained" startIcon={<Add />} onClick={() => setAddChainOpen(true)}>
            Shto zinxhir
          </Button>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Emri i zinxhirit</TableCell>
                <TableCell>Bizneset</TableCell>
                <TableCell>Data</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {chains.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                    Nuk ka zinxhirë.
                  </TableCell>
                </TableRow>
              )}
              {chains.map((c) => (
                <TableRow key={c.ChainID} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{c.ChainID}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{c.ChainName}</TableCell>
                  <TableCell>
                    <Chip label={businesses.filter((b) => b.ChainID === c.ChainID).length} size="small" />
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                    {c.CreatedAt ? new Date(c.CreatedAt).toLocaleDateString("en-GB") : "—"}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={() => setDeleteChainTarget(c.ChainID)}>
                      <Delete fontSize="small" color="error" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Section>

      {/* ── Businesses ── */}
      <Section title="Bizneset" icon={<Store color="secondary" fontSize="small" />}>
        <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
          <Button size="small" variant="contained" color="secondary" startIcon={<Add />} onClick={() => setAddBizOpen(true)}>
            Shto biznes
          </Button>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Emri i biznesit</TableCell>
                <TableCell>Zinxhiri</TableCell>
                <TableCell>Data</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {businesses.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                    Nuk ka biznese.
                  </TableCell>
                </TableRow>
              )}
              {businesses.map((b) => (
                <BusinessRow
                  key={b.BusinessID}
                  business={b}
                  chains={chains}
                  onDelete={(id) => setDeleteBizTarget(id)}
                  snack={snack}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Section>

      {/* ── Add chain dialog ── */}
      <Dialog open={addChainOpen} onClose={() => setAddChainOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Shto zinxhir të ri</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <TextField
            label="Emri i zinxhirit (p.sh. 3V Fejzo)"
            fullWidth
            value={newChainName}
            onChange={(e) => setNewChainName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && newChainName && handleAddChain()}
            autoFocus
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setAddChainOpen(false); setNewChainName(""); }}>Anulo</Button>
          <Button variant="contained" onClick={handleAddChain} disabled={!newChainName.trim()}>Shto</Button>
        </DialogActions>
      </Dialog>

      {/* ── Delete chain confirm ── */}
      <Dialog open={!!deleteChainTarget} onClose={() => setDeleteChainTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Fshi zinxhirin</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Jeni i sigurt? Bizneset brenda zinxhirit nuk fshihen por lidha e tyre me zinxhirin do hiqet.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteChainTarget(null)}>Jo</Button>
          <Button variant="contained" color="error" onClick={handleDeleteChain}>Fshi</Button>
        </DialogActions>
      </Dialog>

      {/* ── Add business dialog ── */}
      <Dialog open={addBizOpen} onClose={() => setAddBizOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Shto biznes të ri</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          <TextField
            label="Emri i biznesit"
            fullWidth
            value={newBiz.businessName}
            onChange={(e) => setNewBiz((p) => ({ ...p, businessName: e.target.value }))}
            autoFocus
          />
          <TextField
            label="Zinxhiri (opsional)"
            select
            fullWidth
            value={newBiz.chainId}
            onChange={(e) => setNewBiz((p) => ({ ...p, chainId: e.target.value }))}
          >
            <MenuItem value="">— Biznes i pavarur —</MenuItem>
            {chains.map((c) => (
              <MenuItem key={c.ChainID} value={c.ChainID}>{c.ChainName}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setAddBizOpen(false); setNewBiz({ businessName: "", chainId: "" }); }}>Anulo</Button>
          <Button variant="contained" color="secondary" onClick={handleAddBusiness} disabled={!newBiz.businessName.trim()}>Shto</Button>
        </DialogActions>
      </Dialog>

      {/* ── Delete business confirm ── */}
      <Dialog open={!!deleteBizTarget} onClose={() => setDeleteBizTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Fshi biznesin</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Jeni i sigurt? Të gjitha dyqanet dhe përdoruesit e lidhur me këtë biznes do humbasin lidhjen.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteBizTarget(null)}>Jo</Button>
          <Button variant="contained" color="error" onClick={handleDeleteBusiness}>Fshi</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar((p) => ({ ...p, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
