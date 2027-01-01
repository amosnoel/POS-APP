import { createContext, useContext, useMemo, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider, createTheme, GlobalStyles } from "@mui/material";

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
import CurrencyExchangePage from "./pages/CurrencyExchange";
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
import SupplierPaymentsPage from "./pages/SupplierPayments";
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
  const ink = isDark ? "#e4e6ec" : "#111827";
  const muted = isDark ? "#a1a7b6" : "#6b7280";
  const line = isDark ? "#2e323e" : "#e8eaf0";
  const surface = isDark ? "#1e212a" : "#ffffff";
  const canvas = isDark ? "#16181f" : "#f5f6fa";
  const accent = isDark ? "#6366f1" : "#4f46e5";
  const ring = isDark ? "rgba(129,140,248,0.35)" : "rgba(79,70,229,0.18)";

  return createTheme({
    typography: {
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      h4: { fontWeight: 700, letterSpacing: "-0.02em" },
      h5: { fontWeight: 700, letterSpacing: "-0.02em" },
      h6: { fontWeight: 700, letterSpacing: "-0.01em" },
      subtitle1: { fontWeight: 600, letterSpacing: "-0.01em" },
      pageHeading: {
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: "-0.02em",
        color: ink,
      },
      dialogHeading: {
        fontSize: 17,
        fontWeight: 600,
      },
      orderItemMaterial: {
        fontSize: 15,
        fontWeight: 600,
        color: ink,
      },
      orderItemPrice: {
        fontSize: 13,
        fontWeight: 500,
        color: muted,
      },
      orderItemDiscount: {
        fontSize: 13,
        fontWeight: 600,
        color: "#d97706",
      },
      orderItemValue: {
        fontSize: 15,
        fontWeight: 600,
        color: ink,
      },
    },
    palette: {
      mode,
      primary: {
        light: "#a5b4fc",
        main: accent,
        dark: isDark ? "#4f46e5" : "#4338ca",
        contrastText: "#fff",
      },
      secondary: {
        light: "#f472b6",
        main: "#db2777",
        dark: "#be185d",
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
      text: { primary: ink, secondary: muted },
      divider: line,
      background: {
        default: canvas,
        paper: surface,
      },
      light: {
        light: "#f8fafc",
        main: "#f1f5f9",
        dark: isDark ? "#2e323e" : "#e2e8f0",
        contrastText: "#0f172a",
      },
      // Used as text colors for headings/labels, so they must flip with the mode
      dark: {
        light: isDark ? "#a1a7b6" : "#64748b",
        main: isDark ? "#e4e6ec" : "#334155",
        dark: isDark ? "#ffffff" : "#0f172a",
        contrastText: "#f8fafc",
      },
      actionButton: {
        light: "#818cf8",
        main: accent,
        dark: "#4338ca",
        contrastText: "#fff",
      },
      mobileBar: { main: canvas },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: "none" },
          outlined: { borderColor: line },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            border: `1px solid ${line}`,
            borderRadius: 16,
            boxShadow: isDark ? "0 1px 2px rgba(0,0,0,0.18)" : "0 1px 2px rgba(16,24,40,0.04)",
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
            borderRadius: 10,
            letterSpacing: "-0.005em",
            transition: "background-color .15s ease, border-color .15s ease, box-shadow .15s ease",
          },
          contained: {
            boxShadow: "none",
            "&:hover": { boxShadow: "none" },
          },
          outlined: {
            borderColor: line,
            "&:hover": { borderColor: isDark ? "#444a5a" : "#d3d7e0", backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(17,24,39,0.03)" },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 10 } },
      },
      MuiTextField: {
        defaultProps: { size: "small" },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            backgroundColor: surface,
            transition: "box-shadow .15s ease",
            "& .MuiOutlinedInput-notchedOutline": { borderColor: isDark ? "#3b4050" : "#dfe2ea" },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: isDark ? "#50566a" : "#c3c8d4" },
            "&.Mui-focused": { boxShadow: `0 0 0 4px ${ring}` },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: 1, borderColor: accent },
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            "& .MuiTableCell-head": {
              backgroundColor: isDark ? "#1a1d25" : "#fafbfc",
              fontWeight: 600,
              color: muted,
              fontSize: 12,
              letterSpacing: "0.02em",
              whiteSpace: "nowrap",
              borderBottom: `1px solid ${line}`,
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: isDark ? "#2a2e39" : "#f0f1f5",
            fontSize: 14,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: "background-color .12s ease",
            "&:hover": { backgroundColor: isDark ? "#252934" : "#f9fafc" },
            "&:last-child td": { border: 0 },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600, fontSize: 12, borderRadius: 8 },
          outlined: { borderColor: line },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 20,
            boxShadow: isDark ? "0 24px 64px rgba(0,0,0,0.5)" : "0 24px 64px rgba(16,24,40,0.22)",
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { letterSpacing: "-0.01em" } },
      },
      MuiPopover: {
        styleOverrides: {
          paper: {
            borderRadius: 14,
            border: `1px solid ${line}`,
            boxShadow: "0 12px 32px rgba(16,24,40,0.14)",
          },
        },
      },
      MuiMenu: {
        styleOverrides: { paper: { borderRadius: 14 } },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: { borderRadius: 8, fontSize: 12, fontWeight: 500 },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 12 },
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
        {/* Text outside a Card/Paper has no color of its own — make it follow the mode */}
        <GlobalStyles styles={{ body: { color: theme.palette.text.primary, backgroundColor: theme.palette.background.default } }} />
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
            <Route path="/return-order/:orderId" element={<AdminRoute><ReturnOrder /></AdminRoute>} />
            <Route path="/models" element={<ProtectedRoute><PhoneModels /></ProtectedRoute>} />
            <Route path="/expenses" element={<AdminRoute><ExpensesPage /></AdminRoute>} />
            <Route path="/currency-exchange" element={<AdminRoute><CurrencyExchangePage /></AdminRoute>} />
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
            <Route path="/supplier-payments" element={<AdminRoute><SupplierPaymentsPage /></AdminRoute>} />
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
