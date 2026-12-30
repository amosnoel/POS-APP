import { Fragment, useState, useEffect, useMemo, useDeferredValue } from "react";
import { useLocation } from "react-router-dom";
import useSubmitLock from "../hooks/useSubmitLock";
import {
  Table, TableHead, TableRow, TableCell, TableBody, Typography,
  TableContainer, CircularProgress, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, MenuItem,
  Box, Card, CardContent, Chip, Snackbar, Alert, TextField, InputAdornment, List, Autocomplete,
  Popover, Checkbox, FormControlLabel, Divider,
} from "@mui/material";
import { ArrowDownward, ArrowUpward, ChangeCircle, Download, FilterAlt, MoveDown, PictureAsPdf, Search, Sort } from "@mui/icons-material";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtDate, fmtDateTime } from "../lib/date";
import { getProducts, getChainProducts, getStores, getSupply, createRequest, downloadStockExcel, getPhoneModels, getUsers, transferProduct } from "../services/api";
import PageHeader from "../components/PageHeader";
import LoadMore from "../components/LoadMore";
import { matchesSearch, matchesAny } from "../utils/search";

const PAGE = 50; // rows drawn per store (and in the swap dialog) before "show more"

const storageValue = (p) => p.Storage || "—";
const conditionValue = (p) => p.Condition || "I ri";

// Excel-style column header: click to sort and/or pick which values to show.
function ColumnHeader({ label, active, sortDir, onSort, options, selected, onSelect, range, onRange }) {
  const [anchor, setAnchor] = useState(null);
  const filtered = (options && selected) || (range && (range.min !== "" || range.max !== ""));
  return (
    <TableCell>
      <Box
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, cursor: "pointer", userSelect: "none" }}
      >
        {label}
        {active && (sortDir === "asc" ? <ArrowUpward sx={{ fontSize: 14 }} /> : <ArrowDownward sx={{ fontSize: 14 }} />)}
        <FilterAlt sx={{ fontSize: 15, color: filtered ? "primary.main" : "text.disabled" }} />
      </Box>
      <Popover open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        <Box sx={{ p: 1.5, minWidth: 200, maxWidth: 260 }}>
          <Button size="small" fullWidth startIcon={<ArrowUpward fontSize="small" />} onClick={() => { onSort("asc"); setAnchor(null); }}
            sx={{ justifyContent: "flex-start" }}>Rendit nga më e vogla</Button>
          <Button size="small" fullWidth startIcon={<ArrowDownward fontSize="small" />} onClick={() => { onSort("desc"); setAnchor(null); }}
            sx={{ justifyContent: "flex-start" }}>Rendit nga më e madhja</Button>
          {active && <Button size="small" fullWidth color="inherit" onClick={() => { onSort(null); setAnchor(null); }}
            sx={{ justifyContent: "flex-start" }}>Hiq renditjen</Button>}
          <Divider sx={{ my: 1 }} />
          {options && (
            <Box sx={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column" }}>
              {options.map((o) => (
                <FormControlLabel
                  key={o}
                  label={o}
                  control={
                    <Checkbox
                      size="small"
                      checked={!selected || selected.has(o)}
                      onChange={(e) => {
                        const next = new Set(selected || options);
                        e.target.checked ? next.add(o) : next.delete(o);
                        onSelect(next.size === options.length ? null : next);
                        setAnchor(null);
                      }}
                    />
                  }
                />
              ))}
            </Box>
          )}
          {range && (
            <Box sx={{ display: "flex", gap: 1 }}>
              <TextField size="small" type="number" label="Min" value={range.min}
                onChange={(e) => onRange({ ...range, min: e.target.value })} />
              <TextField size="small" type="number" label="Max" value={range.max}
                onChange={(e) => onRange({ ...range, max: e.target.value })} />
            </Box>
          )}
          {filtered && (
            <Button size="small" fullWidth color="inherit" sx={{ mt: 1 }}
              onClick={() => { options ? onSelect(null) : onRange({ min: "", max: "" }); setAnchor(null); }}>
              Pastro filtrin
            </Button>
          )}
        </Box>
      </Popover>
    </TableCell>
  );
}

