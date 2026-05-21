import React, { useEffect, useState } from "react";
import {
  Box, TextField, Button, Alert, Card, CardContent,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Grid,
} from "@mui/material";
import { Add } from "@mui/icons-material";
import { getPhoneModels, addPhoneModel } from "../services/api";
import PageHeader from "../components/PageHeader";

const PhoneModels = () => {
  const [models, setModels] = useState([]);
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchModels = async () => {
    try {
      const data = await getPhoneModels();
      setModels(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { fetchModels(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await addPhoneModel({ brand, model_name: modelName });
      setSuccess("Modeli u shtua me sukses!");
      setBrand("");
      setModelName("");
      fetchModels();
    } catch (err) {
      if (err.message?.includes("duplicate") || err.message?.includes("unique")) {
        setError("Ky model ekziston tashmë.");
      } else {
        setError("Gabim: " + err.message);
      }
    }
  };

  return (
    <Box>
      <PageHeader title="Modelet" subtitle="Menaxho modelet e telefonave" />

      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
                {success && <Alert severity="success" onClose={() => setSuccess("")}>{success}</Alert>}
                <TextField label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} required fullWidth />
                <TextField label="Emri i Modelit" value={modelName} onChange={(e) => setModelName(e.target.value)} required fullWidth />
                <Button type="submit" variant="contained" startIcon={<Add />}>
                  Shto Model
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card>
            <CardContent sx={{ p: 0 }}>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>ID</TableCell>
                      <TableCell>Brand</TableCell>
                      <TableCell>Modeli</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {models.map((model) => (
                      <TableRow key={model.id}>
                        <TableCell sx={{ color: "text.secondary" }}>{model.id}</TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{model.brand}</TableCell>
                        <TableCell>{model.model_name}</TableCell>
                      </TableRow>
                    ))}
                    {models.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} align="center" sx={{ py: 4, color: "text.secondary" }}>
                          Nuk u gjet asnjë model.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default PhoneModels;
