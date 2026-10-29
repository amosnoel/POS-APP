import React, { useEffect, useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Box, TextField, Button, Alert, Card, CardContent,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Grid, Typography,
} from "@mui/material";
import { Add } from "@mui/icons-material";
import { getPhoneModels, addPhoneModel, getAccessoryModels, addAccessoryModel } from "../services/api";
import PageHeader from "../components/PageHeader";

function ModelsSection({ title, columns, rows, emptyLabel, form }) {
  return (
    <Box>
      <Typography fontWeight={700} fontSize={15} mb={1.5}>{title}</Typography>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ p: 3 }}>
          {form}
        </CardContent>
      </Card>
      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  {columns.map((c) => <TableCell key={c}>{c}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows}
                {React.Children.count(rows) === 0 && (
                  <TableRow>
                    <TableCell colSpan={columns.length} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      {emptyLabel}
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

const PhoneModels = () => {
  const [phoneModels, setPhoneModels] = useState([]);
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [phoneSuccess, setPhoneSuccess] = useState("");

  const [accModels, setAccModels] = useState([]);
  const [category, setCategory] = useState("");
  const [accName, setAccName] = useState("");
  const [accError, setAccError] = useState("");
  const [accSuccess, setAccSuccess] = useState("");

  const fetchPhoneModels = async () => {
    try { setPhoneModels(await getPhoneModels()); } catch (err) { console.error(err); }
  };

  const fetchAccModels = async () => {
    try { setAccModels(await getAccessoryModels()); } catch (err) { console.error(err); }
  };

  useEffect(() => { fetchPhoneModels(); fetchAccModels(); }, []);

  const handleAddPhone = useSubmitLock(async (e) => {
    e.preventDefault();
    setPhoneError(""); setPhoneSuccess("");
    try {
      await addPhoneModel({ brand, model_name: modelName });
      setPhoneSuccess("Modeli u shtua me sukses!");
      setBrand(""); setModelName("");
      fetchPhoneModels();
    } catch (err) {
      setPhoneError(err.message?.includes("duplicate") || err.message?.includes("unique")
        ? "Ky model ekziston tashmë." : "Gabim: " + err.message);
    }
  });

  const handleAddAcc = useSubmitLock(async (e) => {
    e.preventDefault();
    setAccError(""); setAccSuccess("");
    try {
      await addAccessoryModel({ category, name: accName });
      setAccSuccess("Aksesori u shtua me sukses!");
      setCategory(""); setAccName("");
      fetchAccModels();
    } catch (err) {
      setAccError(err.message?.includes("duplicate") || err.message?.includes("unique")
        ? "Ky aksesor ekziston tashmë." : "Gabim: " + err.message);
    }
  });

  return (
    <Box>
      <PageHeader title="Modelet" subtitle="Menaxho modelet e telefonave dhe aksesorëve" />

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
      <ModelsSection
        title="Telefona"
        columns={["ID", "Brand", "Modeli"]}
        emptyLabel="Nuk u gjet asnjë model."
        form={
          <Box component="form" onSubmit={handleAddPhone} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {phoneError && <Alert severity="error" onClose={() => setPhoneError("")}>{phoneError}</Alert>}
            {phoneSuccess && <Alert severity="success" onClose={() => setPhoneSuccess("")}>{phoneSuccess}</Alert>}
            <TextField label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} required fullWidth />
            <TextField label="Emri i Modelit" value={modelName} onChange={(e) => setModelName(e.target.value)} required fullWidth />
            <Button type="submit" variant="contained" startIcon={<Add />}>Shto Model</Button>
          </Box>
        }
        rows={phoneModels.map((m) => (
          <TableRow key={m.id}>
            <TableCell sx={{ color: "text.secondary" }}>{m.id}</TableCell>
            <TableCell sx={{ fontWeight: 500 }}>{m.brand}</TableCell>
            <TableCell>{m.model_name}</TableCell>
          </TableRow>
        ))}
      />

        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
      <ModelsSection
        title="Aksesorë"
        columns={["ID", "Kategoria", "Emri"]}
        emptyLabel="Nuk u gjet asnjë aksesor."
        form={
          <Box component="form" onSubmit={handleAddAcc} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {accError && <Alert severity="error" onClose={() => setAccError("")}>{accError}</Alert>}
            {accSuccess && <Alert severity="success" onClose={() => setAccSuccess("")}>{accSuccess}</Alert>}
            <TextField label="Kategoria" value={category} onChange={(e) => setCategory(e.target.value)} required fullWidth placeholder="p.sh. Karikues, Kufje, Mbrojtëse" />
            <TextField label="Emri" value={accName} onChange={(e) => setAccName(e.target.value)} required fullWidth placeholder="p.sh. USB-C 20W" />
            <Button type="submit" variant="contained" color="success" startIcon={<Add />}>Shto Aksesor</Button>
          </Box>
        }
        rows={accModels.map((m) => (
          <TableRow key={m.id}>
            <TableCell sx={{ color: "text.secondary" }}>{m.id}</TableCell>
            <TableCell sx={{ fontWeight: 500 }}>{m.category}</TableCell>
            <TableCell>{m.name}</TableCell>
          </TableRow>
        ))}
      />
        </Grid>
      </Grid>
    </Box>
  );
};

export default PhoneModels;
