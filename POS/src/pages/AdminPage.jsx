import axios from "axios";
import { useEffect, useState } from "react";
import {
  Cancel,
  GroupAddOutlined,
  Inventory,
  Inventory2Outlined,
  LocalShipping,
  LockClock,
  MyLocation,
  People,
  PeopleAltOutlined,
  PhoneAndroid,
  ProductionQuantityLimits,
  Route,
  Shop,
  ShoppingCart,
  Store,
} from "@mui/icons-material";
import CurrencyExchangeIcon from '@mui/icons-material/CurrencyExchange';

import { Box, Grid, Typography, Paper, useMediaQuery } from "@mui/material";
import { AppSection, AppTile, DashboardContainer } from "./Dashboard";
import { useNavigate } from "react-router-dom";

const AdminHome = () => {
  const [loading, setLoading] = useState(true);
  const [usersCount, setUsersCount] = useState(0);

  const navigate = useNavigate();

  const getUsersCount = async () => {
    try {
      const response = await axios.get("/users/get?returnCount=true");
      setUsersCount(response.data);
    } catch (err) {
      console.error("Failed to fetch user count", err);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      await getUsersCount();
      setLoading(false);
    };
    fetchData();
  }, []);

  return (
    <>
      <DashboardContainer>
        <AppSection>
          <AppTile
            title="Përdoruesit"
            subtitle="Kompania"
            icon={<People fontSize="large" color="primary" />}
            value="1"
            onClick={() => navigate("/users")}
          />

          <AppTile
            title="Dyqanet"
            icon={<Store fontSize="large" color="primary" />}
            onClick={() => navigate("/stores")}
          />
          <AppTile
            title="Kerkesat"
            icon={<Cancel fontSize="large" color="primary" />}
            onClick={() => navigate("/requests")}
          />

          <AppTile
            title="Furnizim"
            icon={<LocalShipping fontSize="large" color="primary" />}
            onClick={() => navigate("/supply")}
          />

          <AppTile
            title="Produktet"
            icon={<Inventory2Outlined fontSize="large" color="primary" />}
            onClick={() => navigate("/products")}
          />

          <AppTile
            title="Porosi"
            icon={<ShoppingCart fontSize="large" color="primary" />}
            onClick={() => navigate("/orders")}
          />
        </AppSection>
        <AppSection>
        <AppTile
            title="Turnet"
            icon={<LockClock fontSize="large" color="primary" />}
            onClick={() => navigate("/turn")}
          />
          <AppTile
            title="Levizje Stoku"
            icon={<CurrencyExchangeIcon fontSize="large" color="primary" />}
            onClick={() => navigate("/stockmove")}
          />
          <AppTile
            title="Modelet"
            icon={<PhoneAndroid fontSize="large" color="primary" />}
            onClick={() => navigate("/models")}
          />

        </AppSection>
      </DashboardContainer>
    </>
  );
};

export default AdminHome;
