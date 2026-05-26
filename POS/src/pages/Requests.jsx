import { useState, useEffect } from "react";
import { fmtDate } from "../lib/date";
import {
  Table, TableHead, TableRow, TableCell, TableBody, IconButton,
  TableContainer, CircularProgress, Button, Snackbar, Alert,
  Chip, Box, Card, CardContent,
} from "@mui/material";
import { Block, CheckCircle } from "@mui/icons-material";
import { getRequests, getProducts, getUsers, updateRequest } from "../services/api";
import PageHeader from "../components/PageHeader";

const STATUS_COLOR = { Approved: "success", Rejected: "error", Pending: "warning" };

export default function Requests() {
  const [requests, setRequests] = useState([]);
  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  useEffect(() => {
    Promise.all([getRequests(), getProducts(), getUsers()])
      .then(([r, p, u]) => { setRequests(r); setProducts(p); setUsers(u); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleAction = async (id, status) => {
    try {
      await updateRequest(id, status);
      setRequests((prev) => prev.map((r) => r.RequestID === id ? { ...r, Status: status } : r));
      setSnackbar({ open: true, message: `Kërkesa u ${status === "Approved" ? "aprovua" : "refuzua"}!`, severity: "success" });
    } catch (err) {
      setSnackbar({ open: true, message: err.message || "Gabim gjatë përditësimit.", severity: "error" });
    }
  };

  const userName = (id) => users.find((u) => u.ID === id)?.Name ?? "—";
  const productName = (id) => products.find((p) => p.ID === id)?.Name ?? "—";

  return (
    <Box>
      <PageHeader title="Kërkesat" subtitle="Kërkesat për ndërrimin e produkteve" />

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
                    <TableCell>NR</TableCell>
                    <TableCell>Eprori</TableCell>
                    <TableCell>Përdoruesi</TableCell>
                    <TableCell>Produkti 1</TableCell>
                    <TableCell>Produkti 2</TableCell>
                    <TableCell>Statusi</TableCell>
                    <TableCell>Data</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.RequestID}>
                      <TableCell sx={{ color: "text.secondary" }}>#{req.RequestID}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{userName(req.AdminID)}</TableCell>
                      <TableCell>{userName(req.UserID)}</TableCell>
                      <TableCell>{productName(req.Product1ID)}</TableCell>
                      <TableCell>{productName(req.Product2ID)}</TableCell>
                      <TableCell>
                        <Chip
                          label={req.Status}
                          size="small"
                          color={STATUS_COLOR[req.Status] ?? "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>
                        {req.RequestDate ? fmtDate(req.RequestDate) : "—"}
                      </TableCell>
                      <TableCell align="right">
                        {req.Status === "Pending" && (
                          <Box sx={{ display: "flex", gap: 1 }}>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              startIcon={<Block fontSize="small" />}
                              onClick={() => handleAction(req.RequestID, "Rejected")}
                            >
                              Refuzo
                            </Button>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              startIcon={<CheckCircle fontSize="small" />}
                              onClick={() => handleAction(req.RequestID, "Approved")}
                            >
                              Aprovo
                            </Button>
                          </Box>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {requests.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 4, color: "text.secondary" }}>
                        Nuk ka kërkesa.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
