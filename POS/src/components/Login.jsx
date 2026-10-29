import { useState } from "react";
import {
  Box, Typography, TextField, Button, CircularProgress,
  Alert, InputAdornment, IconButton,
} from "@mui/material";
import { Visibility, VisibilityOff, LoginOutlined } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { loginUser, getOrOpenStoreTurn } from "../services/api";
import { supabase } from "../lib/supabase";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await loginUser(username, password);
      if (!user.authenticated) {
        setError("Emri ose fjalëkalimi është i gabuar.");
        return;
      }
      localStorage.setItem("role", user.Role);
      localStorage.setItem("name", user.Name);
      localStorage.setItem("ID", user.ID);
      localStorage.setItem("StoreID", user.StoreID ?? "");
      localStorage.setItem("BusinessID", user.BusinessID ?? "");
      localStorage.setItem("ChainID", user.ChainID ?? "");

      const role = user.Role?.toLowerCase();

      // Cache the store IDs for this user's business so API queries can filter
      if (role === "superadmin") {
        localStorage.removeItem("storeIds");
      } else if (user.BusinessID) {
        try {
          const { data: bizStores } = await supabase
            .from("stores")
            .select('"StoreID"')
            .eq('"BusinessID"', user.BusinessID);
          localStorage.setItem("storeIds", JSON.stringify((bizStores ?? []).map((s) => s.StoreID)));
        } catch {
          if (user.StoreID) localStorage.setItem("storeIds", JSON.stringify([user.StoreID]));
        }
      } else if (user.StoreID) {
        localStorage.setItem("storeIds", JSON.stringify([user.StoreID]));
      } else {
        localStorage.removeItem("storeIds");
      }

      if (role === "superadmin") {
        localStorage.removeItem("Turn");
      } else if (role === "admin") {
        // Delete any turn the login RPC auto-created for admin — admin opens turns manually
        if (user.TurnID) {
          try { await supabase.from("sales_turns").delete().eq('"TurnID"', user.TurnID); } catch {}
        }
        localStorage.removeItem("Turn");
      } else if (user.StoreID) {
        // Join existing store turn (or open one), deduplicating any auto-created per-user turns
        try {
          const storeTurn = await getOrOpenStoreTurn(user.StoreID, user.ID);
          if (storeTurn?.TurnID) localStorage.setItem("Turn", storeTurn.TurnID);
          else localStorage.removeItem("Turn");
        } catch {
          if (user.TurnID) localStorage.setItem("Turn", user.TurnID);
          else localStorage.removeItem("Turn");
        }
      } else {
        localStorage.removeItem("Turn");
      }
      setTimeout(() => navigate("/"), 300);
    } catch (err) {
      setError(err.message || "Gabim gjatë hyrjes. Provoni përsëri.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "#f5f6fa",
        backgroundImage: "radial-gradient(900px 500px at 50% -10%, rgba(79,70,229,0.12), transparent 70%)",
        p: 2,
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: 420,
          bgcolor: "#fff",
          borderRadius: 5,
          border: "1px solid #e8eaf0",
          p: 4,
          boxShadow: "0 12px 40px rgba(16,24,40,0.08)",
        }}
      >
        {/* Header */}
        <Box sx={{ mb: 4, textAlign: "center" }}>
          <Box
            sx={{
              width: 48, height: 48, borderRadius: 2, bgcolor: "#4f46e5", boxShadow: "0 8px 20px rgba(79,70,229,0.35)",
              display: "flex", alignItems: "center", justifyContent: "center",
              mx: "auto", mb: 2,
            }}
          >
            <LoginOutlined sx={{ color: "#fff", fontSize: 24 }} />
          </Box>
          <Typography variant="h5" fontWeight={700} color="#0f172a">
            POS App
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Hyni në llogarinë tuaj
          </Typography>
        </Box>

        {/* Form */}
        <Box component="form" onSubmit={handleLogin}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>
              {error}
            </Alert>
          )}

          <TextField
            label="Username"
            fullWidth
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            sx={{ mb: 2 }}
            autoComplete="username"
            inputProps={{ style: { fontFamily: "monospace" } }}
          />

          <TextField
            label="Fjalëkalimi"
            type={showPassword ? "text" : "password"}
            fullWidth
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            sx={{ mb: 3 }}
            autoComplete="current-password"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setShowPassword((v) => !v)} edge="end">
                    {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            disabled={loading || !username || !password}
            sx={{ py: 1.25, fontSize: 15 }}
          >
            {loading ? <CircularProgress size={22} color="inherit" /> : "Hyr"}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
