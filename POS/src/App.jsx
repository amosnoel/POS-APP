import { useState } from 'react'
import reactLogo from './assets/react.svg'
import viteLogo from '/vite.svg'
import './App.css'
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import LoginPage from './components/Login';
import { AppBar } from '@mui/material';


function App() {
  const [count, setCount] = useState(0)

  return (
    <>
      <AppBar />
      <LoginPage />
    </>
  )
}

export default App
