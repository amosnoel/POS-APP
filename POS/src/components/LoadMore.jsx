import { Box, Button } from "@mui/material";

export default function LoadMore({ shown, total, onClick, disabled }) {
  if (shown >= total) return null;
  return (
    <Box sx={{ textAlign: "center", py: 1.5 }}>
      <Button onClick={onClick} disabled={disabled}>
        Shfaq më shumë ({shown} nga {total})
      </Button>
    </Box>
  );
}
