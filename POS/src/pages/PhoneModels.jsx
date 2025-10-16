import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Box,
  Container,
  TextField,
  Button,
  Typography,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Toolbar,
  IconButton,
  Tooltip
} from '@mui/material';
import { Add, ArrowBack } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

const PhoneModels = () => {
  const [models, setModels] = useState([]);
  const [brand, setBrand] = useState('');
  const [modelName, setModelName] = useState('');
  const [error, setError] = useState('');
  const [addStoreDialogOpen, setAddStoreDialogOpen] = useState(false);
  const navigate = useNavigate();

  const fetchModels = async () => {
    try {
      const res = await axios.get('http://localhost:5000/api/phone-models');
      setModels(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await axios.post('http://localhost:5000/api/phone-models', {
        brand,
        model_name: modelName
      });
      setBrand('');
      setModelName('');
      fetchModels();
    } catch (err) {
      if (err.response?.status === 409) {
        setError('This phone model already exists.');
      } else {
        setError('Failed to add phone model.');
      }
    }
  };

  return (
    <Container
      maxWidth={false}
      disableGutters
      sx={{ display: 'flex', flexDirection: 'column' }}
    >
      {/* 🔷 Toolbar */}
      <Toolbar component={Paper} square sx={{ mb: 3, paddingBlock: 1 }}>
        <Tooltip title="Faqja kryesore">
          <IconButton color="dark" onClick={() => navigate('/')}>
            <ArrowBack />
          </IconButton>
        </Tooltip>

        <Typography
          variant="h5"
          component="h1"
          ml={3}
          mr={1}
          color="text.primary"
        >
          Modelet
        </Typography>
      </Toolbar>

      {/* 🔷 Form to Add Phone Model */}
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 3, py: 3 }}
      >
        <TextField
          label="Brand"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          required
          fullWidth
        />
        <TextField
          label="Emri i Modelit"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
          required
          fullWidth
        />
        <Button type="submit" variant="contained" color="primary">
          Shto Model
        </Button>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      {/* 🔷 Table to List Phone Models */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell><strong>ID</strong></TableCell>
              <TableCell><strong>Brand</strong></TableCell>
              <TableCell><strong>Modeli</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {models.map((model) => (
              <TableRow key={model.id}>
                <TableCell>{model.id}</TableCell>
                <TableCell>{model.brand}</TableCell>
                <TableCell>{model.model_name}</TableCell>
              </TableRow>
            ))}
            {models.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} align="center">
                  Nuk u gjet asnje model.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Container>
  );
};

export default PhoneModels;
