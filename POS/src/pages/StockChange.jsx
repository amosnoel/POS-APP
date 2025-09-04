import React, { useState } from "react";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import {
  TextField,
  InputAdornment,
  IconButton,
  Box,
  Toolbar,
  Tooltip,
  Paper,
  Typography,
  Container,
  Card,
  CardContent,
} from "@mui/material";
import { ArrowBack, Search } from "@mui/icons-material";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const ProductsTable = () => {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const navigate = useNavigate();

  const handleSearch = async () => {
    if (!query.trim()) return;
    const res = await axios.get(`http://localhost:5000/products/search?q=${query}`);
    setRows(res.data);
  };

  const handleSave = async (updatedRow) => {
    await axios.put(`http://localhost:5000/products/update/${updatedRow.ID}`, updatedRow);
  };

  const columns = [
    { field: "ID", headerName: "ID", width: 70, editable: false },
    { field: "Name", headerName: "Name", width: 200, editable: true },
    { field: "Price", headerName: "Price", width: 100, editable: true, type: "number" },
    { field: "Currency", headerName: "Currency", width: 100, editable: true },
    { field: "Color", headerName: "Color", width: 120, editable: true },
    { field: "Storage", headerName: "Storage", width: 120, editable: true },
    { field: "SalePrice", headerName: "Sale Price", width: 120, editable: true },
    { field: "StoreName", headerName: "Store", width: 150, editable: false },
    { field: "SupplierName", headerName: "Supplier", width: 150, editable: false },
  ];

  return (
    <Container maxWidth={false} disableGutters sx={{ display: "flex", flexDirection: "column" }}>
      {/* Top Toolbar */}
      <Toolbar component={Paper} square sx={{ mb: 3, paddingBlock: 1 }}>
        <Tooltip title="Faqja kryesore">
          <IconButton color="dark" onClick={() => navigate("/")}>
            <ArrowBack />
          </IconButton>
        </Tooltip>

        <Typography variant="h6" component="h1" ml={3} mr={1} color="dark.dark">
          Levizje Stoku
        </Typography>
      </Toolbar>

      {/* Card with Search and DataGrid */}
      <Box sx={{ p: 3 }}>
        <Card sx={{ p: 2, borderRadius: 3, boxShadow: 4, backgroundColor: "white" }}>
          <CardContent>
            <Typography variant="h5" gutterBottom>
              Product Search
            </Typography>

            {/* Search Field */}
            <TextField
              fullWidth
              placeholder="Search product by name, color, or ID..."
              variant="outlined"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={handleSearch} edge="end">
                      <Search />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              margin="normal"
            />

            {/* DataGrid */}
            <Box sx={{ height: 500, mt: 2 }}>
              <DataGrid
                rows={rows}
                columns={columns}
                getRowId={(row) => row.ID}
                processRowUpdate={(newRow) => {
                  handleSave(newRow);
                  return newRow;
                }}
                experimentalFeatures={{ newEditingApi: true }}
                pageSize={10}
                slots={{ toolbar: GridToolbar }}
                disableRowSelectionOnClick
              />
            </Box>
          </CardContent>
        </Card>
      </Box>
    </Container>
  );
};

export default ProductsTable;
