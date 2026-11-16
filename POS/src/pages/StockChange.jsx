import React, { useState } from "react";
import useSubmitLock from "../hooks/useSubmitLock";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import {
  TextField, InputAdornment, IconButton, Box, Card, CardContent, Typography,
} from "@mui/material";
import { Search } from "@mui/icons-material";
import { searchProducts, updateProduct } from "../services/api";
import PageHeader from "../components/PageHeader";

const ProductsTable = () => {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);

  const handleSearch = async () => {
    if (!query.trim()) return;
    try {
      const data = await searchProducts(query);
      setRows(data);
    } catch (err) {
      console.error("Search failed:", err);
    }
  };

  const handleSave = useSubmitLock(async (updatedRow) => {
    try {
      await updateProduct(updatedRow.ID, updatedRow);
    } catch (err) {
      console.error("Save failed:", err);
    }
    return updatedRow;
  });

  const columns = [
    { field: "ID", headerName: "ID", width: 70 },
    { field: "Name", headerName: "Emri", width: 200, editable: isAdmin },
    { field: "IMEI", headerName: "IMEI", width: 160 },
    { field: "Price", headerName: "Çmimi", width: 100, editable: isAdmin, type: "number" },
    { field: "Currency", headerName: "Valuta", width: 90, editable: isAdmin },
    { field: "Color", headerName: "Ngjyra", width: 110, editable: isAdmin },
    { field: "Storage", headerName: "Kapaciteti", width: 110, editable: isAdmin },
    { field: "SalePrice", headerName: "Çmimi Shitjes", width: 130, editable: isAdmin },
    { field: "StoreName", headerName: "Dyqani", width: 150 },
    { field: "SupplierName", headerName: "Furnizuesi", width: 150 },
  ];

  return (
    <Box>
      <PageHeader title="Lëvizje Stoku" subtitle="Kërko dhe ndrysho produktet" />

      <Card>
        <CardContent>
          <TextField
            fullWidth
            placeholder="Kërko sipas emrit, IMEI (ose 4-6 shifrat e fundit), ngjyrës ose ID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            sx={{ mb: 2.5 }}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton onClick={handleSearch} edge="end">
                    <Search />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Box sx={{ height: 500 }}>
            <DataGrid
              rows={rows}
              columns={columns}
              getRowId={(row) => row.ID}
              processRowUpdate={handleSave}
              slots={{ toolbar: GridToolbar }}
              disableRowSelectionOnClick
              sx={{
                border: "none",
                "& .MuiDataGrid-columnHeaders": { bgcolor: "action.hover" },
              }}
            />
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default ProductsTable;
