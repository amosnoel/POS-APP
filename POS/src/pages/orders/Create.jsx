import { Add, ArrowBack, Clear, Print, Save, Tune } from "@mui/icons-material";
import {
  Box,
  Button,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  TableContainer,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function CreateOrder() {
  const navigate = useNavigate();
  const handleBackClick = () => {
    navigate("/orders");
  };

  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);

  const handleOpenMaterialDialog = () => setMaterialDialogOpen(true);
  const handleCloseMaterialDialog = () => setMaterialDialogOpen(false);
  return (
    <Container
      maxWidth={false}
      disableGutters
      sx={{ height: "100%", display: "flex", flexDirection: "column" }}
    >
      <Toolbar
        component={Paper}
        square
        sx={{
          mb: 3,
          paddingBlock: 1,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Box display="flex" alignItems="center">
          <IconButton
          // onClick={handleOpenDialog}
          >
            <ArrowBack />
          </IconButton>

          {/* {renderConfirmationDialog()} */}

          <Box display="flex" flexDirection="column" ml={2}>
            <Typography variant="pageHeading" component="h1">
              Porosi e re
            </Typography>
            <Typography>1</Typography>
          </Box>
        </Box>

        <Box>
          <Button
            variant="text"
            color="primary"
            endIcon={<Print />}
            // onClick={() => {
            // const lastOrdNr = sessionStorage.getItem(LAST_ORD_NR);
            // generateInvoice(lastOrdNr);
            // }}
            // disabled={!sessionStorage.getItem(LAST_ORD_NR)}
            sx={{ mr: 2 }}
          >
            Printo faturën
          </Button>

          <Button
            variant="text"
            color="success"
            endIcon={<Save />}
            // onClick={createOrder}
            // disabled={order.items.length === 0}
          >
            Ruaj porosinë
          </Button>
        </Box>
      </Toolbar>

      <Container maxWidth="xl">
        {/* Page Toolbar */}
        <Toolbar
          component={Paper}
          sx={{
            mb: 2,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <Button
            variant="text"
            color="primary"
            startIcon={<Add />}
            onClick={handleOpenMaterialDialog}
          >
            Shto artikull
          </Button>

          <Button
            variant="text"
            color="primary"
            endIcon={<Tune />}
            // onClick={() => setCurrentPageIndex(2)}
          >
            Konfigurimet
          </Button>
        </Toolbar>
      </Container>
      <Dialog
        open={materialDialogOpen}
        onClose={handleCloseMaterialDialog}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography fontSize={24}>Artikujt</Typography>
          <IconButton size="large" onClick={handleCloseMaterialDialog}>
            <Clear />
          </IconButton>
        </DialogTitle>

        <DialogContent
          sx={{
            marginTop: 2,
            paddingBottom: 4,
            display: "flex",
            flexDirection: "column",
            height: "80vh",
          }}
        >
          <Box display="flex" mb={3}>
            <TextField
              fullWidth
              variant="outlined"
              placeholder="Kërko artikull..."
              // onChange={handleSearchChange}
            />
          </Box>

          <Box overflow="auto" flex={1}>
            <List>
              {[1, 2, 3, 4, 5].map((id) => (
                <ListItem key={id} button>
                  <ListItemText primary={`Artikull ${id}`} />
                </ListItem>
              ))}
            </List>
          </Box>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
