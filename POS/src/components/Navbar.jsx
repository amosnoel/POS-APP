import { useState } from 'react';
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
} from '@mui/material';
import { AccountCircle, Check, Close, Logout } from "@mui/icons-material";
import Logo from '/logo.png'

export default function Navbar() {


return (
<AppBar
        position="sticky"
        sx={{ zIndex: (theme) => theme.zIndex.drawer + 1, backgroundColor: 'black'  }}
      >
        <Toolbar>
          <Box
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
          />

          <Typography
            variant="body1"
            component="div"
            color="light.main"
            textTransform="uppercase"
            fontWeight="bold"
            sx={{ ml: 1, mr: "auto" }}
          >
            3V Fejzo POS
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
                    {/* {loggedUser.fullName} */}Emri
                  </Typography>
                </Button>
              </Tooltip>

              <Tooltip title="Dil">
                <IconButton
                  edge="end"
                  color="light"
                  aria-label="logout"
                //   onClick={openDialog}
                >
                  <Logout />
                </IconButton>
              </Tooltip>
            </Box>
          {/* )} */}
        </Toolbar>
      </AppBar>
      )}