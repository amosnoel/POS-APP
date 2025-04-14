import {
    Box,
    Container,
    Drawer,
    Grid,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Paper,
    Typography,
    useMediaQuery,
    useTheme,
  } from "@mui/material";
  
  export const DashboardContainer = ({ children }) => {
    return <Box paddingBlock={{ xs: 3, md: 5 }}>{children}</Box>;
  };
  
  export const AppSection = ({ children }) => {
    return (
      <Container maxWidth={false} sx={{ "&:not(:last-child)": { mb: 3 } }}>
        <Grid container spacing={2}>
          {children}
        </Grid>
      </Container>
    );
  };
  
  export const AppTile = ({
    title = null,
    subtitle = null,
    icon = null,
    value = null,
    onClick = null,
    active = true,
  }) => {
    const theme = useTheme();
    const xs = useMediaQuery(theme.breakpoints.down("xs"));
    const sm = useMediaQuery(theme.breakpoints.down("sm"));
    const md = useMediaQuery(theme.breakpoints.down("md"));
    const lg = useMediaQuery(theme.breakpoints.down("lg"));
    const xl = useMediaQuery(theme.breakpoints.down("xl"));
  
    const width = xs ? 175 : sm ? 190 : md ? 250 : lg ? 300 : xl ? 300 : 300;
    return (
      <Grid item width={190}>
        <Box
          component={Paper}
          elevation={2}
          sx={{
            "&:hover": {
              bgcolor: active ? "light.dark" : "",
              cursor: active ? "pointer" : "default",
            },
          }}
          onClick={active ? onClick : null}
        >
          <Box id="header" height={40} padding={2}>
            {title && (
              <Typography
                component="div"
                fontSize="16px"
                fontWeight="bold"
                textTransform="uppercase"
                color={active ? "primary.main" : "dark.light"}
              >
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography
                component="div"
                fontSize="14px"
                fontWeight="bold"
                color={active ? "dark.main" : "dark.light"}
              >
                {subtitle}
              </Typography>
            )}
          </Box>
  
          <Box id="body" padding={2} display="flex" alignItems="center">
            {icon && <Box mr={2}>{icon}</Box>}
            {(value || value === 0) && (
              <Typography
                variant="h5"
                fontWeight="bold"
                color={active ? "dark.main" : "dark.light"}
              >
                {value}
              </Typography>
            )}
          </Box>
        </Box>
      </Grid>
    );
  };
  
  export const Sidebar = ({
    children,
    open,
    handleOnClose,
    permanent = false,
  }) => {
    return (
      <Drawer
        open={open}
        onClose={handleOnClose}
        variant={permanent ? "permanent" : "temporary"}
      >
        <Box width={250}>{children}</Box>
      </Drawer>
    );
  };
  
  export const SidebarGroup = ({ children }) => {
    return <List>{children}</List>;
  };
  
  export const SidebarItem = ({ onClick, icon, text }) => {
    return (
      <ListItem disablePadding>
        <ListItemButton onClick={onClick}>
          <ListItemIcon>{icon}</ListItemIcon>
          <ListItemText primary={text} />
        </ListItemButton>
      </ListItem>
    );
  };
  