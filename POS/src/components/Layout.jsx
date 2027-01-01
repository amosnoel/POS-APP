import { useState, useEffect } from "react";
import { fmtDateTime } from "../lib/date";
import {
  Box, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText,
  Typography, Avatar, Button, Dialog, DialogTitle, DialogActions,
  AppBar, Toolbar, IconButton, Tooltip,
  TextField, DialogContent, CircularProgress, Chip,
} from "@mui/material";
import {
  Dashboard, ShoppingCart, LocalShipping, Inventory2, SwapHoriz,
  LockClock, CurrencyExchange, People, Store, PhoneAndroid,
  Logout, Menu as MenuIcon, Receipt, Build, NotificationsActive, NotificationsOff,
  DarkMode, LightMode, Search, Inventory2Outlined, LocalMall, MiscellaneousServices,
  BarChart, History, EmojiEvents, Description, Undo, AccountTree, Handshake,
  ManageSearch, CalendarMonth, Public,
} from "@mui/icons-material";
import { useNavigate, useLocation } from "react-router-dom";
import { useAdminNotifications } from "../hooks/useAdminNotifications";
import { useColorMode } from "../App";
import { supabase } from "../lib/supabase";

const SIDEBAR_WIDTH = 248;

const NAV_ITEMS = [
  { label: "Dashboard", path: "/", icon: <Dashboard fontSize="small" /> },
  { label: "Shitjet", path: "/orders", icon: <ShoppingCart fontSize="small" /> },
  { label: "Porositë Online", path: "/online-orders", icon: <Public fontSize="small" /> },
  { label: "Furnizim", path: "/supply", icon: <LocalShipping fontSize="small" /> },
  { label: "Produktet", path: "/products", icon: <Inventory2 fontSize="small" /> },
  { label: "Historiku i Produktit", path: "/product-history", icon: <ManageSearch fontSize="small" /> },
  { label: "Kërkesat", path: "/requests", icon: <SwapHoriz fontSize="small" /> },
  { label: "Turni", path: "/turn", icon: <LockClock fontSize="small" /> },
  { label: "Orari", path: "/schedule", icon: <CalendarMonth fontSize="small" /> },
  { label: "Servis Stoku", path: "/service", icon: <Build fontSize="small" /> },
  { label: "Shërbime", path: "/client-service", icon: <MiscellaneousServices fontSize="small" /> },
  { label: "Bonuset", path: "/bonuses", icon: <EmojiEvents fontSize="small" /> },
  { label: "Kthimet", path: "/returns", icon: <Undo fontSize="small" /> },
];

const ADMIN_NAV_ITEMS = [
  { label: "Dyqanet", path: "/stores", icon: <Store fontSize="small" /> },
  { label: "Përdoruesit", path: "/users", icon: <People fontSize="small" /> },
  { label: "Furnitorët", path: "/suppliers", icon: <Handshake fontSize="small" /> },
  { label: "Pagesat e Furnitorëve", path: "/supplier-payments", icon: <History fontSize="small" /> },
  { label: "Shpenzime", path: "/expenses", icon: <Receipt fontSize="small" /> },
  { label: "Këmbim valute", path: "/currency-exchange", icon: <CurrencyExchange fontSize="small" /> },
  { label: "Modelet", path: "/models", icon: <PhoneAndroid fontSize="small" /> },
  { label: "Analitika", path: "/analytics", icon: <BarChart fontSize="small" /> },
  { label: "Raporte", path: "/reports", icon: <Description fontSize="small" /> },
  { label: "Klientët", path: "/customers", icon: <People fontSize="small" /> },
  { label: "Regjistri", path: "/audit", icon: <History fontSize="small" /> },
];

const SUPERADMIN_NAV_ITEMS = [
  { label: "Platforma", path: "/superadmin", icon: <AccountTree fontSize="small" /> },
];

