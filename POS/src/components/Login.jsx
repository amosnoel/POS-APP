import { useState } from "react";
import {
  Box,
  Typography,
  FormControl,
  Input,
  InputLabel,
  InputAdornment,
  Button,
  CircularProgress,
  Alert,
  Container,
  Divider,
} from "@mui/material";
import { Person, Lock, LoginOutlined } from "@mui/icons-material";
import { Snackbar } from "@mui/material";
import axios from "axios";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginResponse, setLoginResponse] = useState({
    loading: false,
    error: "",
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success", // 'success' | 'error' | 'warning' | 'info'
  });   

  const navigate = useNavigate();

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      handleLogin(e);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginResponse({ loading: true, error: "" });

    try {
      console.log("Sending Data:", { username, password });

      const res = await axios.post("http://127.0.0.1:5000/login", {
        username,
        password,
      });

      const user = res.data;
      console.log("Res Data", res.data);

      if (user.authenticated) {
        localStorage.setItem("role", res.data.Role);
        localStorage.setItem("name", res.data.Name);
        localStorage.setItem("ID", res.data.ID);
        localStorage.setItem("StoreID", res.data.StoreID);
        localStorage.setItem("Turn", res.data.TurnID)

        setSnackbar({
          open: true,
          message: "Login successful! Redirecting...",
          severity: "success",
        });

        navigate("/");
      } else {
        setSnackbar({
          open: true,
          message: "Invalid credentials, please try again.",
          severity: "error",
        });
      }
    } catch (error) {
      const errorMessage =
        error.response && error.response.data && error.response.data.message
          ? error.response.data.message
          : "Error logging in. Please try again.";

      setSnackbar({
        open: true,
        message: errorMessage,
        severity: "error",
      });
    } finally {
      setLoginResponse({ loading: false, error: "" });
    }
  };

  return (
    <Container maxWidth="lg">
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        paddingBlock="calc(1rem + 10vh)"
      >
        <Box
          display="flex"
          flexDirection="column"
          maxWidth={500}
          width="100%"
          border="1px solid lightgray"
          borderRadius={2}
          boxShadow="0 2px 10px lightgray"
          backgroundColor="#fff"
        >
          <Typography
            variant="h6"
            paddingInline={3}
            paddingBlock={2}
            color="black"
          >
            Plotësoni kredencialet
          </Typography>

          <Divider />

          <Box component="form" paddingInline={3} paddingBlock={2}>
            <FormControl size="small" fullWidth variant="standard">
              <InputLabel htmlFor="username">Emri</InputLabel>
              <Input
                id="username"
                name="username"
                type="text"
                value={username}
                onInput={(e) => setUsername(e.target.value)}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                startAdornment={
                  <InputAdornment position="start">
                    <Person />
                  </InputAdornment>
                }
              />
            </FormControl>

            <Box marginBottom={2} />

            <FormControl size="small" fullWidth variant="standard">
              <InputLabel htmlFor="password">Fjalëkalimi</InputLabel>
              <Input
                id="password"
                name="password"
                type="password"
                value={password}
                onInput={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                startAdornment={
                  <InputAdornment position="start">
                    <Lock />
                  </InputAdornment>
                }
              />
            </FormControl>

            {loginResponse.error && (
              <Box>
                <Alert severity="error" sx={{ mt: 2 }}>
                  {loginResponse.error}
                </Alert>
              </Box>
            )}

            <Box display="flex" justifyContent="center" marginTop={4}>
              {loginResponse.loading ? (
                <CircularProgress />
              ) : (
                <Button
                  type="submit"
                  variant="contained"
                  color="success"
                  sx={{ px: 5 }}
                  endIcon={<LoginOutlined />}
                  onClick={handleLogin}
                  disabled={username === "" || password === ""}
                >
                  Hyr
                </Button>
              )}
            </Box>
          </Box>
        </Box>
      </Box>
      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
