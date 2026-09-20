import { createContext, useContext, useMemo, useState } from "react";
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
import ClientServicePage from "./pages/ClientService";
import AnalyticsPage from "./pages/Analytics";
import CustomersPage from "./pages/Customers";
import AuditLogPage from "./pages/AuditLog";
import OrderDetail from "./pages/orders/OrderDetail";
import BonusesPage from "./pages/Bonuses";
import ReturnsPage from "./pages/Returns";
import ReportsPage from "./pages/Reports";
import SuperAdminPage from "./pages/SuperAdminPage";
import SuppliersPage from "./pages/Suppliers";
import ProductHistoryPage from "./pages/ProductHistory";
import SchedulePage from "./pages/Schedule";
import OnlineOrdersPage from "./pages/OnlineOrders";

export const ColorModeContext = createContext({ toggleColorMode: () => {} });

export function useColorMode() {
  return useContext(ColorModeContext);
}

const ProtectedRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  return isLoggedIn ? children : <Navigate to="/login" replace />;
};

const AdminRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  const role = localStorage.getItem("role")?.toLowerCase();
  return isLoggedIn && role === "admin" ? children : <Navigate to="/login" replace />;
};

const SuperAdminRoute = ({ children }) => {
  const isLoggedIn = localStorage.getItem("ID");
  const role = localStorage.getItem("role")?.toLowerCase();
  return isLoggedIn && role === "superadmin" ? children : <Navigate to="/login" replace />;
};

const HomeRoute = () => {
  const isLoggedIn = localStorage.getItem("ID");
  const role = localStorage.getItem("role")?.toLowerCase();
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  if (role === "superadmin") return <SuperAdminPage />;
  return role === "admin" ? <AdminHome /> : <AgentHome />;
};

function buildTheme(mode) {
  const isDark = mode === "dark";
  return createTheme({
    typography: {
      fontFamily: "'Inter', 'PT Sans', system-ui, sans-serif",
      pageHeading: {
        fontSize: 22,
        fontWeight: 700,
        color: isDark ? "#f1f5f9" : "#0f172a",
      },
      dialogHeading: {
        fontSize: 17,
        fontWeight: 600,
      },
      orderItemMaterial: {
        fontSize: 15,
        fontWeight: 600,
        color: isDark ? "#e2e8f0" : "#1e293b",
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
        color: isDark ? "#e2e8f0" : "#1e293b",
      },
    },
    palette: {
      mode,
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
        default: isDark ? "#111827" : "#f1f5f9",
        paper: isDark ? "#1f2937" : "#ffffff",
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
      mobileBar: { main: isDark ? "#111827" : "#f1f5f9" },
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
            border: isDark ? "1px solid #374151" : "1px solid #e2e8f0",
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
              backgroundColor: isDark ? "#111827" : "#f8fafc",
              fontWeight: 600,
              color: "#475569",
              fontSize: 13,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              borderBottom: isDark ? "2px solid #374151" : "2px solid #e2e8f0",
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: isDark ? "#374151" : "#f1f5f9",
            fontSize: 14,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            "&:hover": { backgroundColor: isDark ? "#1f2937" : "#f8fafc" },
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
}

function App() {
  const [mode, setMode] = useState(() => localStorage.getItem("colorMode") || "light");

  const colorMode = useMemo(
    () => ({
      toggleColorMode: () => {
        setMode((prev) => {
          const next = prev === "light" ? "dark" : "light";
          localStorage.setItem("colorMode", next);
          return next;
        });
      },
      mode,
    }),
    [mode]
  );

  const theme = useMemo(() => buildTheme(mode), [mode]);

  return (
    <ColorModeContext.Provider value={colorMode}>
      <ThemeProvider theme={theme}>
        <Layout>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<HomeRoute />} />
            <Route path="/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
            <Route path="/stores" element={<AdminRoute><StoresPage /></AdminRoute>} />
            <Route path="/supply" element={<ProtectedRoute><SupplyPage /></ProtectedRoute>} />
            <Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
            <Route path="/product-history" element={<ProtectedRoute><ProductHistoryPage /></ProtectedRoute>} />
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
            <Route path="/client-service" element={<ProtectedRoute><ClientServicePage /></ProtectedRoute>} />
            <Route path="/analytics" element={<AdminRoute><AnalyticsPage /></AdminRoute>} />
            <Route path="/reports" element={<AdminRoute><ReportsPage /></AdminRoute>} />
            <Route path="/customers" element={<AdminRoute><CustomersPage /></AdminRoute>} />
            <Route path="/audit" element={<AdminRoute><AuditLogPage /></AdminRoute>} />
            <Route path="/order/:orderId" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
            <Route path="/bonuses" element={<ProtectedRoute><BonusesPage /></ProtectedRoute>} />
            <Route path="/returns" element={<ProtectedRoute><ReturnsPage /></ProtectedRoute>} />
            <Route path="/suppliers" element={<AdminRoute><SuppliersPage /></AdminRoute>} />
            <Route path="/schedule" element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
            <Route path="/online-orders" element={<ProtectedRoute><OnlineOrdersPage /></ProtectedRoute>} />
            <Route path="/superadmin" element={<SuperAdminRoute><SuperAdminPage /></SuperAdminRoute>} />
          </Routes>
        </Layout>
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export default App;
