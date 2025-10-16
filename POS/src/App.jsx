import { useState } from "react";
import { Routes, Route, Navigate, Router } from "react-router-dom";
import { Box, ThemeProvider, createTheme, useMediaQuery } from "@mui/material";
import { amber, blue, grey } from "@mui/material/colors";

import LoginPage from "./components/Login";
import Navbar from "./components/Navbar";
import AdminHome from "./pages/AdminPage";
import UsersPage from "./pages/Users";
import StoresPage from "./pages/Stores";
import SupplyPage from "./pages/Supply";
import ProductsPage from "./pages/Products";
import Orders from "./pages/orders/Orders";
import CreateOrder from "./pages/orders/Create";
import Requests from "./pages/Requests";
import TurnPage from "./pages/turn";
import PayOrderForm from "./pages/orders/PayOrder";
import ProductsTable from "./pages/StockChange";
import PhoneModels from "./pages/PhoneModels";

// MUI Theme
const theme = createTheme({
  typography: {
    fontFamily: "PT Sans, sans-serif",
    pageHeading: {
      fontSize: 24,
      textTransform: "uppercase",
      fontWeight: 600,
      color: grey[800],
    },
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
          marginBottom: 3,
        },
      },
    },
  },
});

// ✅ Private Route for Admins
const PrivateRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  const isAdmin = localStorage.getItem("role") === "Admin";

  return isLoggedIn && isAdmin ? children : <Navigate to="/login" replace />;
};

function App() {
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  return (
    <ThemeProvider theme={theme}>
      <Navbar />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <PrivateRoute>
              <AdminHome />
            </PrivateRoute>
          }
        />
        <Route
          path="/users"
          element={
            <PrivateRoute>
              <UsersPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/stores"
          element={
            <PrivateRoute>
              <StoresPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/supply"
          element={
            <PrivateRoute>
              <SupplyPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/products"
          element={
            <PrivateRoute>
              <ProductsPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <Orders />
          }
        />
        <Route
          path="/orders-create"
          element={
            <CreateOrder />
          }
        />
        <Route
          path="/requests"
          element={
            <Requests />
          }
        />
        <Route
          path="/turn"
          element={
            <TurnPage />
          }
        />
        <Route
          path="/stockmove"
          element={
            <ProductsTable />
          }
        />
        <Route path="/pay-order/:orderId" element={<PayOrderForm />} />
        <Route
          path="/models"
          element={
            <PhoneModels />
          }
        />
      </Routes>
    </ThemeProvider>
  );
}

export default App;
