import { useState } from "react";
import {
  Box, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText,
  Typography, Avatar, Button, Dialog, DialogTitle, DialogActions,
  AppBar, Toolbar, IconButton, Divider, Tooltip,
} from "@mui/material";
import {
  Dashboard, ShoppingCart, LocalShipping, Inventory2, SwapHoriz,
  LockClock, CurrencyExchange, People, Store, PhoneAndroid,
  Logout, Menu as MenuIcon, Receipt, Build, NotificationsActive, NotificationsOff,
} from "@mui/icons-material";
import { useNavigate, useLocation } from "react-router-dom";
import { closeTurn } from "../services/api";
import { useAdminNotifications } from "../hooks/useAdminNotifications";

const SIDEBAR_WIDTH = 248;

const NAV_ITEMS = [
  { label: "Dashboard", path: "/", icon: <Dashboard fontSize="small" /> },
  { label: "Porosi", path: "/orders", icon: <ShoppingCart fontSize="small" /> },
  { label: "Furnizim", path: "/supply", icon: <LocalShipping fontSize="small" /> },
  { label: "Produktet", path: "/products", icon: <Inventory2 fontSize="small" /> },
  { label: "Kërkesat", path: "/requests", icon: <SwapHoriz fontSize="small" /> },
  { label: "Turni", path: "/turn", icon: <LockClock fontSize="small" /> },
  { label: "Lëvizje Stoku", path: "/stockmove", icon: <CurrencyExchange fontSize="small" /> },
  { label: "Servis",        path: "/service",   icon: <Build fontSize="small" /> },
];

const ADMIN_NAV_ITEMS = [
  { label: "Dyqanet", path: "/stores", icon: <Store fontSize="small" /> },
  { label: "Përdoruesit", path: "/users", icon: <People fontSize="small" /> },
  { label: "Shpenzime", path: "/expenses", icon: <Receipt fontSize="small" /> },
  { label: "Modelet", path: "/models", icon: <PhoneAndroid fontSize="small" /> },
];

function SidebarContent({ onNavigate, onLogout, showBanner, enableNotifications, permission, showIOSPrompt }) {
  const location = useLocation();
  const name = localStorage.getItem("name");
  const role = localStorage.getItem("role");
  const isAdmin = role?.toLowerCase() === "admin";

  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const NavGroup = ({ items }) =>
    items.map((item) => {
      const active = isActive(item.path);
      return (
        <ListItem key={item.path} disablePadding sx={{ px: 1.5, mb: 0.5 }}>
          <ListItemButton
            onClick={() => onNavigate(item.path)}
            sx={{
              borderRadius: "10px",
              py: 1,
              color: active ? "#fff" : "#94a3b8",
              bgcolor: active ? "#2563eb" : "transparent",
              "&:hover": {
                bgcolor: active ? "#1d4ed8" : "#1e293b",
                color: "#fff",
              },
              transition: "all 0.15s ease",
            }}
          >
            <ListItemIcon sx={{ color: "inherit", minWidth: 34 }}>{item.icon}</ListItemIcon>
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{ fontSize: 14, fontWeight: active ? 600 : 400 }}
            />
          </ListItemButton>
        </ListItem>
      );
    });

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: "#0f172a" }}>
      {/* Logo */}
      <Box sx={{ px: 3, py: 2.5, borderBottom: "1px solid #1e293b" }}>
        <Typography variant="h6" fontWeight={700} color="#fff" letterSpacing={0.5}>
          POS App
        </Typography>
        <Typography variant="caption" color="#475569">
          Point of Sale
        </Typography>
      </Box>

      {/* Main nav */}
      <List sx={{ flex: 1, py: 2, overflowY: "auto" }}>
        <NavGroup items={NAV_ITEMS} />

        {isAdmin && (
          <>
            <Box sx={{ px: 3, pt: 2, pb: 1 }}>
              <Typography variant="caption" color="#475569" fontWeight={600} textTransform="uppercase" letterSpacing={1}>
                Admin
              </Typography>
            </Box>
            <NavGroup items={ADMIN_NAV_ITEMS} />
          </>
        )}
      </List>

      {/* User + logout */}
      <Box sx={{ p: 2, borderTop: "1px solid #1e293b" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
          <Avatar sx={{ bgcolor: "#2563eb", width: 34, height: 34, fontSize: 14, fontWeight: 700 }}>
            {name?.[0]?.toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600} color="#f1f5f9" noWrap>
              {name}
            </Typography>
            <Typography variant="caption" color="#64748b" textTransform="capitalize">
              {role}
            </Typography>
          </Box>
        </Box>
        {showIOSPrompt && (
          <Box sx={{ mb: 1, p: 1.5, borderRadius: "8px", border: "1px solid #f59e0b", bgcolor: "rgba(245,158,11,0.08)" }}>
            <Typography variant="caption" color="#f59e0b" fontWeight={600} display="block" mb={0.5}>
              Për njoftime në iPhone:
            </Typography>
            <Typography variant="caption" color="#94a3b8" lineHeight={1.5}>
              Shtype <strong style={{ color: "#f1f5f9" }}>Ndaj</strong> → <strong style={{ color: "#f1f5f9" }}>Shto në Ekranin Kryesor</strong>, hap aplikacionin nga atje, pastaj aktivizo njoftimet.
            </Typography>
          </Box>
        )}
        {showBanner && (
          <Button
            fullWidth
            size="small"
            startIcon={<NotificationsOff sx={{ fontSize: 16 }} />}
            onClick={enableNotifications}
            sx={{
              color: "#f59e0b",
              border: "1px solid #f59e0b",
              borderRadius: "8px",
              fontSize: 13,
              mb: 1,
              "&:hover": { borderColor: "#fbbf24", color: "#fbbf24", bgcolor: "rgba(245,158,11,0.08)" },
            }}
          >
            Aktivizo njoftimet
          </Button>
        )}
        {!showBanner && permission === "granted" && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1, px: 0.5 }}>
            <NotificationsActive sx={{ fontSize: 14, color: "#22c55e" }} />
            <Typography variant="caption" color="#22c55e">Njoftimet aktive</Typography>
          </Box>
        )}
        <Button
          fullWidth
          size="small"
          startIcon={<Logout sx={{ fontSize: 16 }} />}
          onClick={onLogout}
          sx={{
            color: "#64748b",
            border: "1px solid #1e293b",
            borderRadius: "8px",
            fontSize: 13,
            "&:hover": { borderColor: "#ef4444", color: "#ef4444", bgcolor: "rgba(239,68,68,0.08)" },
          }}
        >
          Dil
        </Button>
      </Box>
    </Box>
  );
}

