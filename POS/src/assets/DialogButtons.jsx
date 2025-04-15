import { Check, Close, Save } from "@mui/icons-material";
import { Button } from "@mui/material";

export const ConfirmButton = ({
  label,
  onClick,
  isDangerous = false,
  isSave = false,
  ...props
}) => {
  return (
    <Button
      type="submit"
      variant="outlined"
      color={isDangerous ? "error" : "success"}
      endIcon={isSave ? <Save /> : <Check />}
      onClick={onClick}
      {...props}
    >
      {label}
    </Button>
  );
};

export const CloseButton = ({ label, onClose, ...props }) => {
  return (
    <Button
      variant="text"
      color="dark"
      endIcon={<Close />}
      onClick={onClose}
      {...props}
    >
      {label}
    </Button>
  );
};
