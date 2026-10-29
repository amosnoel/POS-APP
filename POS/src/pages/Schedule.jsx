import { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Box, Card, CardContent, Typography, CircularProgress, Chip,
  Button, IconButton, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, Checkbox, FormControlLabel, Snackbar, Alert,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer, Grid, Divider,
} from "@mui/material";
import { ChevronLeft, ChevronRight, Add, CheckCircle, Block, EventBusy, EventAvailable } from "@mui/icons-material";
import PageHeader from "../components/PageHeader";
import {
  getWorkersWithPattern, getWeeklyPattern, setWeeklyPattern,
  getScheduleOverrides, setScheduleOverride,
  getMyScheduleRequests, getScheduleRequestsForUsers, createScheduleRequest, reviewScheduleRequest,
} from "../services/api";

// Display order Monday..Sunday; values match JS Date.getDay() (0=Sunday).
const WEEKDAYS = [
  { label: "Hën", value: 1 }, { label: "Mar", value: 2 }, { label: "Mër", value: 3 },
  { label: "Enj", value: 4 }, { label: "Pre", value: 5 }, { label: "Sht", value: 6 },
  { label: "Die", value: 0 },
];
const MONTH_NAMES = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
const STATUS_LABEL = { off: "Pushim", work: "Në punë" };
const REQ_STATUS_META = {
  pending:  { label: "Në pritje", color: "warning" },
  approved: { label: "Aprovuar", color: "success" },
  rejected: { label: "Refuzuar", color: "error" },
};

const toISODate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // 0 = Monday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function resolveStatus(date, offWeekdays, overridesByDate) {
  const key = toISODate(date);
  if (overridesByDate[key]) return overridesByDate[key];
  return (offWeekdays || []).includes(date.getDay()) ? "off" : "work";
}

