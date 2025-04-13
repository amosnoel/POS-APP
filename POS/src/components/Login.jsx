import { useState } from 'react';
import {
  Container,
  Box,
  TextField,
  Button,
  Typography,
  Paper,
  AppBar,
  Toolbar,
  CssBaseline,
} from '@mui/material';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = (e) => {
    e.preventDefault();
    console.log('Email:', email);
    console.log('Password:', password);
    // You can call an API or auth service here
  };

  return (
    <>
      <CssBaseline />
      <AppBar position="fixed" color="black" elevation={0}>
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 0 }}>
            MyApp
          </Typography>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            User
          </Typography>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg">
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          minHeight="80vh"
        >
          <Paper elevation={4} sx={{ p: 4, borderRadius: 3, width: '100%' }}>
            <Typography variant="h4" align="center" gutterBottom>
              Welcome Back
            </Typography>
            <Typography variant="subtitle1" align="center" color="text.secondary" mb={3}>
              Please login to your account
            </Typography>

            <Box component="form" onSubmit={handleLogin} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <TextField
                label="Email"
                type="email"
                fullWidth
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <TextField
                label="Password"
                type="password"
                fullWidth
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="contained" size="large">
                Log In
              </Button>
            </Box>
          </Paper>
        </Box>
      </Container>
    </>
  );
}
