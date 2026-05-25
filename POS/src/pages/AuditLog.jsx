import {
  Box, Button, Card, CardContent, Chip, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography,
} from "@mui/material";
import { Refresh } from "@mui/icons-material";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import PageHeader from "../components/PageHeader";

const ACTION_COLORS = {
  create_order: "success",
  add_supply: "primary",
  update_request: "info",
  process_return: "warning",
  add_expense: "error",
};

export default function AuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);

  const load = async () => {
    setError(null);
    const { data, error: err } = await supabase
      .from("audit_log")
      .select('*, users("Name")')
      .order('"CreatedAt"', { ascending: false })
      .limit(200);
    if (err) { setError(err.message); return; }
    setLogs(data ?? []);
  };

  useEffect(() => { load(); }, []);

  return (
    <Box>
      <PageHeader title="Regjistri i Veprimeve" subtitle="Historiku i 200 veprimeve të fundit">
        <Button startIcon={<Refresh />} variant="outlined" size="small" onClick={load}>Rifresko</Button>
      </PageHeader>

      {error && (
        <Typography color="error" sx={{ mb: 2, fontFamily: "monospace", fontSize: 13 }}>
          Gabim: {error}
        </Typography>
      )}

      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Data</TableCell>
                  <TableCell>Përdoruesi</TableCell>
                  <TableCell>Veprimi</TableCell>
                  <TableCell>Entiteti</TableCell>
                  <TableCell>ID Entiteti</TableCell>
                  <TableCell>Detaje</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.ID}>
                    <TableCell sx={{ color: "text.secondary", fontSize: 12, whiteSpace: "nowrap" }}>
                      {log.CreatedAt ? new Date(log.CreatedAt).toLocaleString("en-GB") : "—"}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>
                      {log.users?.Name ?? `#${log.UserID}` ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={log.Action}
                        size="small"
                        color={ACTION_COLORS[log.Action] ?? "default"}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell sx={{ color: "text.secondary" }}>{log.Entity || "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontFamily: "monospace" }}>
                      {log.EntityID || "—"}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, color: "text.secondary", maxWidth: 300 }}>
                      <Typography variant="caption" sx={{ fontFamily: "monospace", wordBreak: "break-word" }}>
                        {log.Details ? JSON.stringify(log.Details) : "—"}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
                {logs.length === 0 && !error && (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      Nuk ka regjistra.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
}
