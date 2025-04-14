import axios from "axios";
import { useEffect, useState } from "react";
import {
  Cancel,
  GroupAddOutlined,
  MyLocation,
  People,
  PeopleAltOutlined,
  Route,
} from "@mui/icons-material";

import { Box, Grid, Typography, Paper, useMediaQuery } from "@mui/material";
import { AppSection, AppTile, DashboardContainer } from "./Dashboard";
import { useNavigate } from "react-router-dom";




const AdminHome = () => {
  const [loading, setLoading] = useState(true);
  const [usersCount, setUsersCount] = useState(0);

  const [activeIndex, setActiveIndex] = useState(
    () => parseInt(sessionStorage.getItem("activeIndex")) || 0
  );
  const [prevIndex, setPrevIndex] = useState(
    () => parseInt(sessionStorage.getItem("prevIndex")) || 0
  );

  const navigate = useNavigate()



  const handleNavigation = (newIndex) => {
    sessionStorage.setItem("prevIndex", activeIndex);
    sessionStorage.setItem("activeIndex", newIndex);
    setPrevIndex(activeIndex);
    setActiveIndex(newIndex);
  };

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
            subtitle="3V Fejzo"
            icon={<People fontSize="large" color="primary" />}
            value="1"
            onClick={() => navigate("/users")}
          />

          <AppTile
            title="Objektivat e agjentëve"
            icon={<MyLocation fontSize="large" color="dark" />}
            onClick={() => navigate("/targets")}
            active={false}
          />
        </AppSection>

        <AppSection>
          <AppTile
            title="Planet e vizitave"
            icon={<Route fontSize="large" color="primary" />}
            onClick={() => navigate("/routes")}
          />
          <AppTile
            title="Aryset e refuzimit"
            icon={<Cancel fontSize="large" color="primary" />}
            onClick={() => navigate("/rejections")}
          />
        </AppSection>

      </DashboardContainer>
    </>
  );
};

export default AdminHome;