export default function ProductsPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const myStoreId = localStorage.getItem("StoreID");
  // Admins see what the product cost (Price); agents see what to sell it for
  // (SalePrice) — agents shouldn't see purchase cost / margin.
  const displayPrice = (p) => (isAdmin ? p?.Price ?? p?.SalePrice ?? 0 : p?.SalePrice ?? p?.Price ?? 0);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const suppliesById = useMemo(() => new Map(supplies.map((s) => [s.ID, s])), [supplies]);
  const supplyDate = (product) => suppliesById.get(product.SupplierID)?.Date;
  const [phoneModels, setPhoneModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [targetProductId, setTargetProductId] = useState("");
  const [chainProducts, setChainProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [dialogSearch, setDialogSearch] = useState("");
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
  const [transferDialog, setTransferDialog] = useState({ open: false, product: null, targetStoreId: "", submitting: false });
  const [groupByModel, setGroupByModel] = useState(false);
  // Store picked on the dashboard; null shows every store.
  const [onlyStore, setOnlyStore] = useState(useLocation().state?.store ?? null);

  // Filters
  const [brandFilter, setBrandFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [imeiFilter, setImeiFilter] = useState("");
  const [colSort, setColSort] = useState(null); // { key: "Storage"|"Condition"|"Price", dir }
  const [storageSel, setStorageSel] = useState(null); // null = all values
  const [conditionSel, setConditionSel] = useState(null);
  const [priceRange, setPriceRange] = useState({ min: "", max: "" });

  useEffect(() => {
    Promise.all([getProducts(), getStores(), getSupply(), getPhoneModels(), getUsers()])
      .then(([p, s, sup, models, u]) => {
        setProducts(p);
        setStores(s);
        setSupplies(sup);
        setPhoneModels(models);
        setUsers(u);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleOpenDialog = async (product) => {
    setSelectedProduct(product);
    setTargetProductId("");
    setOpenDialog(true);
    // Load chain-wide products (includes sibling businesses in the same chain)
    try {
      const cp = await getChainProducts();
      setChainProducts(cp);
    } catch {
      setChainProducts(products); // fallback to own-business products
    }
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedProduct(null);
    setTargetProductId("");
    setDialogSearch("");
  };

  const handleSubmitRequest = useSubmitLock(async () => {
    if (!targetProductId || !selectedProduct) return;
    const userId = parseInt(localStorage.getItem("ID"));
    const product2 = chainProducts.find((p) => p.ID === parseInt(targetProductId));
    try {
      await createRequest({
        admin_id: userId,
        user_id: userId,
        product1_id: selectedProduct.ID,
        product2_id: parseInt(targetProductId),
        product1_name: selectedProduct.Name,
        product1_imei: selectedProduct.IMEI ?? null,
        product2_name: product2?.Name ?? null,
        product2_imei: product2?.IMEI ?? null,
      });
      setSnackbar({ open: true, message: "Kërkesa u dërgua me sukses!", severity: "success" });
      handleCloseDialog();
    } catch (err) {
      setSnackbar({ open: true, message: "Dështoi kërkesa: " + err.message, severity: "error" });
    }
  });

  const handleConfirmTransfer = useSubmitLock(async () => {
    const { product, targetStoreId } = transferDialog;
    if (!product || !targetStoreId) return;
    setTransferDialog((d) => ({ ...d, submitting: true }));
    try {
      await transferProduct(product.ID, parseInt(targetStoreId));
      setSnackbar({ open: true, message: "Produkti u transferua me sukses!", severity: "success" });
      setTransferDialog({ open: false, product: null, targetStoreId: "", submitting: false });
      const updated = await getProducts();
      setProducts(updated);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
      setTransferDialog((d) => ({ ...d, submitting: false }));
    }
  });

  const handleDownloadStock = async () => {
    try {
      await downloadStockExcel(onlyStore?.StoreID);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim gjatë shkarkimit.", severity: "error" });
    }
  };

  const buildStockGrouped = () => {
    const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
    const storeId = myStoreId || onlyStore?.StoreID;
    const allProducts = storeId
      ? products.filter((p) => String(p.StoreID) === String(storeId))
      : products;

    const groupBy = (list, keyFn, rowFn) => {
      const map = {};
      for (const p of list) {
        const k = keyFn(p);
        if (!map[k]) map[k] = { ...p, count: 0, colors: new Set(), stores: new Set() };
        map[k].count++;
        if (p.Color) map[k].colors.add(p.Color);
        if (p.stores?.StoreName) map[k].stores.add(p.stores.StoreName);
      }
      return Object.values(map).sort((a, b) => (a.Name || "").localeCompare(b.Name || "")).map(rowFn);
    };

    const phones = allProducts.filter(isPhone);
    const accs   = allProducts.filter((p) => !isPhone(p));

    const phoneRows = groupBy(
      phones,
      (p) => `${p.Name}||${p.Storage || ""}||${p.Condition || "I ri"}`,
      (g) => [g.Name || "—", g.Storage || "—", g.count, g.Condition || "I ri"]
    );
    const accRows = groupBy(
      accs,
      (p) => `${p.Name}||${p.Condition || "I ri"}`,
      (g) => [g.Name || "—", g.count, g.Condition || "I ri"]
    );

    return { phoneRows, accRows, phoneCount: phones.length, accCount: accs.length };
  };

  const dateStr = fmtDate(new Date().toISOString()).replace(/\//g, "-");

  const handleDownloadPhonesPdf = () => {
    const { phoneRows, phoneCount } = buildStockGrouped();
    const doc = new jsPDF();
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text("Stoku — Telefona", 14, 18);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Data: ${fmtDateTime(new Date().toISOString())}   Gjithsej: ${phoneCount} telefona`, 14, 26);
    autoTable(doc, {
      startY: 32,
      head: [["Modeli", "Kapaciteti", "Sasia", "Gjendja"]],
      body: phoneRows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
      margin: { left: 14, right: 14 },
    });
    doc.save(`stoku_telefona_${dateStr}.pdf`);
  };

  const handleDownloadAccPdf = () => {
    const { accRows, accCount } = buildStockGrouped();
    const doc = new jsPDF();
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text("Stoku — Aksesorë", 14, 18);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Data: ${fmtDateTime(new Date().toISOString())}   Gjithsej: ${accCount} aksesorë`, 14, 26);
    autoTable(doc, {
      startY: 32,
      head: [["Emri", "Sasia", "Gjendja"]],
      body: accRows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [16, 150, 72] },
      margin: { left: 14, right: 14 },
    });
    doc.save(`stoku_aksesoret_${dateStr}.pdf`);
  };

  const handleDownloadStoreInventoryPdf = (store) => {
    const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
    const list = products
      .filter((p) => p.StoreID === store.StoreID && isPhone(p))
      .sort((a, b) => (a.Name || "").localeCompare(b.Name || ""));
    const doc = new jsPDF();
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text(`Inventari i Telefonave — ${store.StoreName}`, 14, 18);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Data: ${fmtDateTime(new Date().toISOString())}   Gjithsej: ${list.length} telefona`, 14, 26);
    autoTable(doc, {
      startY: 32,
      head: [["Nr", "Emri", "IMEI", isAdmin ? "Çmimi Blerjes" : "Çmimi Shitjes", "Ngjyra", "Memoria", "Gjendja", "Furnitori", "Furnizuar më"]],
      body: list.map((p, i) => [
        i + 1,
        p.Name || "—",
        p.IMEI || "—",
        `${displayPrice(p)} ${p.Currency ?? ""}`.trim() || "—",
        p.Color || "—",
        p.Storage || "—",
        p.Condition || "—",
        suppliesById.get(p.SupplierID)?.SupplierName ?? "—",
        supplyDate(p) ? fmtDate(supplyDate(p)) : "—",
      ]),
      styles: { fontSize: 7 },
      headStyles: { fillColor: [124, 58, 237] },
      margin: { left: 14, right: 14 },
    });
    doc.save(`inventari_telefonave_${store.StoreName.replace(/\s/g, "_")}_${dateStr}.pdf`);
  };

  // Unique brands from phone_models
  const brands = useMemo(() => [...new Set(phoneModels.map((m) => m.brand))].sort(), [phoneModels]);

  // Typing stays responsive: the (expensive) list filtering runs on deferred values.
  const deferredName = useDeferredValue(nameFilter);
  const deferredImei = useDeferredValue(imeiFilter);

  // Filter every store's products once per filter change (not once per render/store).
  const filteredByStore = useMemo(() => {
    const brandModelNames = brandFilter
      ? new Set(phoneModels.filter((m) => m.brand === brandFilter).map((m) => m.model_name))
      : null;
    const imeiQuery = deferredImei.toLowerCase();
    const minPrice = priceRange.min === "" ? null : Number(priceRange.min);
    const maxPrice = priceRange.max === "" ? null : Number(priceRange.max);
    // Many units share a name, so run the fuzzy match once per distinct name.
    const nameCache = new Map();
    const nameMatches = (name) => {
      if (!nameCache.has(name)) nameCache.set(name, matchesSearch(name, deferredName));
      return nameCache.get(name);
    };
    const byStore = new Map();
    for (const p of products) {
      if (brandModelNames && !brandModelNames.has(p.Name)) continue;
      if (deferredName && !nameMatches(p.Name)) continue;
      if (imeiQuery && !p.IMEI?.toLowerCase().includes(imeiQuery)) continue;
      if (storageSel && !storageSel.has(storageValue(p))) continue;
      if (conditionSel && !conditionSel.has(conditionValue(p))) continue;
      if (minPrice !== null || maxPrice !== null) {
        const price = Number(displayPrice(p));
        if (minPrice !== null && price < minPrice) continue;
        if (maxPrice !== null && price > maxPrice) continue;
      }
      if (!byStore.has(p.StoreID)) byStore.set(p.StoreID, []);
      byStore.get(p.StoreID).push(p);
    }
    return byStore;
  }, [products, phoneModels, brandFilter, deferredName, deferredImei, storageSel, conditionSel, priceRange, isAdmin]);

  const [limits, setLimits] = useState({}); // rows shown per store
  useEffect(() => { setLimits({}); }, [filteredByStore]);
  const [dialogLimit, setDialogLimit] = useState(PAGE);
  useEffect(() => { setDialogLimit(PAGE); }, [dialogSearch, openDialog]);

  const sortValue = (p) =>
    colSort.key === "Price" ? Number(displayPrice(p)) : colSort.key === "Storage" ? storageValue(p) : conditionValue(p);
  const applyColSort = (list) => {
    if (!colSort) return list;
    const m = colSort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const x = sortValue(a), y = sortValue(b);
      return m * (typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }));
    });
  };
  const storageOptions = useMemo(
    () => [...new Set(products.map(storageValue))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [products]
  );
  const conditionOptions = useMemo(() => [...new Set(products.map(conditionValue))].sort(), [products]);

  const visibleStores = !isAdmin
    ? stores.filter((s) => String(s.StoreID) === String(myStoreId))
    : onlyStore ? stores.filter((s) => s.StoreID === onlyStore.StoreID) : stores;
  const anyFilterActive = brandFilter || nameFilter || imeiFilter || storageSel || conditionSel || priceRange.min !== "" || priceRange.max !== "";

  const totalVisible = visibleStores.reduce((sum, store) => sum + (filteredByStore.get(store.StoreID)?.length ?? 0), 0);

  // Memoized: typing in a search box must not redraw every row. The tables follow
  // on the deferred render, when filteredByStore changes.
  const storeTables = useMemo(() => (
    loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        visibleStores.map((store) => {
          const filtered = filteredByStore.get(store.StoreID) ?? [];
          const isPhoneRow = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
          // Cluster identical phone models together — "17 Pro Max" all in a
          // row, then "17 Pro", etc. — and leave accessories out of this
          // view entirely; grouping by exact name isn't useful for them.
          const rows = groupByModel
            ? applyColSort(filtered.filter(isPhoneRow)).sort((a, b) =>
                (a.Name || "").localeCompare(b.Name || "") || (colSort ? 0 : (a.Storage || "").localeCompare(b.Storage || ""))
              )
            : applyColSort(filtered);
          const limit = limits[store.StoreID] ?? PAGE;
          let lastModel = null;
          const groupCounts = new Map();
          if (groupByModel) rows.forEach((p) => groupCounts.set(p.Name, (groupCounts.get(p.Name) ?? 0) + 1));
          return (
            <Box key={store.StoreID} sx={{ mb: 3 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5, flexWrap: "wrap" }}>
                <Typography fontWeight={700} fontSize={16} color="text.primary">
                  {store.StoreName}
                </Typography>
                <Chip label={groupByModel ? `${rows.length} telefona` : `${filtered.length} produkte`} size="small" variant="outlined" />
                <Box sx={{ flex: 1 }} />
                <Button
                  size="small"
                  variant="outlined"
                  color="secondary"
                  startIcon={<PictureAsPdf fontSize="small" />}
                  onClick={() => handleDownloadStoreInventoryPdf(store)}
                >
                  Inventari i Telefonave (me IMEI)
                </Button>
              </Box>
              <Card>
                <CardContent sx={{ p: 0 }}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>NR</TableCell>
                          <TableCell>Emri</TableCell>
                          <TableCell sx={{ fontFamily: "monospace" }}>IMEI</TableCell>
                          <ColumnHeader
                            label={isAdmin ? "Çmimi Blerjes" : "Çmimi Shitjes"}
                            active={colSort?.key === "Price"} sortDir={colSort?.dir}
                            onSort={(dir) => setColSort(dir ? { key: "Price", dir } : null)}
                            range={priceRange} onRange={setPriceRange}
                          />
                          <TableCell>Ngjyra</TableCell>
                          <ColumnHeader
                            label="Memoria"
                            active={colSort?.key === "Storage"} sortDir={colSort?.dir}
                            onSort={(dir) => setColSort(dir ? { key: "Storage", dir } : null)}
                            options={storageOptions} selected={storageSel} onSelect={setStorageSel}
                          />
                          <ColumnHeader
                            label="Gjendja"
                            active={colSort?.key === "Condition"} sortDir={colSort?.dir}
                            onSort={(dir) => setColSort(dir ? { key: "Condition", dir } : null)}
                            options={conditionOptions} selected={conditionSel} onSelect={setConditionSel}
                          />
                          <TableCell>Furnitori</TableCell>
                          <TableCell>Furnizuar më</TableCell>
                          <TableCell />
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.slice(0, limit).map((product) => {
                          const showGroupHeader = groupByModel && isPhoneRow(product) && product.Name !== lastModel;
                          if (showGroupHeader) lastModel = product.Name;
                          const groupCount = showGroupHeader ? groupCounts.get(product.Name) : 0;
                          return (
                          <Fragment key={product.ID}>
                            {showGroupHeader && (
                              <TableRow>
                                <TableCell colSpan={10} sx={{ bgcolor: "action.hover", fontWeight: 700, py: 0.75 }}>
                                  {product.Name || "—"} ({groupCount})
                                </TableCell>
                              </TableRow>
                            )}
                          <TableRow>
                            <TableCell sx={{ color: "text.secondary" }}>{product.ID}</TableCell>
                            <TableCell sx={{ fontWeight: 500 }}>{product.Name}</TableCell>
                            <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>
                              {product.IMEI || "—"}
                            </TableCell>
                            <TableCell>{displayPrice(product)} {product.Currency}</TableCell>
                            <TableCell>{product.Color || "—"}</TableCell>
                            <TableCell>{product.Storage || "—"}</TableCell>
                            <TableCell>{product.Condition || "I ri"}</TableCell>
                            <TableCell sx={{ color: "text.secondary" }}>
                              {suppliesById.get(product.SupplierID)?.SupplierName ?? "—"}
                            </TableCell>
                            <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                              {supplyDate(product) ? fmtDate(supplyDate(product)) : "—"}
                            </TableCell>
                            <TableCell align="right">
                              <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<ChangeCircle fontSize="small" />}
                                  onClick={() => handleOpenDialog(product)}
                                >
                                  Ndrysho
                                </Button>
                                {stores.length > 1 && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="secondary"
                                    startIcon={<MoveDown fontSize="small" />}
                                    onClick={() => setTransferDialog({ open: true, product, targetStoreId: "", submitting: false })}
                                  >
                                    Transfero
                                  </Button>
                                )}
                              </Box>
                            </TableCell>
                          </TableRow>
                          </Fragment>
                          );
                        })}
                        {rows.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={9} align="center" sx={{ py: 3, color: "text.secondary" }}>
                              {groupByModel
                                ? "Nuk ka telefona në këtë dyqan."
                                : anyFilterActive ? "Nuk ka produkte që përputhen me filtrat." : "Nuk ka produkte në këtë dyqan."}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <LoadMore shown={Math.min(limit, rows.length)} total={rows.length}
                    onClick={() => setLimits((l) => ({ ...l, [store.StoreID]: limit + PAGE }))} />
                </CardContent>
              </Card>
            </Box>
          );
        })
      )
  ), [loading, products, stores, suppliesById, filteredByStore, limits, groupByModel, colSort, priceRange,
      storageSel, conditionSel, storageOptions, conditionOptions, !!anyFilterActive, onlyStore]);

  return (
    <Box>
      <PageHeader
        title="Produktet"
        subtitle={`${totalVisible} produkte${anyFilterActive ? " (filtruara)" : " gjithsej"}`}
      >
        <Button variant="outlined" startIcon={<Download />} onClick={handleDownloadStock}>
          Excel
        </Button>
        <Button variant="outlined" color="primary" startIcon={<PictureAsPdf />} onClick={handleDownloadPhonesPdf}>
          PDF Telefona
        </Button>
        <Button variant="outlined" color="success" startIcon={<PictureAsPdf />} onClick={handleDownloadAccPdf}>
          PDF Aksesorë
        </Button>
        <Button
          variant={groupByModel ? "contained" : "outlined"}
          startIcon={<Sort />}
          onClick={() => setGroupByModel((v) => !v)}
        >
          Grupo sipas Modelit
        </Button>
      </PageHeader>

      {/* Filter bar */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              label="Marka" select value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              sx={{ flex: "1 1 140px" }}
            >
              <MenuItem value="">Të gjitha markat</MenuItem>
              {brands.map((b) => <MenuItem key={b} value={b}>{b}</MenuItem>)}
            </TextField>
            <Autocomplete
              freeSolo
              options={phoneModels}
              inputValue={nameFilter}
              onInputChange={(_, v) => setNameFilter(v)}
              onChange={(_, v) => setNameFilter(typeof v === "string" ? v : v?.model_name ?? "")}
              getOptionLabel={(o) => (typeof o === "string" ? o : o.model_name)}
              filterOptions={(opts, { inputValue }) =>
                opts.filter((m) => matchesAny(inputValue, m.model_name, `${m.brand} ${m.model_name}`)).slice(0, 50)
              }
              renderOption={(props, m) => (
                <li {...props} key={m.id}>
                  <Typography fontSize={13} color="text.secondary" sx={{ mr: 1 }}>{m.brand}</Typography>
                  {m.model_name}
                </li>
              )}
              renderInput={(params) => <TextField {...params} label="Kërko sipas modelit" />}
              sx={{ flex: "2 1 180px" }}
            />
            <TextField
              label="Kërko sipas IMEI"
              value={imeiFilter}
              onChange={(e) => setImeiFilter(e.target.value)}
              sx={{ flex: "2 1 180px", "& input": { fontFamily: "monospace" } }}
              inputProps={{ maxLength: 15 }}
            />
            {onlyStore && (
              <Chip label={`Dyqani: ${onlyStore.StoreName}`} onDelete={() => setOnlyStore(null)} />
            )}
            {anyFilterActive && (
              <Button
                variant="outlined" color="inherit"
                onClick={() => { setBrandFilter(""); setNameFilter(""); setImeiFilter(""); setStorageSel(null); setConditionSel(null); setPriceRange({ min: "", max: "" }); setColSort(null); }}
                sx={{ height: 40 }}
              >
                Pastro
              </Button>
            )}
          </Box>
        </CardContent>
      </Card>

      {storeTables}

      {/* Swap request dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Ndrysho Produkt</DialogTitle>
        <DialogContent sx={{ pb: 1 }}>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Zgjidhni produktin me të cilin doni të ndërroni <strong>{selectedProduct?.Name}</strong>
            {selectedProduct?.Storage ? ` · ${selectedProduct.Storage}` : ""}
            {selectedProduct?.Color ? ` · ${selectedProduct.Color}` : ""}:
          </Typography>

          <TextField
            fullWidth
            size="small"
            placeholder="Kërko sipas modelit, kapacitetit, ngjyrës ose IMEI..."
            value={dialogSearch}
            onChange={(e) => setDialogSearch(e.target.value)}
            sx={{ mb: 1.5 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
            }}
          />

          <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1, maxHeight: 340, overflowY: "auto" }}>
            {(() => {
              const q = dialogSearch.trim().toLowerCase();
              const candidates = chainProducts.filter(
                (p) => p.StoreID !== selectedProduct?.StoreID && p.ID !== selectedProduct?.ID
              );
              const filtered = q
                ? candidates.filter(
                    (p) =>
                      matchesAny(q, p.Name, p.Storage, p.Color) ||
                      (p.IMEI ?? "").toLowerCase().includes(q)
                  )
                : candidates;

              if (filtered.length === 0) {
                return (
                  <Typography color="text.secondary" textAlign="center" py={3} fontSize={13}>
                    Nuk u gjet asnjë produkt.
                  </Typography>
                );
              }

              return (
                <List dense disablePadding>
                  {filtered.slice(0, dialogLimit).map((p, i) => {
                    const storeName = stores.find((s) => s.StoreID === p.StoreID)?.StoreName ?? `Dyqan #${p.StoreID}`;
                    const agentName = users.find((u) => String(u.StoreID) === String(p.StoreID))?.Name ?? null;
                    const selected = parseInt(targetProductId) === p.ID;
                    return (
                      <Box
                        key={p.ID}
                        onClick={() => setTargetProductId(p.ID)}
                        sx={{
                          px: 2, py: 1.25,
                          cursor: "pointer",
                          bgcolor: selected ? "primary.50" : "transparent",
                          borderLeft: selected ? "3px solid" : "3px solid transparent",
                          borderLeftColor: selected ? "primary.main" : "transparent",
                          borderBottom: i < filtered.length - 1 ? "1px solid" : "none",
                          borderBottomColor: "divider",
                          "&:hover": { bgcolor: selected ? "primary.50" : "action.hover" },
                        }}
                      >
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <Box>
                            <Typography variant="body2" fontWeight={600}>{p.Name || "—"}</Typography>
                            <Box sx={{ display: "flex", gap: 0.75, mt: 0.4, flexWrap: "wrap" }}>
                              {p.Storage && <Chip label={p.Storage} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />}
                              {p.Color && <Chip label={p.Color} size="small" variant="outlined" color="secondary" sx={{ fontSize: 10, height: 18 }} />}
                            </Box>
                            {p.IMEI && (
                              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace", display: "block", mt: 0.3 }}>
                                {p.IMEI}
                              </Typography>
                            )}
                            <Typography variant="caption" color="primary.main" display="block" mt={0.2}>
                              {storeName}{agentName ? ` · ${agentName}` : ""}
                            </Typography>
                          </Box>
                          <Typography variant="body2" fontWeight={500} color="text.secondary" sx={{ whiteSpace: "nowrap", ml: 1 }}>
                            {displayPrice(p)} {p.Currency}
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                  <LoadMore shown={Math.min(dialogLimit, filtered.length)} total={filtered.length}
                    onClick={() => setDialogLimit((n) => n + PAGE)} />
                </List>
              );
            })()}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseDialog} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={handleSubmitRequest} disabled={!targetProductId}>
            Dërgo Kërkesën
          </Button>
        </DialogActions>
      </Dialog>

      {/* Transfer product to another store */}
      <Dialog open={transferDialog.open} onClose={() => setTransferDialog({ open: false, product: null, targetStoreId: "", submitting: false })} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Transfero Produktin</DialogTitle>
        <DialogContent>
          {transferDialog.product && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
              <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">Produkti</Typography>
                <Typography fontWeight={700}>{transferDialog.product.Name}</Typography>
                {transferDialog.product.Storage && <Typography variant="body2">{transferDialog.product.Storage} · {transferDialog.product.Color}</Typography>}
                {transferDialog.product.IMEI && (
                  <Typography variant="caption" sx={{ fontFamily: "monospace", color: "text.secondary" }}>
                    {transferDialog.product.IMEI}
                  </Typography>
                )}
                <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                  Dyqani aktual: {stores.find((s) => s.StoreID === transferDialog.product.StoreID)?.StoreName ?? `#${transferDialog.product.StoreID}`}
                </Typography>
              </Box>
              <TextField
                select
                label="Dërgo në dyqanin"
                value={transferDialog.targetStoreId}
                onChange={(e) => setTransferDialog((d) => ({ ...d, targetStoreId: e.target.value }))}
                fullWidth
              >
                {stores
                  .filter((s) => s.StoreID !== transferDialog.product.StoreID)
                  .map((s) => (
                    <MenuItem key={s.StoreID} value={s.StoreID}>{s.StoreName}</MenuItem>
                  ))}
              </TextField>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTransferDialog({ open: false, product: null, targetStoreId: "", submitting: false })} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            color="secondary"
            startIcon={transferDialog.submitting ? <CircularProgress size={14} color="inherit" /> : <MoveDown />}
            onClick={handleConfirmTransfer}
            disabled={!transferDialog.targetStoreId || transferDialog.submitting}
          >
            Transfero
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