function IMEISearchDialog({ open, onClose }) {
  const [imei, setImei] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);

  const handleSearch = async () => {
    const q = imei.trim();
    if (!q) return;
    setLoading(true);
    setResults(null);
    try {
      const [stock, sold, service, rawSupply, clientSvc] = await Promise.all([
        supabase.from("products").select("*").ilike('"IMEI"', `%${q}%`),
        supabase.from("order_item").select('*, orders("ID","ClientName","OrderDate","Status")').ilike('"IMEI"', `%${q}%`),
        supabase.from("service").select("*").ilike('"IMEI"', `%${q}%`),
        supabase.from("supply_products").select("*").ilike('"IMEI"', `%${q}%`),
        supabase.from("client_service").select("*").ilike('"IMEI"', `%${q}%`),
      ]);

      let supplyRows = rawSupply.data ?? [];
      if (supplyRows.length) {
        const supplyIds = [...new Set(supplyRows.map((p) => p.SupplierID).filter(Boolean))];
        const { data: supplies } = await supabase
          .from("supply")
          .select('"ID","SupplierName","Date"')
          .in('"ID"', supplyIds);
        const supplyMap = Object.fromEntries((supplies ?? []).map((s) => [s.ID, s]));
        supplyRows = supplyRows.map((p) => ({ ...p, supply: supplyMap[p.SupplierID] ?? null }));
      }

      setResults({
        stock: stock.data ?? [],
        sold: sold.data ?? [],
        service: service.data ?? [],
        supply: supplyRows,
        clientSvc: clientSvc.data ?? [],
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setImei("");
    setResults(null);
    onClose();
  };

  const total = results
    ? results.stock.length + results.sold.length + results.service.length + results.supply.length + results.clientSvc.length
    : 0;

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>Kërko IMEI</DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
          <TextField
            fullWidth
            placeholder="IMEI ose 4-6 shifrat e fundit..."
            value={imei}
            onChange={(e) => setImei(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            autoFocus
          />
          <Button variant="contained" onClick={handleSearch} disabled={loading || !imei.trim()}>
            {loading ? <CircularProgress size={18} color="inherit" /> : "Kërko"}
          </Button>
        </Box>

        {results !== null && (
          <Box>
            {total === 0 && (
              <Typography color="text.secondary" textAlign="center" py={2}>
                Asnjë rezultat për këtë IMEI.
              </Typography>
            )}

            {results.stock.length > 0 && (
              <Box mb={2}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <Inventory2Outlined fontSize="small" color="primary" />
                  <Typography fontWeight={700} fontSize={14}>Stoku Aktual</Typography>
                  <Chip label={results.stock.length} size="small" color="primary" />
                </Box>
                {results.stock.map((p, i) => (
                  <Box key={i} sx={{ p: 1.5, bgcolor: "background.default", borderRadius: 2, mb: 0.5 }}>
                    <Typography fontWeight={600} fontSize={13}>{p.Name} {p.Storage} {p.Color}</Typography>
                    <Typography variant="caption" color="text.secondary">IMEI: {p.IMEI} · Dyqani: {p.StoreID}</Typography>
                  </Box>
                ))}
              </Box>
            )}

            {results.sold.length > 0 && (
              <Box mb={2}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <LocalMall fontSize="small" color="success" />
                  <Typography fontWeight={700} fontSize={14}>Shitur</Typography>
                  <Chip label={results.sold.length} size="small" color="success" />
                </Box>
                {results.sold.map((item, i) => (
                  <Box key={i} sx={{ p: 1.5, bgcolor: "background.default", borderRadius: 2, mb: 0.5 }}>
                    <Typography fontWeight={600} fontSize={13}>{item.Name} {item.Storage} {item.Color}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Porosi #{item.orders?.ID} · {item.orders?.ClientName} ·{" "}
                      {item.orders?.OrderDate ? fmtDateTime(item.orders.OrderDate) : ""}
                    </Typography>
                    <Box mt={0.3}>
                      <Chip
                        label={item.orders?.Status}
                        size="small"
                        color={item.orders?.Status === "Paid" ? "success" : item.orders?.Status === "Partial" ? "info" : "warning"}
                        variant="outlined"
                      />
                    </Box>
                  </Box>
                ))}
              </Box>
            )}

            {results.service.length > 0 && (
              <Box mb={2}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <MiscellaneousServices fontSize="small" color="warning" />
                  <Typography fontWeight={700} fontSize={14}>Në Servis</Typography>
                  <Chip label={results.service.length} size="small" color="warning" />
                </Box>
                {results.service.map((s, i) => (
                  <Box key={i} sx={{ p: 1.5, bgcolor: "background.default", borderRadius: 2, mb: 0.5 }}>
                    <Typography fontWeight={600} fontSize={13}>{s.Name ?? s.DeviceName ?? "Pajisje"}</Typography>
                    <Typography variant="caption" color="text.secondary">IMEI: {s.IMEI}</Typography>
                  </Box>
                ))}
              </Box>
            )}

            {results.supply.length > 0 && (
              <Box mb={2}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <LocalShipping fontSize="small" color="secondary" />
                  <Typography fontWeight={700} fontSize={14}>Furnizim</Typography>
                  <Chip label={results.supply.length} size="small" color="secondary" />
                </Box>
                {results.supply.map((sp, i) => (
                  <Box key={i} sx={{ p: 1.5, bgcolor: "background.default", borderRadius: 2, mb: 0.5 }}>
                    <Typography fontWeight={600} fontSize={13}>{sp.Name} {sp.Storage} {sp.Color}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Furnizues: {sp.supply?.SupplierName} ·{" "}
                      {sp.supply?.Date ? fmtDateTime(sp.supply.Date) : ""}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}

            {results.clientSvc.length > 0 && (
              <Box mb={2}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <MiscellaneousServices fontSize="small" color="info" />
                  <Typography fontWeight={700} fontSize={14}>Shërbime Klientësh</Typography>
                  <Chip label={results.clientSvc.length} size="small" color="info" />
                </Box>
                {results.clientSvc.map((s, i) => (
                  <Box key={i} sx={{ p: 1.5, bgcolor: "background.default", borderRadius: 2, mb: 0.5 }}>
                    <Typography fontWeight={600} fontSize={13}>{s.ClientName} — {s.DeviceName}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      IMEI: {s.IMEI} · {s.Problem || "—"} · {s.Status}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} color="inherit">Mbyll</Button>
      </DialogActions>
    </Dialog>
  );
}

function SidebarContent({ onNavigate, onLogout, showBanner, enableNotifications, permission, showIOSPrompt, onOpenSearch }) {
  const location = useLocation();
  const name = localStorage.getItem("name");
  const role = localStorage.getItem("role");
  const isAdmin      = role?.toLowerCase() === "admin";
  const isSuperAdmin = role?.toLowerCase() === "superadmin";
  const { mode, toggleColorMode } = useColorMode();
  const isDark = mode === "dark";

  // Keep browser chrome colour in sync with mode
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", isDark ? "#16181f" : "#f5f6fa");
  }, [isDark]);

  const sb = {
    bg:        isDark ? "#1a1d25" : "#ffffff",
    border:    isDark ? "#2e323e" : "#e8eaf0",
    text:      isDark ? "#e4e6ec" : "#111827",
    textMuted: isDark ? "#a1a7b6" : "#6b7280",
    hover:     isDark ? "#252934" : "#f3f4f8",
    search:    isDark ? "#252934" : "#f3f4f8",
    accent:    isDark ? "#a5b4fc" : "#4f46e5",
    accentBg:  isDark ? "rgba(129,140,248,0.16)" : "rgba(79,70,229,0.09)",
  };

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
              color: active ? sb.accent : sb.textMuted,
              bgcolor: active ? sb.accentBg : "transparent",
              "&:hover": {
                bgcolor: active ? sb.accentBg : sb.hover,
                color: active ? sb.accent : sb.text,
              },
              transition: "all 0.15s ease",
            }}
          >
            <ListItemIcon sx={{ color: "inherit", minWidth: 34 }}>{item.icon}</ListItemIcon>
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{ fontSize: 14, fontWeight: active ? 600 : 500 }}
            />
          </ListItemButton>
        </ListItem>
      );
    });

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: sb.bg, borderRight: `1px solid ${sb.border}` }}>
      {/* Logo */}
      <Box sx={{ px: 3, py: 2.5, borderBottom: `1px solid ${sb.border}` }}>
        <Typography variant="h6" fontWeight={700} color={sb.text} letterSpacing="-0.02em">
          POS App
        </Typography>
        <Typography variant="caption" color={sb.textMuted}>
          Point of Sale
        </Typography>
      </Box>

      {/* IMEI Search */}
      <Box sx={{ px: 1.5, py: 1.5, borderBottom: `1px solid ${sb.border}` }}>
        <Button
          fullWidth
          startIcon={<Search sx={{ fontSize: 16 }} />}
          onClick={onOpenSearch}
          sx={{
            color: sb.textMuted,
            justifyContent: "flex-start",
            borderRadius: "10px",
            fontSize: 13,
            py: 0.9,
            border: `1px solid ${sb.border}`,
            "&:hover": { bgcolor: sb.hover, color: sb.text, borderColor: sb.hover },
          }}
        >
          Kërko IMEI...
        </Button>
      </Box>

      {/* Main nav */}
      <List sx={{ flex: 1, py: 2, overflowY: "auto" }}>
        {isSuperAdmin ? (
          <>
            <Box sx={{ px: 3, pt: 1, pb: 1 }}>
              <Typography variant="caption" color={sb.textMuted} fontWeight={600} textTransform="uppercase" letterSpacing={1}>
                Super Admin
              </Typography>
            </Box>
            <NavGroup items={SUPERADMIN_NAV_ITEMS} />
          </>
        ) : (
          <>
            <NavGroup items={NAV_ITEMS} />
            {isAdmin && (
              <>
                <Box sx={{ px: 3, pt: 2, pb: 1 }}>
                  <Typography variant="caption" color={sb.textMuted} fontWeight={600} textTransform="uppercase" letterSpacing={1}>
                    Admin
                  </Typography>
                </Box>
                <NavGroup items={ADMIN_NAV_ITEMS} />
              </>
            )}
          </>
        )}
      </List>

      {/* User + logout */}
      <Box sx={{ p: 2, borderTop: `1px solid ${sb.border}` }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
          <Avatar sx={{ bgcolor: "#4f46e5", color: "#fff", width: 34, height: 34, fontSize: 14, fontWeight: 700 }}>
            {name?.[0]?.toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" fontWeight={600} color={sb.text} noWrap>
              {name}
            </Typography>
            <Typography variant="caption" color={sb.textMuted} textTransform="capitalize">
              {role}
            </Typography>
          </Box>
          <Tooltip title={isDark ? "Modaliteti i ditës" : "Modaliteti i natës"}>
            <IconButton
              size="small"
              onClick={toggleColorMode}
              sx={{ color: sb.textMuted, "&:hover": { color: sb.text, bgcolor: sb.hover } }}
            >
              {mode === "dark" ? <LightMode fontSize="small" /> : <DarkMode fontSize="small" />}
            </IconButton>
          </Tooltip>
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
  const [searchOpen, setSearchOpen] = useState(false);
  const userId = localStorage.getItem("ID");
  const isDark = useColorMode().mode === "dark";
  const { showBanner, enableNotifications, permission, showIOSPrompt } = useAdminNotifications();

  // Force-logout all clients sharing a turn when that turn is closed (agents only)
  useEffect(() => {
    const role = localStorage.getItem("role");
    if (role?.toLowerCase() === "admin") return;
    const turnId = localStorage.getItem("Turn");
    if (!turnId) return;

    const doLogout = () => {
      localStorage.removeItem("name");
      localStorage.removeItem("ID");
      localStorage.removeItem("StoreID");
      localStorage.removeItem("role");
      localStorage.removeItem("Turn");
      localStorage.removeItem("BusinessID");
      localStorage.removeItem("ChainID");
      localStorage.removeItem("storeIds");
      navigate("/login");
    };

    const checkTurnClosed = async () => {
      const tid = localStorage.getItem("Turn");
      if (!tid) return;
      try {
        const { data } = await supabase
          .from("sales_turns")
          .select('"ClosedAt"')
          .eq('"TurnID"', parseInt(tid))
          .maybeSingle();
        if (data?.ClosedAt) doLogout();
      } catch {}
    };

    const channel = supabase
      .channel(`turn-watch-${turnId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sales_turns", filter: `TurnID=eq.${turnId}` }, checkTurnClosed)
      .subscribe();

    const poll = setInterval(checkTurnClosed, 60000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNavigate = (path) => {
    navigate(path);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    localStorage.removeItem("name");
    localStorage.removeItem("ID");
    localStorage.removeItem("StoreID");
    localStorage.removeItem("role");
    localStorage.removeItem("Turn");
    localStorage.removeItem("BusinessID");
    localStorage.removeItem("ChainID");
    localStorage.removeItem("storeIds");
    setLogoutDialog(false);
    navigate("/login");
  };

  if (location.pathname === "/login") return children;

  const sidebarProps = {
    onNavigate: handleNavigate,
    onLogout: () => setLogoutDialog(true),
    showBanner,
    enableNotifications,
    permission,
    showIOSPrompt,
    onOpenSearch: () => setSearchOpen(true),
  };

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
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
        <SidebarContent {...sidebarProps} />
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
        <SidebarContent {...sidebarProps} />
      </Drawer>

      {/* Main area */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        {/* Mobile top bar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            display: { md: "none" },
            bgcolor: isDark ? "rgba(26,29,37,0.85)" : "rgba(255,255,255,0.85)",
            backdropFilter: "blur(12px)",
            color: isDark ? "#e4e6ec" : "#111827",
            borderBottom: `1px solid ${isDark ? "#2e323e" : "#e8eaf0"}`,
          }}
        >
          <Toolbar sx={{ minHeight: 56 }}>
            <IconButton color="inherit" edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
            <Typography variant="h6" fontWeight={700} color="inherit">
              POS App
            </Typography>
          </Toolbar>
        </AppBar>

        <Box sx={{ flex: 1, p: { xs: 2, md: 3 }, overflowY: "auto", bgcolor: "background.default" }}>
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

      {/* IMEI Search Dialog */}
      <IMEISearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </Box>
  );
}
