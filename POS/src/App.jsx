import { Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider, createTheme } from "@mui/material";

import Layout from "./components/Layout";
import LoginPage from "./components/Login";
import AdminHome from "./pages/AdminPage";
import AgentHome from "./pages/AgentPage";
import UsersPage from "./pages/Users";
import StoresPage from "./pages/Stores";
import SupplyPage from "./pages/Supply";
import ProductsPage from "./pages/Products";
import Orders from "./pages/orders/Orders";
import CreateOrder from "./pages/orders/Create";
import Requests from "./pages/Requests";
import TurnPage from "./pages/turn";
import PayOrderForm from "./pages/orders/PayOrder";
import ReturnOrder from "./pages/orders/ReturnOrder";
import ProductsTable from "./pages/StockChange";
import PhoneModels from "./pages/PhoneModels";
import ExpensesPage from "./pages/Expenses";
import ServicePage from "./pages/Service";

const theme = createTheme({
  typography: {
    fontFamily: "'Inter', 'PT Sans', system-ui, sans-serif",
    pageHeading: {
      fontSize: 22,
      fontWeight: 700,
      color: "#0f172a",
    },
    dialogHeading: {
      fontSize: 17,
      fontWeight: 600,
    },
    orderItemMaterial: {
      fontSize: 15,
      fontWeight: 600,
      color: "#1e293b",
    },
    orderItemPrice: {
      fontSize: 13,
      fontWeight: 500,
      color: "#64748b",
    },
    orderItemDiscount: {
      fontSize: 13,
      fontWeight: 600,
      color: "#d97706",
    },
    orderItemValue: {
      fontSize: 15,
      fontWeight: 600,
      color: "#1e293b",
    },
  },
  palette: {
    mode: "light",
    primary: {
      light: "#60a5fa",
      main: "#2563eb",
      dark: "#1d4ed8",
      contrastText: "#fff",
    },
    secondary: {
      light: "#f472b6",
      main: "#ec4899",
      dark: "#db2777",
      contrastText: "#fff",
    },
    success: {
      main: "#16a34a",
      light: "#4ade80",
      dark: "#15803d",
    },
    error: {
      main: "#dc2626",
    },
    warning: {
      main: "#d97706",
    },
    background: {
      default: "#f1f5f9",
      paper: "#ffffff",
    },
    light: {
      light: "#f8fafc",
      main: "#f1f5f9",
      dark: "#e2e8f0",
      contrastText: "#0f172a",
    },
    dark: {
      light: "#64748b",
      main: "#334155",
      dark: "#0f172a",
      contrastText: "#f8fafc",
    },
    actionButton: {
      light: "#60a5fa",
      main: "#2563eb",
      dark: "#1d4ed8",
      contrastText: "#fff",
    },
    mobileBar: { main: "#f1f5f9" },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          border: "1px solid #e2e8f0",
          borderRadius: 12,
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          borderRadius: 8,
        },
        contained: {
          boxShadow: "none",
          "&:hover": { boxShadow: "none" },
        },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small" },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          "& .MuiTableCell-head": {
            backgroundColor: "#f8fafc",
            fontWeight: 600,
            color: "#475569",
            fontSize: 13,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            borderBottom: "2px solid #e2e8f0",
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderColor: "#f1f5f9",
          fontSize: 14,
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          "&:hover": { backgroundColor: "#f8fafc" },
          "&:last-child td": { border: 0 },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, fontSize: 12 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 14 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 10 },
      },
    },
  },
});

// Requires login (any role)
const ProtectedRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  return isLoggedIn ? children : <Navigate to="/login" replace />;
};

// Requires login + admin role
const AdminRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  return isLoggedIn && isAdmin ? children : <Navigate to="/login" replace />;
};

// Home: admin → AdminHome, agent → AgentHome
const HomeRoute = () => {
  const isLoggedIn = localStorage.getItem("ID");
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  return isAdmin ? <AdminHome /> : <AgentHome />;
};

function App() {
  return (
    <ThemeProvider theme={theme}>
      <Layout>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomeRoute />} />
          <Route path="/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
          <Route path="/stores" element={<AdminRoute><StoresPage /></AdminRoute>} />
          <Route path="/supply" element={<ProtectedRoute><SupplyPage /></ProtectedRoute>} />
          <Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/orders-create" element={<ProtectedRoute><CreateOrder /></ProtectedRoute>} />
          <Route path="/requests" element={<ProtectedRoute><Requests /></ProtectedRoute>} />
          <Route path="/turn" element={<ProtectedRoute><TurnPage /></ProtectedRoute>} />
          <Route path="/stockmove" element={<ProtectedRoute><ProductsTable /></ProtectedRoute>} />
          <Route path="/pay-order/:orderId" element={<ProtectedRoute><PayOrderForm /></ProtectedRoute>} />
          <Route path="/return-order/:orderId" element={<ProtectedRoute><ReturnOrder /></ProtectedRoute>} />
          <Route path="/models" element={<ProtectedRoute><PhoneModels /></ProtectedRoute>} />
          <Route path="/expenses" element={<AdminRoute><ExpensesPage /></AdminRoute>} />
          <Route path="/service" element={<ProtectedRoute><ServicePage /></ProtectedRoute>} />
        </Routes>
      </Layout>
    </ThemeProvider>
  );
}

export default App;
