import { useState } from "react";
import {
  Box,
  Button,
  Typography,
  AppBar,
  IconButton,
  Toolbar,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogActions,
} from "@mui/material";
import { AccountCircle, Logout, NotificationsOff } from "@mui/icons-material";
import { CloseButton, ConfirmButton } from "../assets/DialogButtons";
import { useNavigate } from "react-router-dom";
import { closeTurn } from "../services/api";
import { useAdminNotifications } from "../hooks/useAdminNotifications";

export default function Navbar() {
  const name = localStorage.getItem("name");
  const [dialog, setDialog] = useState(false);
  const navigate = useNavigate();
  const userId = localStorage.getItem("ID");
  const { showBanner, enableNotifications } = useAdminNotifications();

  const handleLogout = async () => {
    try {
      if (userId) await closeTurn(userId);
    } catch (_) {
      // Ignore close-turn errors on logout (turn may already be closed)
    } finally {
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      localStorage.removeItem("Turn");
      localStorage.removeItem("BusinessID");
      localStorage.removeItem("ChainID");
      localStorage.removeItem("storeIds");
      setDialog(false);
      navigate("/login");
    }
  };

  return (
    <>
      <AppBar position="sticky" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1, backgroundColor: "black" }}>
        <Toolbar>
          <Typography
            variant="body1"
            component="div"
            color="light.main"
            textTransform="uppercase"
            fontWeight="bold"
            sx={{ ml: 1, mr: "auto" }}
          >
            POS APP
          </Typography>

          <Box display="flex" alignItems="center">
            {showBanner && (
              <Tooltip title="Aktivizo njoftimet për kërkesat e reja">
                <Button
                  size="small"
                  color="warning"
                  variant="outlined"
                  startIcon={<NotificationsOff fontSize="small" />}
                  onClick={enableNotifications}
                  sx={{ mr: 1, borderColor: "warning.main", color: "warning.light", textTransform: "none", fontSize: 12 }}
                >
                  Aktivizo njoftimet
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Profili">
              <Button
                type="button"
                variant="text"
                color="light"
                endIcon={<AccountCircle />}
                sx={{ mr: 1 }}
              >
                <Typography
                  component="div"
                  textAlign="end"
                  textTransform="uppercase"
                  fontWeight="bold"
                  color="light.main"
                  flexWrap={true}
                >
                  {name}
                </Typography>
              </Button>
            </Tooltip>

            <Tooltip title="Dil">
              <IconButton edge="end" color="light" aria-label="logout" onClick={() => setDialog(true)}>
                <Logout />
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </AppBar>

      <Dialog open={dialog} onClose={() => setDialog(false)} fullWidth maxWidth="xs">
        <DialogTitle variant="dialogHeading">Dëshironi të dilni programi?</DialogTitle>
        <DialogActions>
          <CloseButton label="Jo" onClose={() => setDialog(false)} />
          <ConfirmButton label="Po" onClick={handleLogout} isDangerous />
        </DialogActions>
      </Dialog>
    </>
  );
}
