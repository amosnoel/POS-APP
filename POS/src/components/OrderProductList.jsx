import { memo, useEffect, useMemo, useState } from "react";
import { PhoneIphone } from "@mui/icons-material";
import { Box, Chip, List, ListItemButton, ListItemText, Typography } from "@mui/material";
import LoadMore from "./LoadMore";
import { matchesSearch } from "../utils/search";

const PAGE = 50;

// Memoized so typing elsewhere on the Create Order form doesn't re-filter or redraw it.
function OrderProductList({ products, search, stores, isAdmin, orderStoreId, onSelect }) {
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [search]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    // Many units share a name, so run the fuzzy match once per distinct name.
    const nameCache = new Map();
    const nameMatches = (name) => {
      if (!nameCache.has(name)) nameCache.set(name, matchesSearch(name, search));
      return nameCache.get(name);
    };
    return products.filter((p) => nameMatches(p.Name) || p.IMEI?.toLowerCase().includes(q));
  }, [products, search]);

  return (
    <List sx={{ overflow: "auto", maxHeight: "65vh" }}>
      {filtered.slice(0, limit).map((product) => {
        const otherStore = isAdmin && orderStoreId != null && String(product.StoreID) !== String(orderStoreId);
        return (
          <ListItemButton
            key={product.ID}
            onClick={() => onSelect(product)}
            sx={{ mb: 1, border: "1px solid", borderColor: "divider", borderRadius: 2, opacity: otherStore ? 0.5 : 1 }}
          >
            <PhoneIphone sx={{ mr: 1.5, color: "text.secondary" }} fontSize="small" />
            <ListItemText
              primary={
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                  <Typography fontWeight={600} fontSize={14}>{product.Name}</Typography>
                  {isAdmin && (
                    <Chip size="small" variant="outlined" label={stores.find((s) => String(s.StoreID) === String(product.StoreID))?.StoreName ?? `#${product.StoreID}`} sx={{ height: 18, fontSize: 11 }} />
                  )}
                </Box>
              }
              secondary={`${product.SalePrice} ${product.Currency} · ${product.Color || ""} · ${product.Condition || "I ri"} · IMEI: ${product.IMEI || "—"}`}
            />
          </ListItemButton>
        );
      })}
      <LoadMore shown={Math.min(limit, filtered.length)} total={filtered.length} onClick={() => setLimit((n) => n + PAGE)} />
      {filtered.length === 0 && (
        <Typography color="text.secondary" fontSize={14} sx={{ p: 2, textAlign: "center" }}>
          Nuk u gjet asnjë produkt.
        </Typography>
      )}
    </List>
  );
}

export default memo(OrderProductList);
