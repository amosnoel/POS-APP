import { Box, Typography } from "@mui/material";

export default function PageHeader({ title, subtitle, action, children }) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        mb: 3,
        flexWrap: "wrap",
        gap: 1.5,
      }}
    >
      <Box>
        <Typography variant="h5" fontWeight={700} color="text.primary" lineHeight={1.2}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" mt={0.25}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {(action || children) && <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>{action}{children}</Box>}
    </Box>
  );
}