export default function Layout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutDialog, setLogoutDialog] = useState(false);
  const userId = localStorage.getItem("ID");
  const { showBanner, enableNotifications, permission, showIOSPrompt } = useAdminNotifications();

  const handleNavigate = (path) => {
    navigate(path);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    try {
      if (userId) await closeTurn(userId);
    } catch (_) {}
    finally {
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      localStorage.removeItem("Turn");
      setLogoutDialog(false);
      navigate("/login");
    }
  };

  if (location.pathname === "/login") return children;

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "#f1f5f9" }}>
      {/* Desktop permanent sidebar */}
      <Drawer
        variant="permanent"
        sx={{
          width: SIDEBAR_WIDTH,
          flexShrink: 0,
          display: { xs: "none", md: "block" },
          "& .MuiDrawer-paper": {
            width: SIDEBAR_WIDTH,
            boxSizing: "border-box",
            border: "none",
          },
        }}
      >
        <SidebarContent onNavigate={handleNavigate} onLogout={() => setLogoutDialog(true)} showBanner={showBanner} enableNotifications={enableNotifications} permission={permission} showIOSPrompt={showIOSPrompt} />
      </Drawer>

      {/* Mobile temporary sidebar */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": { width: SIDEBAR_WIDTH, border: "none" },
        }}
      >
        <SidebarContent onNavigate={handleNavigate} onLogout={() => setLogoutDialog(true)} showBanner={showBanner} enableNotifications={enableNotifications} permission={permission} showIOSPrompt={showIOSPrompt} />
      </Drawer>

      {/* Main area */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        {/* Mobile top bar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            display: { md: "none" },
            bgcolor: "#0f172a",
            borderBottom: "1px solid #1e293b",
          }}
        >
          <Toolbar sx={{ minHeight: 56 }}>
            <IconButton color="inherit" edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
            <Typography variant="h6" fontWeight={700} color="#fff">
              POS App
            </Typography>
          </Toolbar>
        </AppBar>

        <Box sx={{ flex: 1, p: { xs: 2, md: 3 }, overflowY: "auto" }}>
          {children}
        </Box>
      </Box>

      {/* Logout dialog */}
      <Dialog open={logoutDialog} onClose={() => setLogoutDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Dëshironi të dilni?</DialogTitle>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setLogoutDialog(false)} color="inherit">
            Jo
          </Button>
          <Button onClick={handleLogout} variant="contained" color="error">
            Po, Dil
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
