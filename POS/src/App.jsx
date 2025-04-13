import { useState } from 'react'
import './App.css'

import { Box, ThemeProvider, createTheme, useMediaQuery } from "@mui/material";
import { amber, blue, grey } from "@mui/material/colors";
import LoginPage from './components/Login';
import Navbar from './components/Navbar';

const PrivateRoute = () => {
  const isAdmin = localStorage.getItem("role") === "Admin"; // Check if user is admin

  return isAdmin ? element : <Navigate to="/" replace />; // Redirect if not admin
};

const AgentRoute = () => {
  const isLoggedIn  = localStorage.getItem("ID") !== null;

  return isLoggedIn ? element : <Navigate to="/" replace />
}





const theme = createTheme({
  typography: {
    fontFamily: "PT Sans, sans-serif",
    dialogHeading: {
      fontSize: 18,
      fontWeight: 500,
    },
    orderItemMaterial: {
      fontSize: 16,
      fontWeight: 600,
      color: grey[800],
    },
    orderItemPrice: {
      fontSize: 14,
      fontWeight: 500,
      color: grey[700],
    },
    orderItemDiscount: {
      fontSize: 14,
      fontWeight: 600,
      color: amber[800],
    },
    orderItemValue: {
      fontSize: 16,
      fontWeight: 600,
      color: grey[800],
    },
  },
  palette: {
    mode: "light",
    primary: {
      light: "#32a1d2",
      main: "#267dac",
      dark: "#1c5d8a",
    },
    secondary: {
      light: "#e26f2f",
      main: "#c66129",
      dark: "#ac5526",
    },
    light: {
      light: grey[50],
      main: grey[100],
      dark: grey[300],
    },
    dark: {
      light: grey[600],
      main: grey[700],
      dark: grey[800],
      contrastText: grey[50],
    },
    actionButton: {
      light: blue[400],
      main: blue[600],
      dark: blue[700],
    },
    mobileBar: {
      main: grey[200],
    },
  },
  components: {
    MuiContainer: {
      defaultProps: {
        sx: {
          marginBottom: 3, // Add padding
        },
      },
    },
  },
});

theme.typography.pageHeading = {
  fontSize: 24,
  textTransform: "uppercase",
  fontWeight: 600,
  color: grey[800],
  [theme.breakpoints.down("sm")]: { fontSize: 18 },
};
function App() {
  const [count, setCount] = useState(0)
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  

  return (
    <ThemeProvider theme={theme}>
      <Navbar />
      <LoginPage />
    </ThemeProvider>
  )
}

export default App
