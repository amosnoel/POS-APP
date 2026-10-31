import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Box, Card, CardContent, Typography, CircularProgress, Chip,
  Button, IconButton, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Snackbar, Alert, Collapse, Tooltip,
} from "@mui/material";
import { CheckCircle, Block, ExpandMore, ExpandLess, Public, Add } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { fmtDateTime } from "../lib/date";
import { getOnlineOrders, acceptOnlineOrder, rejectOnlineOrder } from "../services/api";
import PageHeader from "../components/PageHeader";

const STATUS_META = {
  pending:  { label: "Në pritje", color: "warning" },
  accepted: { label: "Pranuar",   color: "success" },
  rejected: { label: "Refuzuar",  color: "error" },
};

const FILTERS = [
  { value: "all",      label: "Të gjitha" },
  { value: "pending",  label: "Në pritje" },
  { value: "accepted", label: "Pranuar" },
  { value: "rejected", label: "Refuzuar" },
];

function ItemsList({ items }) {
  if (!Array.isArray(items) || items.length === 0) return <Typography variant="body2" color="text.secondary">—</Typography>;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      {items.map((it, i) => (
        <Box key={i} sx={{ display: "flex", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
          <Typography variant="body2">
            {it.name}
            {(it.memory || it.quality || it.color) && (
              <Typography component="span" variant="caption" color="text.secondary">
                {" "}({[it.memory, it.quality, it.color].filter(Boolean).join(" · ")})
              </Typography>
            )}
            {it.quantity > 1 && ` × ${it.quantity}`}
            {it.accessories?.length > 0 && (
              <Typography variant="caption" color="text.secondary" display="block">
                Aksesorë: {it.accessories.map((a) => `${a.name} (${a.price})`).join(", ")}
              </Typography>
            )}
          </Typography>
          <Typography variant="body2" fontWeight={600} color="text.secondary">
            {it.price} {it.currency}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

export default function OnlineOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [expandedId, setExpandedId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [acting, setActing] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const load = () =>
    getOnlineOrders().then(setOrders).catch(console.error).finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const show = (message, severity = "success") => setSnackbar({ open: true, message, severity });

  const handleAccept = useSubmitLock(async (o) => {
    setActing(true);
    try {
      await acceptOnlineOrder(o.ID);
      setOrders((prev) => prev.map((r) => r.ID === o.ID ? { ...r, Status: "accepted" } : r));
      show(`Porosia u pranua!${o.Email ? " Klienti do të marrë konfirmim me email." : ""} Krijoni porosinë reale te Shitjet duke përdorur detajet e klientit.`);
      setTimeout(load, 6000); // pick up the email status the website reports back
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setActing(false);
    }
  });

  const handleReject = useSubmitLock(async () => {
    if (!rejectTarget) return;
    setActing(true);
    try {
      await rejectOnlineOrder(rejectTarget.ID, rejectNote);
      setOrders((prev) => prev.map((r) => r.ID === rejectTarget.ID ? { ...r, Status: "rejected", Notes: rejectNote } : r));
      show(rejectTarget.Email ? "Porosia u refuzua. Klienti do të njoftohet me email." : "Porosia u refuzua.");
      setTimeout(load, 6000);
      setRejectTarget(null);
      setRejectNote("");
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setActing(false);
    }
  });

  const visible = filter === "all" ? orders : orders.filter((o) => o.Status === filter);
  const pendingCount = orders.filter((o) => o.Status === "pending").length;

  if (loading) return <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <PageHeader title="Porositë Online" subtitle="Porosi të bëra nga faqja e internetit">
        <Button variant="contained" startIcon={<Add />} onClick={() => navigate("/orders-create", { state: { online: true } })}>
          Regjistro porosi online
        </Button>
      </PageHeader>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2.5 }}>
        {FILTERS.map((f) => {
          const count = f.value === "all" ? orders.length : orders.filter((o) => o.Status === f.value).length;
          return (
            <Chip
              key={f.value}
              label={`${f.label} (${count})`}
              onClick={() => setFilter(f.value)}
              color={filter === f.value ? (f.value === "all" ? "primary" : STATUS_META[f.value]?.color ?? "primary") : "default"}
              variant={filter === f.value ? "filled" : "outlined"}
              sx={{ cursor: "pointer" }}
            />
          );
        })}
      </Box>

      {pendingCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2.5 }}>
          {pendingCount} porosi online presin shqyrtim.
        </Alert>
      )}

      {visible.length === 0 ? (
        <Card><CardContent sx={{ py: 4, textAlign: "center" }}>
          <Typography color="text.secondary">Nuk ka porosi online.</Typography>
        </CardContent></Card>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
          {visible.map((o) => {
            const meta = STATUS_META[o.Status] ?? STATUS_META.pending;
            const expanded = expandedId === o.ID;
            return (
              <Card key={o.ID}>
                <CardContent sx={{ "&:last-child": { pb: 2 } }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                    <Public fontSize="small" color="disabled" />
                    <Box sx={{ flex: "1 1 200px" }}>
                      <Typography fontWeight={700}>{o.CustomerName}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {[o.Phone, o.Email].filter(Boolean).join(" · ")}
                        {o.StoreName ? ` · ${o.StoreName}` : ""} · {fmtDateTime(o.CreatedAt)}
                      </Typography>
                    </Box>
                    <Typography fontWeight={700} color="success.main">
                      {o.Total} {o.Currency}
                    </Typography>
                    <Chip label={meta.label} size="small" color={meta.color} variant="outlined" />
                    {o.Status !== "pending" && o.Email && (
                      o.StatusEmailAt ? (
                        <Chip label="Email u dërgua" size="small" color="success" variant="outlined" />
                      ) : o.StatusEmailError ? (
                        <Tooltip title={o.StatusEmailError}>
                          <Chip label="Email dështoi" size="small" color="error" variant="outlined" />
                        </Tooltip>
                      ) : (
                        <Chip label="Email po dërgohet…" size="small" variant="outlined" />
                      )
                    )}
                    <IconButton size="small" onClick={() => setExpandedId(expanded ? null : o.ID)}>
                      {expanded ? <ExpandLess /> : <ExpandMore />}
                    </IconButton>
                  </Box>

                  <Collapse in={expanded}>
                    <Box sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
                      <ItemsList items={o.Items} />
                      {o.Notes && (
                        <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                          Shënim: {o.Notes}
                        </Typography>
                      )}
                    </Box>
                  </Collapse>

                  {o.OrderID && (
                    <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1.5 }}>
                      <Button size="small" variant="outlined" onClick={() => navigate(`/order/${o.OrderID}`)}>
                        Shiko porosinë #{o.OrderID}
                      </Button>
                    </Box>
                  )}

                  {o.Status === "pending" && (
                    <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", mt: 1.5 }}>
                      <Button size="small" variant="outlined" color="error" startIcon={<Block fontSize="small" />}
                        disabled={acting} onClick={() => setRejectTarget(o)}>
                        Refuzo
                      </Button>
                      <Button size="small" variant="contained" color="success" startIcon={<CheckCircle fontSize="small" />}
                        disabled={acting} onClick={() => handleAccept(o)}>
                        Prano
                      </Button>
                    </Box>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      {/* Reject dialog */}
      <Dialog open={!!rejectTarget} onClose={() => setRejectTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Refuzo porosinë</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1.5}>
            {rejectTarget?.CustomerName}
          </Typography>
          <TextField
            fullWidth multiline rows={2} label="Arsyeja (opsionale)"
            value={rejectNote} onChange={(e) => setRejectNote(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRejectTarget(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" onClick={handleReject} disabled={acting}>Refuzo</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