function MonthCalendar({ year, month, offWeekdays, overrides }) {
  const overridesByDate = Object.fromEntries(overrides.map((o) => [o.Date, o.Status]));
  const cells = monthGrid(year, month);
  const today = new Date();
  return (
    <Box>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5, mb: 0.5 }}>
        {WEEKDAYS.map((w) => (
          <Typography key={w.value} variant="caption" fontWeight={600} color="text.secondary" align="center">
            {w.label}
          </Typography>
        ))}
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5 }}>
        {cells.map((date, i) => {
          if (!date) return <Box key={i} />;
          const status = resolveStatus(date, offWeekdays, overridesByDate);
          const hasOverride = !!overridesByDate[toISODate(date)];
          const isToday = isSameDay(date, today);
          return (
            <Box
              key={i}
              sx={{
                aspectRatio: "1",
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                borderRadius: 2,
                bgcolor: status === "off" ? "rgba(220,38,38,0.14)" : "rgba(22,163,74,0.16)",
                border: isToday ? "2px solid" : "1px solid",
                borderColor: isToday ? "primary.main" : (status === "off" ? "rgba(220,38,38,0.30)" : "rgba(22,163,74,0.30)"),
                position: "relative",
              }}
            >
              <Typography variant="body2" fontWeight={isToday ? 700 : 500}>{date.getDate()}</Typography>
              <Typography variant="caption" sx={{ fontSize: 9, color: status === "off" ? "#b91c1c" : "#15803d" }}>
                {status === "off" ? "Pushim" : "Punë"}
              </Typography>
              {hasOverride && (
                <Box sx={{ position: "absolute", top: 3, right: 3, width: 5, height: 5, borderRadius: "50%", bgcolor: "primary.main" }} />
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

export default function SchedulePage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myId = parseInt(localStorage.getItem("ID"));

  const [cursor, setCursor] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const [loading, setLoading] = useState(true);
  const [myOffWeekdays, setMyOffWeekdays] = useState([]);
  const [myOverrides, setMyOverrides] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestForm, setRequestForm] = useState({ date: "", status: "off", reason: "" });
  const [savingRequest, setSavingRequest] = useState(false);

  // Admin-only
  const [workers, setWorkers] = useState([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [patternDraft, setPatternDraft] = useState([]);
  const [savingPattern, setSavingPattern] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [overrideForm, setOverrideForm] = useState({ userId: "", date: "", status: "off", note: "" });
  const [savingOverride, setSavingOverride] = useState(false);

  const show = (message, severity = "success") => setSnackbar({ open: true, message, severity });

  const monthRange = () => ({
    from: toISODate(new Date(year, month, 1)),
    to:   toISODate(new Date(year, month + 1, 0)),
  });

  const loadPendingRequests = (workerList) =>
    getScheduleRequestsForUsers(workerList.map((w) => w.ID))
      .then((reqs) => setPendingRequests(reqs.filter((r) => r.Status === "pending")))
      .catch(console.error);

  // Once on mount: my weekly pattern, my requests, and (admin) the worker list.
  useEffect(() => {
    getWeeklyPattern(myId).then(setMyOffWeekdays).catch(console.error);
    getMyScheduleRequests(myId).then(setMyRequests).catch(console.error);
    if (isAdmin) {
      getWorkersWithPattern().then((w) => {
        setWorkers(w);
        if (w.length > 0) {
          setSelectedWorkerId(w[0].ID);
          setPatternDraft(w[0].OffWeekdays);
          setOverrideForm((f) => ({ ...f, userId: w[0].ID }));
        }
        loadPendingRequests(w);
      }).catch((err) => { console.error(err); show("Gabim gjatë ngarkimit të punonjësve: " + err.message, "error"); });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Whenever the viewed month changes, refresh my overrides for that month.
  useEffect(() => {
    setLoading(true);
    const { from, to } = monthRange();
    getScheduleOverrides(myId, from, to)
      .then(setMyOverrides)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year, month]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectWorker = (id) => {
    setSelectedWorkerId(id);
    const w = workers.find((w) => w.ID === id);
    setPatternDraft(w?.OffWeekdays ?? []);
  };

  const toggleDraftDay = (value) => {
    setPatternDraft((prev) => prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]);
  };

  const handleSavePattern = useSubmitLock(async () => {
    if (!selectedWorkerId) return;
    setSavingPattern(true);
    try {
      await setWeeklyPattern(selectedWorkerId, patternDraft);
      setWorkers((prev) => prev.map((w) => w.ID === selectedWorkerId ? { ...w, OffWeekdays: patternDraft } : w));
      show("Orari javor u ruajt!");
      if (selectedWorkerId === myId) setMyOffWeekdays(patternDraft);
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSavingPattern(false);
    }
  });

  const handleCreateRequest = useSubmitLock(async () => {
    if (!requestForm.date) return;
    setSavingRequest(true);
    try {
      await createScheduleRequest(myId, requestForm.date, requestForm.status, requestForm.reason);
      show("Kërkesa u dërgua!");
      setRequestOpen(false);
      setRequestForm({ date: "", status: "off", reason: "" });
      getMyScheduleRequests(myId).then(setMyRequests).catch(console.error);
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSavingRequest(false);
    }
  });

  const handleReview = useSubmitLock(async (req, decision) => {
    try {
      await reviewScheduleRequest(req.ID, decision);
      setPendingRequests((prev) => prev.filter((r) => r.ID !== req.ID));
      show(decision === "approved" ? "Kërkesa u aprovua!" : "Kërkesa u refuzua!");
      if (req.UserID === myId) {
        getWeeklyPattern(myId).then(setMyOffWeekdays).catch(console.error);
        const { from, to } = monthRange();
        getScheduleOverrides(myId, from, to).then(setMyOverrides).catch(console.error);
        getMyScheduleRequests(myId).then(setMyRequests).catch(console.error);
      }
    } catch (err) {
      show("Gabim: " + err.message, "error");
    }
  });

  const handleSaveOverride = useSubmitLock(async () => {
    if (!overrideForm.userId || !overrideForm.date) return;
    setSavingOverride(true);
    try {
      await setScheduleOverride(overrideForm.userId, overrideForm.date, overrideForm.status, overrideForm.note);
      show("U ruajt!");
      setOverrideForm((f) => ({ ...f, date: "", note: "" }));
      if (overrideForm.userId === myId) {
        const { from, to } = monthRange();
        getScheduleOverrides(myId, from, to).then(setMyOverrides).catch(console.error);
      }
    } catch (err) {
      show("Gabim: " + err.message, "error");
    } finally {
      setSavingOverride(false);
    }
  });

  return (
    <Box>
      <PageHeader title="Orari" subtitle="Ditët e punës dhe pushimit">
        <Button variant="contained" startIcon={<Add />} onClick={() => setRequestOpen(true)}>
          Kërko ndryshim
        </Button>
      </PageHeader>

      <Grid container spacing={2.5}>
        {/* My calendar */}
        <Grid item xs={12} md={7}>
          <Card>
            <CardContent>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
                <IconButton size="small" onClick={() => setCursor(new Date(year, month - 1, 1))}>
                  <ChevronLeft />
                </IconButton>
                <Typography fontWeight={600}>{MONTH_NAMES[month]} {year}</Typography>
                <IconButton size="small" onClick={() => setCursor(new Date(year, month + 1, 1))}>
                  <ChevronRight />
                </IconButton>
              </Box>
              {loading ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={22} /></Box>
              ) : (
                <MonthCalendar year={year} month={month} offWeekdays={myOffWeekdays} overrides={myOverrides} />
              )}
              <Box sx={{ display: "flex", gap: 2, mt: 2 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: "rgba(22,163,74,0.16)", border: "1px solid rgba(22,163,74,0.30)" }} />
                  <Typography variant="caption" color="text.secondary">Në punë</Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: "rgba(220,38,38,0.14)", border: "1px solid rgba(220,38,38,0.30)" }} />
                  <Typography variant="caption" color="text.secondary">Pushim</Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "primary.main" }} />
                  <Typography variant="caption" color="text.secondary">Ndryshuar manualisht</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* My requests */}
        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Typography fontWeight={600} mb={1.5}>Kërkesat e mia</Typography>
              {myRequests.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Nuk keni bërë asnjë kërkesë ende.</Typography>
              ) : (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {myRequests.map((r) => (
                    <Box key={r.ID} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 1, border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {r.Date} — {STATUS_LABEL[r.RequestedStatus]}
                        </Typography>
                        {r.Reason && <Typography variant="caption" color="text.secondary">{r.Reason}</Typography>}
                      </Box>
                      <Chip size="small" label={REQ_STATUS_META[r.Status]?.label ?? r.Status} color={REQ_STATUS_META[r.Status]?.color ?? "default"} variant="outlined" />
                    </Box>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {isAdmin && (
          <>
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }}><Chip label="Administrimi" size="small" /></Divider>
            </Grid>

            {/* Weekly pattern editor */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography fontWeight={600} mb={1.5}>Orari javor i punonjësit</Typography>
                  <TextField select fullWidth size="small" label="Punonjësi" value={selectedWorkerId ?? ""}
                    onChange={(e) => selectWorker(parseInt(e.target.value))} sx={{ mb: 2 }}>
                    {workers.map((w) => <MenuItem key={w.ID} value={w.ID}>{w.Name} {w.StoreName ? `— ${w.StoreName}` : ""}</MenuItem>)}
                  </TextField>
                  <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                    Zgjidh ditët kur punonjësi është me pushim çdo javë:
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mb: 2 }}>
                    {WEEKDAYS.map((w) => (
                      <FormControlLabel
                        key={w.value}
                        sx={{ mr: 0, border: "1px solid", borderColor: "divider", borderRadius: 2, px: 1, ml: 0 }}
                        control={<Checkbox size="small" checked={patternDraft.includes(w.value)} onChange={() => toggleDraftDay(w.value)} />}
                        label={<Typography variant="body2">{w.label}</Typography>}
                      />
                    ))}
                  </Box>
                  <Button variant="contained" size="small" onClick={handleSavePattern} disabled={savingPattern || !selectedWorkerId}
                    startIcon={savingPattern ? <CircularProgress size={14} color="inherit" /> : null}>
                    Ruaj Orarin
                  </Button>
                </CardContent>
              </Card>

              <Card sx={{ mt: 2.5 }}>
                <CardContent>
                  <Typography fontWeight={600} mb={1.5}>Ndrysho një ditë specifike</Typography>
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                    <TextField select fullWidth size="small" label="Punonjësi" value={overrideForm.userId}
                      onChange={(e) => setOverrideForm({ ...overrideForm, userId: parseInt(e.target.value) })}>
                      {workers.map((w) => <MenuItem key={w.ID} value={w.ID}>{w.Name}</MenuItem>)}
                    </TextField>
                    <TextField fullWidth size="small" type="date" label="Data" InputLabelProps={{ shrink: true }}
                      value={overrideForm.date} onChange={(e) => setOverrideForm({ ...overrideForm, date: e.target.value })} />
                    <TextField select fullWidth size="small" label="Statusi" value={overrideForm.status}
                      onChange={(e) => setOverrideForm({ ...overrideForm, status: e.target.value })}>
                      <MenuItem value="off">Pushim</MenuItem>
                      <MenuItem value="work">Në punë</MenuItem>
                    </TextField>
                    <TextField fullWidth size="small" label="Shënim (opsionale)" value={overrideForm.note}
                      onChange={(e) => setOverrideForm({ ...overrideForm, note: e.target.value })} />
                    <Button variant="outlined" size="small" onClick={handleSaveOverride} disabled={savingOverride || !overrideForm.userId || !overrideForm.date}
                      startIcon={savingOverride ? <CircularProgress size={14} color="inherit" /> : null}>
                      Ruaj Ditën
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            {/* Pending requests */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent sx={{ p: 0 }}>
                  <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
                    <Typography fontWeight={600}>Kërkesa në pritje ({pendingRequests.length})</Typography>
                  </Box>
                  {pendingRequests.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ p: 3 }}>Nuk ka kërkesa në pritje.</Typography>
                  ) : (
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Punonjësi</TableCell>
                            <TableCell>Data</TableCell>
                            <TableCell>Kërkon</TableCell>
                            <TableCell />
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {pendingRequests.map((r) => {
                            const worker = workers.find((w) => w.ID === r.UserID);
                            return (
                              <TableRow key={r.ID}>
                                <TableCell sx={{ fontWeight: 500 }}>{worker?.Name ?? `#${r.UserID}`}</TableCell>
                                <TableCell>{r.Date}</TableCell>
                                <TableCell>
                                  <Chip size="small" icon={r.RequestedStatus === "off" ? <EventBusy fontSize="small" /> : <EventAvailable fontSize="small" />}
                                    label={STATUS_LABEL[r.RequestedStatus]} variant="outlined" />
                                  {r.Reason && (
                                    <Typography variant="caption" color="text.secondary" display="block">{r.Reason}</Typography>
                                  )}
                                </TableCell>
                                <TableCell align="right">
                                  <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                                    <IconButton size="small" color="error" onClick={() => handleReview(r, "rejected")}>
                                      <Block fontSize="small" />
                                    </IconButton>
                                    <IconButton size="small" color="success" onClick={() => handleReview(r, "approved")}>
                                      <CheckCircle fontSize="small" />
                                    </IconButton>
                                  </Box>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </>
        )}
      </Grid>

      {/* Request-a-change dialog */}
      <Dialog open={requestOpen} onClose={() => setRequestOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 600 }}>Kërko ndryshim orari</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 0.5 }}>
            <TextField fullWidth type="date" label="Data" InputLabelProps={{ shrink: true }}
              value={requestForm.date} onChange={(e) => setRequestForm({ ...requestForm, date: e.target.value })} />
            <TextField select fullWidth label="Dëshiroj të jem" value={requestForm.status}
              onChange={(e) => setRequestForm({ ...requestForm, status: e.target.value })}>
              <MenuItem value="off">Me pushim</MenuItem>
              <MenuItem value="work">Në punë</MenuItem>
            </TextField>
            <TextField fullWidth multiline rows={2} label="Arsyeja (opsionale)"
              value={requestForm.reason} onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRequestOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={handleCreateRequest} disabled={savingRequest || !requestForm.date}
            startIcon={savingRequest ? <CircularProgress size={14} color="inherit" /> : <Add />}>
            Dërgo
          </Button>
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
