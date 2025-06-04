import { useState } from "react";
import {
  Container,
  Box,
  TextField,
  Button,
  Typography,
  Paper,
  Toolbar,
  AppBar,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogActions,
} from "@mui/material";
import { AccountCircle, Check, Close, Logout } from "@mui/icons-material";
import Logo from "/logo.png";
import { CloseButton, ConfirmButton } from "../assets/DialogButtons";
import { useNavigate } from "react-router-dom";
import axios from "axios";

export default function Navbar() {
  const name = localStorage.getItem("name");
  const [dialog, setDialog] = useState(false);

  const openDialog = () => setDialog(true);
  const closeDialog = () => setDialog(false);
  const navigate = useNavigate();
  const user = localStorage.getItem("ID")

  const handleLogout = async () => {
    try {
      await axios.post(`http://localhost:5000/close-turn`, { userId: user });
      closeDialog();
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      navigate("/");
      window.location.reload();
    } catch (error) {
      console.error("Failed to log out:", error);
    }
  };
  return (
    <>
      <AppBar
        position="sticky"
        sx={{
          zIndex: (theme) => theme.zIndex.drawer + 1,
          backgroundColor: "black",
        }}
      >
        <Toolbar>
          {/* <Box
            component="img"
            src={Logo}
            alt="ECO Market"
            // onClick={() => navigate("/")}
            width={60}
            sx={{
              cursor: "pointer",
              border: "1px solid transparent",
              padding: 0.5,
              "&:hover": {
                border: 1,
                borderRadius: 1,
                borderColor: "primary.dark",
              },
            }}
          /> */}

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

          {/* {authenticated && loggedUser && ( */}
          <Box display="flex" alignItems="center">
            <Tooltip title="Profili">
              <Button
                type="button"
                variant="text"
                color="light"
                //   onClick={openProfile}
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
              <IconButton
                edge="end"
                color="light"
                aria-label="logout"
                onClick={openDialog}
              >
                <Logout />
              </IconButton>
            </Tooltip>
          </Box>
          {/* )} */}
        </Toolbar>
      </AppBar>
      <Dialog open={dialog} onClose={closeDialog} fullWidth maxWidth="xs">
        <DialogTitle variant="dialogHeading">
          Dëshironi të dilni programi?
        </DialogTitle>
        <DialogActions>
          <CloseButton label="Jo" onClose={closeDialog} />
          <ConfirmButton label="Po" onClick={handleLogout} isDangerous />
        </DialogActions>
      </Dialog>
    </>
  );
}
