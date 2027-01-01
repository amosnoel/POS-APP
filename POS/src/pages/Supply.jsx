import {
  Add, Build, Delete, DeleteForever, Download, DownloadForOffline, Edit, Inventory2, Payment, Search,
  FileUpload, TableChart,
} from "@mui/icons-material";
import { fmtDateTime } from "../lib/date";
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, IconButton, MenuItem, Snackbar, Switch, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField,
  Typography, Grid, Chip, CircularProgress,
} from "@mui/material";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import dayjs from "dayjs";
import {
  getStores, getSupply, getTotalBalance, getTotalALLBalance,
  addSupply, getSupplyProducts, paySupplyAmount, returnSupplyProduct, deleteSupply, getSupplyDeleteImpact,
  searchSupplyByImei, getOrders, getExpenses, getPhoneModels, getAccessoryModels,
  getSuppliers, checkImeiExists, updateSupply, updateSupplyProduct,
  getSupplierAdvances, supplierCredit,
  getEurToAllRate, FALLBACK_EUR_ALL_RATE, balanceInAll, fmtAll,
} from "../services/api";
import { supabase } from "../lib/supabase";
import PageHeader from "../components/PageHeader";
import LoadMore from "../components/LoadMore";

const PAGE = 50; // supplies drawn before "show more"
const CURRENCIES = ["ALL", "EUR"];
const STAT_COLOR = { unpaid: "warning", Paid: "success", paid: "success" };

function generateIMEI() {
  const d = [Math.floor(Math.random() * 9) + 1];
  for (let i = 1; i < 14; i++) d.push(Math.floor(Math.random() * 10));
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let v = d[i];
    if (i % 2 === 1) { v *= 2; if (v > 9) v -= 9; }
    sum += v;
  }
  d.push((10 - (sum % 10)) % 10);
  return d.join("");
}

// Message after saving supplies (one per currency), saying what the supplier's advance covered.
function savedSnack(message, supplies) {
  const split = supplies.length > 1 ? " U ruajt si furnizim i veçantë për çdo monedhë." : "";
  const used = supplies.filter((s) => s.advanceApplied > 0)
    .map((s) => ` U zbritën ${s.advanceApplied.toFixed(2)} ${s.SupplyCurrency} nga paradhënia.`).join("");
  const failed = supplies.find((s) => s.advanceError);
  if (failed) {
    return { open: true, severity: "warning", message: `${message}${split}${used} Paradhënia nuk u zbrit (${failed.advanceError}). Përdoreni nga Furnitorët → Paguaj.` };
  }
  return { open: true, severity: "success", message: message + split + used };
}

// "3425.00 EUR + 387000.00 ALL": each currency is added up on its own.
function totalsLabel(items, fallbackCurrency) {
  const totals = {};
  for (const i of items) {
    const c = i.currency || i.Currency || fallbackCurrency;
    totals[c] = (totals[c] ?? 0) + (parseFloat(i.price) || 0);
  }
  return Object.entries(totals).map(([c, t]) => `${t.toFixed(2)} ${c}`).join(" + ");
}

// `advanceNote`: shown under the field when the supplier holds an open advance.
function SupplierSelect({ value, onNameChange, onRefIdChange, suppliers, advanceNote }) {
  const handleSelect = (val) => {
    onNameChange(val);
    const match = suppliers.find((s) => s.Name === val);
    onRefIdChange(match ? match.SupplierID : null);
  };

  return (
    <Autocomplete
      freeSolo
      fullWidth
      options={suppliers.map((s) => s.Name)}
      value={value}
      onChange={(_, newValue) => handleSelect(newValue ?? "")}
      onInputChange={(_, newValue, reason) => {
        if (reason === "input") handleSelect(newValue);
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={suppliers.length > 0 ? "Furnitori *" : "Emri i furnitorit"}
          helperText={
            suppliers.length === 0
              ? "Rekomandohet shtimi i furnitorëve nga Admin → Furnitorët."
              : advanceNote
          }
          slotProps={{ formHelperText: advanceNote ? { sx: { color: "info.main", fontWeight: 600 } } : {} }}
        />
      )}
    />
  );
}

export default function SupplyPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const storeId = localStorage.getItem("StoreID");
  const turnId = localStorage.getItem("Turn");

  const [supply, setSupply] = useState([]);
  const [stores, setStores] = useState([]);
  const [balance, setBalance] = useState(null);
  const [ALL_Balance, setALL_Balance] = useState(null);
  const [eurAllRate, setEurAllRate] = useState(FALLBACK_EUR_ALL_RATE);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("EUR");

  const [addSupplyOpen, setAddSupplyOpen] = useState(false);
  const [paidOnCreate, setPaidOnCreate] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [advances, setAdvances] = useState([]); // money given to suppliers up front
  const advanceNote = (supplierRefId, cur, paidInFull = false) => {
    const left = supplierCredit(advances, supplierRefId)[cur] ?? 0;
    if (left <= 0) return undefined;
    return `Paradhënie: ${left.toFixed(2)} ${cur} — ` +
      (paidInFull ? "nuk përdoret, sepse është zgjedhur \"Paguar plotësisht\"" : "zbritet automatikisht nga ky furnizim");
  };
  const [newSupply, setNewSupply] = useState({ supplierName: "", supplierRefId: null, supplyCurrency: "EUR", storeSupplied: storeId ?? 0, products: [] });
  const [newProduct, setNewProduct] = useState({ name: "", price: 0, currency: "EUR", color: "", storage: "", sale_price: "", condition: "I ri" });
  const [productQuantity, setProductQuantity] = useState(1);
  const [imeiFields, setImeiFields] = useState([""]); // one IMEI input per unit of productQuantity
  const imeiInputRefs = useRef([]);
  const [imeiError, setImeiError] = useState(""); // non-empty = duplicate found
  const [imeiChecking, setImeiChecking] = useState(false);

  const [addAccessoriesOpen, setAddAccessoriesOpen] = useState(false);
  const [newAccesoriesSupply, setNewAccesoriesSupply] = useState({ supplierName: "", supplierRefId: null, supplyCurrency: "EUR", storeSupplied: storeId ?? 0, accesories: [] });
  const [newAccessory, setNewAccessory] = useState({ name: "", price: 0, Currency: "EUR", color: "", storage: "", salePrice: "", imei: "" });
  const [accessoryCount, setAccessoryCount] = useState(1);

  const [addServicePartsOpen, setAddServicePartsOpen] = useState(false);
  const [newServicePartsSupply, setNewServicePartsSupply] = useState({ supplierName: "", supplierRefId: null, supplyCurrency: "EUR", storeSupplied: storeId ?? 0, parts: [] });
  const [newServicePart, setNewServicePart] = useState({ name: "", price: 0 });
  const [servicePartCount, setServicePartCount] = useState(1);

  const [isPaySupplyOpen, setIsPaySupplyOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState(0);

  const [supplierProductsModalOpen, setSupplierProductsModalOpen] = useState(false);
  const [supplierProducts, setSupplierProducts] = useState([]);
  const [selectedSupply, setSelectedSupply] = useState(null);
  const [returnProduct, setReturnProduct] = useState(null);
  const [deleteSupplyTarget, setDeleteSupplyTarget] = useState(null);
  const [deleteImpact, setDeleteImpact] = useState(null); // { orders, removed, items } | "error" | null

  // Editing a supply — done inline inside the "Produktet" modal (header + rows
  // together) rather than in separate popups, so the whole batch is edited in one place.
  const [productsEditMode, setProductsEditMode] = useState(false);
  const [editHeaderForm, setEditHeaderForm] = useState({ SupplierName: "", Date: "", SupplyValue: "", SupplyCurrency: "EUR", AmountPaid: "" });
  const [editRows, setEditRows] = useState({});
  const [savingEdits, setSavingEdits] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplyNrSearch, setSupplyNrSearch] = useState("");
  // Typing stays responsive: the table follows the input on a deferred render.
  const deferredSupplier = useDeferredValue(supplierSearch);
  const deferredNr = useDeferredValue(supplyNrSearch);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [deferredSupplier, deferredNr]);
  const filteredSupply = useMemo(() => {
    const nr = deferredNr.trim().replace(/^#/, "");
    const name = deferredSupplier.trim().toLowerCase();
    return supply.filter((s) =>
      (isAdmin || String(s.StoreID) === String(storeId)) &&
      (!nr || String(s.ID).includes(nr)) &&
      (!name || (s.SupplierName ?? "").toLowerCase().includes(name)));
  }, [supply, deferredNr, deferredSupplier, isAdmin, storeId]);
  const [imeiSearch, setImeiSearch] = useState("");
  const [imeiResult, setImeiResult] = useState(null);
  const [imeiSearched, setImeiSearched] = useState(false);
  const [imeiLoading, setImeiLoading] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importSupplierName, setImportSupplierName] = useState("");
  const [importSupplierRefId, setImportSupplierRefId] = useState(null);
  const [importStore, setImportStore] = useState(storeId ?? 0);
  const [importCurrency, setImportCurrency] = useState("EUR");
  const [importType, setImportType] = useState("phone");
  const [importLoading, setImportLoading] = useState(false);
  const fileInputRef = useRef(null);

  const [exportLoading, setExportLoading] = useState(false);
  const [phoneModels, setPhoneModels] = useState([]);
  const [accModels, setAccModels] = useState([]);

  const handleImeiSearch = async () => {
    if (!imeiSearch.trim()) return;
    setImeiLoading(true);
    setImeiSearched(false);
    try {
      const result = await searchSupplyByImei(imeiSearch);
      setImeiResult(result);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim kërkimi: " + err.message, severity: "error" });
      setImeiResult([]);
    } finally {
      setImeiSearched(true);
      setImeiLoading(false);
    }
  };

  useEffect(() => {
    getEurToAllRate().then(setEurAllRate).catch(console.error);
    Promise.all([getStores(), getSupply(), getTotalBalance(), getTotalALLBalance(), getPhoneModels(), getAccessoryModels(), getSuppliers(), getSupplierAdvances()])
      .then(([s, sup, bal, allBal, models, accM, sups, advs]) => {
        setStores(s); setSupply(sup); setBalance(bal); setALL_Balance(allBal);
        setPhoneModels(models.sort((a, b) => a.brand.localeCompare(b.brand)));
        setAccModels(accM);
        setSuppliers(sups);
        setAdvances(advs);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setNewSupply((prev) => ({ ...prev, supplyCurrency: currency }));
    setNewProduct((prev) => ({ ...prev, currency }));
  }, [currency]);

  const handleQuantityChange = (val) => {
    const n = Math.max(1, parseInt(val, 10) || 1);
    setProductQuantity(n);
    setImeiFields((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push("");
      return next;
    });
  };

  // Enter in an IMEI field (a scanner sends one after each scan) jumps to the
  // next empty field; once none are left, it adds the batch.
  const findNextEmptyImei = (idx, val) => {
    const filled = imeiFields.map((v, i) => (i === idx ? val : v).trim());
    const order = [...filled.keys()];
    return [...order.slice(idx + 1), ...order.slice(0, idx)].find((i) => !filled[i]);
  };

  const handleImeiKeyDown = (e, idx) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const next = findNextEmptyImei(idx, e.target.value);
    if (next !== undefined) imeiInputRefs.current[next]?.focus();
    else handleAddImei();
  };

  const handleImeiFieldChange = (idx, val) => {
    // A scan or paste lands as one complete 15-digit IMEI — move on to the
    // next empty field right away, since not every scanner sends Enter.
    if (/^\d{15}$/.test(val.trim())) {
      const next = findNextEmptyImei(idx, val);
      if (next !== undefined) imeiInputRefs.current[next]?.focus();
    }
    setImeiFields((prev) => prev.map((v, i) => (i === idx ? val : v)));
    setImeiError("");
  };

  // Always back to a single blank field — paired with resetNewProduct(),
  // which resets productQuantity to 1 too.
  const resetImeiFields = () => {
    setImeiFields([""]);
  };

  // Clears the "add product" form after a product is added, so the next
  // one starts blank instead of carrying over the previous item's details.
  // Currency is kept as-is since it follows the supply's own currency.
  const resetNewProduct = () => {
    setNewProduct((prev) => ({ name: "", price: 0, currency: prev.currency, color: "", storage: "", sale_price: "", condition: "I ri" }));
    setProductQuantity(1);
  };

  const handleAddImei = async () => {
    if (!newProduct.name.trim()) return;
    const imeis = imeiFields.map((v) => v.trim());
    if (imeis.some((v) => !v)) {
      setImeiError("Plotëso IMEI-n për çdo njësi.");
      return;
    }

    // Duplicates typed within this same batch of fields
    const seen = new Set();
    for (const imei of imeis) {
      if (seen.has(imei)) {
        setImeiError(`IMEI i përsëritur: ${imei}`);
        return;
      }
      seen.add(imei);
    }

    // Check within the current supply batch
    for (const imei of imeis) {
      const inBatch = newSupply.products.find((p) => p.imei === imei);
      if (inBatch) {
        setImeiError(`IMEI ekziston tashmë në këtë furnizim (${inBatch.name})`);
        return;
      }
    }

    // Check against live stock
    setImeiChecking(true);
    try {
      for (const imei of imeis) {
        const existing = await checkImeiExists(imei);
        if (existing) {
          setImeiError(`IMEI gjendet tashmë në stok — ${existing.Name} (${imei})`);
          return;
        }
      }
    } catch {
      // network failure — warn but don't block
      setSnackbar({ open: true, message: "Paralajmërim: kontrolli i IMEI dështoi. Vazhdo me kujdes.", severity: "warning" });
    } finally {
      setImeiChecking(false);
    }

    setImeiError("");
    const newItems = imeis.map((imei) => ({ ...newProduct, imei, type: "Telefon" }));
    setNewSupply((prev) => ({ ...prev, products: [...prev.products, ...newItems] }));
    resetNewProduct();
    resetImeiFields();
  };

  const handleGenerateImei = () => {
    if (!newProduct.name.trim()) return;
    const newItems = Array.from({ length: productQuantity }, () => ({ ...newProduct, imei: generateIMEI(), type: "Telefon" }));
    setNewSupply((prev) => ({ ...prev, products: [...prev.products, ...newItems] }));
    resetNewProduct();
    resetImeiFields();
  };

  const handleRemoveProduct = (index) => {
    setNewSupply((prev) => ({ ...prev, products: prev.products.filter((_, i) => i !== index) }));
  };

  // Staged (not-yet-submitted) rows stay editable after being added, so a
  // typo doesn't mean deleting and re-adding the whole item.
  const handleEditStagedProduct = (index, field, value) => {
    setNewSupply((prev) => ({
      ...prev,
      products: prev.products.map((p, i) => i === index ? { ...p, [field]: value } : p),
    }));
  };

  const handleEditStagedAccessory = (index, field, value) => {
    setNewAccesoriesSupply((prev) => ({
      ...prev,
      accesories: prev.accesories.map((a, i) => i === index ? { ...a, [field]: value } : a),
    }));
  };

  const handleEditStagedServicePart = (index, field, value) => {
    setNewServicePartsSupply((prev) => ({
      ...prev,
      parts: prev.parts.map((p, i) => i === index ? { ...p, [field]: value } : p),
    }));
  };

  const handleAddAccesories = () => {
    const typedImei = newAccessory.imei.trim();
    const supplyCur = newAccesoriesSupply.supplyCurrency;
    const newAccessories = Array.from({ length: accessoryCount }, (_, idx) => ({
      ...newAccessory,
      Currency: supplyCur,
      imei: idx === 0 && typedImei ? typedImei : generateIMEI(),
      type: "Aksesor",
    }));
    setNewAccesoriesSupply((prev) => ({ ...prev, accesories: [...prev.accesories, ...newAccessories] }));
    setNewAccessory((prev) => ({ name: "", price: 0, Currency: prev.Currency, color: "", storage: "", salePrice: "", imei: "" }));
    setAccessoryCount(1);
  };

  const handleSubmitSupply = async () => {
    // Ref lock: state updates are async, so a fast double click would slip past `submitting`
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const saved = await addSupply({ supplierName: newSupply.supplierName, supplierRefId: newSupply.supplierRefId, supplyCurrency: newSupply.supplyCurrency, storeSupplied: newSupply.storeSupplied, products: newSupply.products, turnId, paid: paidOnCreate });
      setSnackbar(savedSnack("Furnizimi u shtua me sukses!", saved));
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const handleAddAccessory = async () => {
    // Ref lock: state updates are async, so a fast double click would slip past `submitting`
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const saved = await addSupply({
        supplierName: newAccesoriesSupply.supplierName,
        supplierRefId: newAccesoriesSupply.supplierRefId,
        supplyCurrency: newAccesoriesSupply.supplyCurrency,
        storeSupplied: newAccesoriesSupply.storeSupplied,
        products: newAccesoriesSupply.accesories.map((a) => ({
          name: a.name, price: a.price, currency: a.Currency,
          color: a.color, storage: a.storage, sale_price: a.salePrice,
          imei: a.imei || generateIMEI(),
          type: "Aksesor",
        })),
        turnId,
      });
      setSnackbar(savedSnack("Furnizimi u shtua!", saved));
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const handleAddServicePart = () => {
    if (!newServicePart.name.trim()) return;
    const toAdd = Array.from({ length: servicePartCount }, () => ({
      name: newServicePart.name,
      price: newServicePart.price,
      currency: newServicePartsSupply.supplyCurrency,
      type: "Pjesë Shërbimi",
    }));
    setNewServicePartsSupply((prev) => ({ ...prev, parts: [...prev.parts, ...toAdd] }));
    setNewServicePart({ name: "", price: 0 });
    setServicePartCount(1);
  };

  const handleSubmitServiceParts = async () => {
    // Ref lock: state updates are async, so a fast double click would slip past `submitting`
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const saved = await addSupply({
        supplierName: newServicePartsSupply.supplierName,
        supplierRefId: newServicePartsSupply.supplierRefId,
        supplyCurrency: newServicePartsSupply.supplyCurrency,
        storeSupplied: newServicePartsSupply.storeSupplied,
        products: newServicePartsSupply.parts.map((p) => ({
          name: p.name,
          price: p.price,
          currency: p.currency,
          color: "",
          storage: "",
          type: "Pjesë Shërbimi",
        })),
        turnId,
        supplyType: "service_parts",
      });
      setSnackbar(savedSnack("Pjesët e shërbimit u shtuan!", saved));
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const paySupply = async () => {
    if (!selectedSupplier) return;
    try {
      await paySupplyAmount(selectedSupplier.ID, selectedSupplier.StoreID, paymentAmount);
      setSnackbar({ open: true, message: "Pagesa u krye!", severity: "success" });
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setSnackbar({ open: true, message: error.message || "Pagesa dështoi.", severity: "error" });
    }
  };

  const handleFileImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target.result, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
      const rows = json.map((r) => ({
        Name: String(r["Name"] ?? r["Emri"] ?? ""),
        Price: parseFloat(r["Price"] ?? r["Çmimi"] ?? 0) || 0,
        SalePrice: parseFloat(r["SalePrice"] ?? r["ÇmimiShitjes"] ?? 0) || 0,
        Currency: String(r["Currency"] ?? r["Monedha"] ?? ""),
        Color: String(r["Color"] ?? r["Ngjyra"] ?? ""),
        Storage: String(r["Storage"] ?? r["Memoria"] ?? ""),
        IMEI: String(r["IMEI"] ?? ""),
        Condition: String(r["Condition"] ?? r["Gjendja"] ?? "I ri"),
      }));
      setImportRows(rows);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleConfirmImport = async () => {
    if (!importSupplierName.trim() || importRows.length === 0) return;
    const isAccessory = importType === "accessory";
    const validRows = importRows.filter((r) => r.Name && (isAccessory || r.IMEI));
    if (validRows.length === 0) return;
    setImportLoading(true);
    try {
      const saved = await addSupply({
        supplierName: importSupplierName,
        supplierRefId: importSupplierRefId,
        supplyCurrency: importCurrency,
        storeSupplied: importStore,
        products: validRows.map((r) => ({
          name: r.Name,
          price: r.Price,
          sale_price: r.SalePrice,
          currency: r.Currency || importCurrency,
          color: r.Color,
          storage: r.Storage,
          imei: r.IMEI || (isAccessory ? generateIMEI() : undefined),
          condition: r.Condition || "I ri",
          type: isAccessory ? "Aksesor" : "Telefon",
        })),
        turnId,
      });
      setSnackbar(savedSnack("Importimi u krye me sukses!", saved));
      setImportOpen(false);
      setImportRows([]);
      setImportSupplierName("");
      setImportSupplierRefId(null);
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim gjatë importimit: " + err.message, severity: "error" });
    } finally {
      setImportLoading(false);
    }
  };

  const handleExportAll = async () => {
    setExportLoading(true);
    try {
      const [supplyData, ordersData, expensesData] = await Promise.all([
        getSupply(),
        getOrders(),
        getExpenses(),
      ]);
      const { data: supplyProductsData } = await supabase.from("supply_products").select("*").range(0, 49999);

      const wb = XLSX.utils.book_new();

      const supplyWs = XLSX.utils.json_to_sheet(supplyData.length ? supplyData : [{}]);
      XLSX.utils.book_append_sheet(wb, supplyWs, "Furnizime");

      const ordersWs = XLSX.utils.json_to_sheet(ordersData.length ? ordersData : [{}]);
      XLSX.utils.book_append_sheet(wb, ordersWs, "Porosi");

      const spWs = XLSX.utils.json_to_sheet((supplyProductsData ?? []).length ? supplyProductsData : [{}]);
      XLSX.utils.book_append_sheet(wb, spWs, "Produkte Furnizimi");

      const expWs = XLSX.utils.json_to_sheet(expensesData.length ? expensesData : [{}]);
      XLSX.utils.book_append_sheet(wb, expWs, "Shpenzime");

      XLSX.writeFile(wb, `pos_export_${dayjs().format("YYYY-MM-DD")}.xlsx`);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim gjatë eksportimit: " + err.message, severity: "error" });
    } finally {
      setExportLoading(false);
    }
  };

  const fetchSupplyProducts = async (supply) => {
    try {
      const data = await getSupplyProducts(supply.ID);
      const imeis = data.map((p) => p.IMEI).filter(Boolean);

      const [{ data: stockData }, { data: soldData }] = imeis.length
        ? await Promise.all([
            supabase.from("products").select('"IMEI"').in('"IMEI"', imeis),
            supabase.from("order_item").select('"IMEI"').in('"IMEI"', imeis),
          ])
        : [{ data: [] }, { data: [] }];

      const inStockImeis = new Set((stockData ?? []).map((p) => p.IMEI).filter(Boolean));
      const soldImeis = new Set((soldData ?? []).map((p) => p.IMEI).filter(Boolean));
      setSupplierProducts(data.map((p) => ({
        ...p,
        inStock: inStockImeis.has(p.IMEI),
        sold: soldImeis.has(p.IMEI),
      })));
      setSelectedSupply(supply);
      setSupplierProductsModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleConfirmReturn = async () => {
    if (!returnProduct || !selectedSupply) return;
    try {
      await returnSupplyProduct(returnProduct.IMEI, selectedSupply.ID, returnProduct.Price);
      setSnackbar({ open: true, message: "Produkti u kthye dhe vlera u zbrit nga furnizimi.", severity: "success" });
      setReturnProduct(null);
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
    }
  };

  useEffect(() => {
    setDeleteImpact(null);
    if (!deleteSupplyTarget) return;
    let cancelled = false;
    getSupplyDeleteImpact(deleteSupplyTarget.ID)
      .then((r) => { if (!cancelled) setDeleteImpact(r); })
      .catch(() => { if (!cancelled) setDeleteImpact("error"); });
    return () => { cancelled = true; };
  }, [deleteSupplyTarget]);

  const handleConfirmDeleteSupply = async () => {
    if (!deleteSupplyTarget) return;
    try {
      const res = await deleteSupply(deleteSupplyTarget.ID);
      setSnackbar({
        open: true,
        message: res?.deletedOrders ? `Furnizimi u fshi! U fshinë ${res.deletedOrders} porosi.` : "Furnizimi u fshi!",
        severity: "success",
      });
      setDeleteSupplyTarget(null);
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
      setDeleteSupplyTarget(null);
    }
  };

  // Enter inline edit mode for the currently open "Produktet" modal — seeds
  // editable copies of the header and every row so nothing saves until confirmed.
  const handleEnterEditMode = () => {
    setEditHeaderForm({
      SupplierName: selectedSupply.SupplierName || "",
      Date:         selectedSupply.Date ? String(selectedSupply.Date).slice(0, 10) : "",
      SupplyValue:  selectedSupply.SupplyValue ?? "",
      SupplyCurrency: selectedSupply.SupplyCurrency || "EUR",
      AmountPaid:   selectedSupply.AmountPaid ?? 0,
    });
    setEditRows(Object.fromEntries(supplierProducts.map((p) => [p.ID, {
      Name: p.Name || "", Color: p.Color || "", Storage: p.Storage || "",
      Price: p.Price ?? "", Currency: p.Currency || "EUR", IMEI: p.IMEI || "",
    }])));
    setProductsEditMode(true);
  };

  const handleEditRowChange = (id, field, value) => {
    setEditRows((prev) => {
      const next = { ...prev, [id]: { ...prev[id], [field]: value } };
      // Keep the supply's total in sync with product prices as they're edited.
      // Only rows in the supply's own currency count toward it — a row edited
      // to a different currency can't just be added to the same total.
      if (field === "Price" || field === "Currency") {
        const supplyCurrency = editHeaderForm.SupplyCurrency || "EUR";
        const total = Object.values(next)
          .filter((r) => (r.Currency || "EUR") === supplyCurrency)
          .reduce((sum, r) => sum + (parseFloat(r.Price) || 0), 0);
        setEditHeaderForm((prevHeader) => ({ ...prevHeader, SupplyValue: total.toFixed(2) }));
      }
      return next;
    });
  };

  // Changing the supply's currency relabels it (no conversion) and moves every
  // product row to the same currency, so the total keeps adding up. Individual
  // rows can still be switched afterwards.
  const handleEditSupplyCurrency = (cur) => {
    setEditRows((prev) => {
      const next = Object.fromEntries(Object.entries(prev).map(([id, r]) => [id, { ...r, Currency: cur }]));
      const total = Object.values(next).reduce((sum, r) => sum + (parseFloat(r.Price) || 0), 0);
      setEditHeaderForm((h) => ({ ...h, SupplyCurrency: cur, SupplyValue: total.toFixed(2) }));
      return next;
    });
  };

  const handleCancelEdit = () => setProductsEditMode(false);

  // Saves the header and every changed row in one action — only fields that
  // actually differ from the original are sent, one update per changed record.
  const handleSaveAllEdits = async () => {
    setSavingEdits(true);
    try {
      const headerChanged =
        editHeaderForm.SupplierName.trim() !== (selectedSupply.SupplierName || "") ||
        editHeaderForm.Date !== (selectedSupply.Date ? String(selectedSupply.Date).slice(0, 10) : "") ||
        editHeaderForm.SupplyCurrency !== (selectedSupply.SupplyCurrency || "EUR") ||
        (parseFloat(editHeaderForm.AmountPaid) || 0) !== (parseFloat(selectedSupply.AmountPaid) || 0) ||
        String(parseFloat(editHeaderForm.SupplyValue) || 0) !== String(parseFloat(selectedSupply.SupplyValue) || 0);
      if (headerChanged) {
        await updateSupply(selectedSupply.ID, {
          SupplierName: editHeaderForm.SupplierName.trim(),
          // Only when changed: rewriting it drops the time, which links an exchange supply to its order.
          ...(editHeaderForm.Date !== String(selectedSupply.Date ?? "").slice(0, 10) && { Date: editHeaderForm.Date || null }),
          SupplyValue:  (parseFloat(editHeaderForm.SupplyValue) || 0).toFixed(2),
          SupplyCurrency: editHeaderForm.SupplyCurrency,
          AmountPaid:   (parseFloat(editHeaderForm.AmountPaid) || 0).toFixed(2),
        });
      }

      for (const p of supplierProducts) {
        const edited = editRows[p.ID];
        if (!edited) continue;
        const changed = {};
        if (edited.Name.trim() !== (p.Name || "")) changed.Name = edited.Name.trim();
        if ((edited.Color.trim() || null) !== (p.Color || null)) changed.Color = edited.Color.trim() || null;
        if ((edited.Storage.trim() || null) !== (p.Storage || null)) changed.Storage = edited.Storage.trim() || null;
        if ((parseFloat(edited.Price) || 0) !== (parseFloat(p.Price) || 0)) changed.Price = parseFloat(edited.Price) || 0;
        if (edited.Currency !== (p.Currency || "EUR")) changed.Currency = edited.Currency;
        if ((edited.IMEI.trim() || null) !== (p.IMEI || null)) changed.IMEI = edited.IMEI.trim() || null;
        if (Object.keys(changed).length > 0) await updateSupplyProduct(p.ID, changed);
      }

      const refreshedList = await getSupply();
      setSupply(refreshedList);
      const refreshedSupply = refreshedList.find((s) => s.ID === selectedSupply.ID) ?? selectedSupply;
      await fetchSupplyProducts(refreshedSupply);
      setProductsEditMode(false);
      setSnackbar({ open: true, message: "Ndryshimet u ruajtën.", severity: "success" });
    } catch (err) {
      setSnackbar({ open: true, message: "Gabim: " + err.message, severity: "error" });
    } finally {
      setSavingEdits(false);
    }
  };

  const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);

  const renderInvoicePage = (doc, s, products, isFirst, detailed = false) => {
    if (!isFirst) doc.addPage();
    const cur = s.SupplyCurrency || "EUR";
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text(`Fatura #${s.ID}`, 14, 20);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Furnitori: ${s.SupplierName || "—"}`, 14, 28);
    doc.text(`Data: ${s.Date ? fmtDateTime(s.Date) : "—"}`, 14, 34);
    doc.text(`Monedha: ${cur}`, 14, 40);
    doc.text(`Totali: ${parseFloat(s.SupplyValue || 0).toFixed(2)} ${cur}`, 14, 46);

    const phones = products.filter(isPhone);
    const accs   = products.filter((p) => !isPhone(p));

    const groupBy = (list, keyFn) => {
      const map = {};
      for (const p of list) {
        const k = keyFn(p);
        if (!map[k]) map[k] = { ...p, count: 0 };
        map[k].count++;
      }
      return Object.values(map).sort((a, b) => (a.Name || "").localeCompare(b.Name || ""));
    };

    let startY = 54;

    // Single-supply invoice: one row per unit with every detail
    if (detailed) {
      const money = (p) => `${parseFloat(p.Price || 0).toFixed(2)} ${p.Currency || cur}`;
      const unitRows = (list) => [...list]
        .sort((a, b) => (a.Name || "").localeCompare(b.Name || ""))
        .map((p, i) => [
          i + 1, p.Name || "—", p.IMEI || "—", p.Color || "—", p.Storage || "—",
          p.Condition || "—", money(p),
        ]);
      const sections = [
        ["Telefona", phones, [37, 99, 235]],
        ["Aksesorë", accs, [16, 150, 72]],
      ];
      for (const [title, list, color] of sections) {
        if (!list.length) continue;
        doc.setFontSize(10); doc.setFont("helvetica", "bold");
        doc.text(`${title} (${list.length})`, 14, startY); startY += 2;
        autoTable(doc, {
          startY,
          head: [["Nr", "Emri", "IMEI", "Ngjyra", "Memoria", "Gjendja", "Çmimi"]],
          body: unitRows(list),
          styles: { fontSize: 8 },
          headStyles: { fillColor: color },
          margin: { left: 14, right: 14 },
        });
        startY = doc.lastAutoTable.finalY + 6;
      }
      return;
    }

    if (phones.length > 0) {
      const rows = groupBy(phones, (p) => `${p.Name}||${p.Storage || ""}`).map((g) => [
        g.Name || "—", g.Storage || "—", g.count,
        parseFloat(g.Price || 0).toFixed(2),
        (parseFloat(g.Price || 0) * g.count).toFixed(2),
      ]);
      doc.setFontSize(10); doc.setFont("helvetica", "bold");
      doc.text("Telefona", 14, startY); startY += 2;
      autoTable(doc, {
        startY,
        head: [["Modeli", "Kapaciteti", "Sasia", `Çmimi (${cur})`, `Total (${cur})`]],
        body: rows,
        styles: { fontSize: 9 },
        headStyles: { fillColor: [37, 99, 235] },
        margin: { left: 14, right: 14 },
      });
      startY = doc.lastAutoTable.finalY + 6;
    }

    if (accs.length > 0) {
      const rows = groupBy(accs, (p) => `${p.Name}||${p.Color || ""}`).map((g) => [
        g.Name || "—", g.Color || "—", g.count,
        parseFloat(g.Price || 0).toFixed(2),
        (parseFloat(g.Price || 0) * g.count).toFixed(2),
      ]);
      doc.setFontSize(10); doc.setFont("helvetica", "bold");
      doc.text("Aksesorë", 14, startY); startY += 2;
      autoTable(doc, {
        startY,
        head: [["Emri", "Ngjyra", "Sasia", `Çmimi (${cur})`, `Total (${cur})`]],
        body: rows,
        styles: { fontSize: 9 },
        headStyles: { fillColor: [16, 150, 72] },
        margin: { left: 14, right: 14 },
      });
    }
  };

  const handleDownloadInvoice = async (s) => {
    try {
      const products = await getSupplyProducts(s.ID);
      const doc = new jsPDF();
      renderInvoicePage(doc, s, products, true, true);
      doc.save(`fatura_${s.ID}.pdf`);
    } catch (err) { console.error(err); }
  };

  const handleDownloadAllInvoices = async () => {
    if (!supply.length) return;
    const doc = new jsPDF();
    for (let i = 0; i < supply.length; i++) {
      const products = await getSupplyProducts(supply[i].ID);
      renderInvoicePage(doc, supply[i], products, i === 0);
    }
    doc.save("te_gjitha_faturat.pdf");
  };

  const handleDownloadInvoicesByStatus = async (status, filename) => {
    const filtered = supply.filter((s) => s.SupplyStat === status);
    if (!filtered.length) return;
    const doc = new jsPDF();
    for (let i = 0; i < filtered.length; i++) {
      const products = await getSupplyProducts(filtered[i].ID);
      renderInvoicePage(doc, filtered[i], products, i === 0);
    }
    doc.save(filename);
  };

  return (
    <Box>
      <PageHeader title="Furnizim">
        {isAdmin && (
          <>
            <Button variant="outlined" size="small" startIcon={<Download />} onClick={() => handleDownloadInvoicesByStatus("Paid", "faturat_paguar.pdf")}>
              Paguar
            </Button>
            <Button variant="outlined" size="small" color="warning" startIcon={<DownloadForOffline />} onClick={() => handleDownloadInvoicesByStatus("unpaid", "faturat_papaguar.pdf")}>
              Papaguar
            </Button>
            <Button variant="outlined" size="small" color="error" startIcon={<Download />} onClick={handleDownloadAllInvoices}>
              Të gjitha faturat
            </Button>
            <Button
              variant="outlined"
              size="small"
              color="success"
              startIcon={exportLoading ? <CircularProgress size={14} /> : <TableChart />}
              onClick={handleExportAll}
              disabled={exportLoading}
            >
              Eksporto Gjithçka
            </Button>
          </>
        )}
        <Button variant="outlined" startIcon={<FileUpload />} onClick={() => setImportOpen(true)}>
          Import CSV
        </Button>
        <Button variant="contained" startIcon={<Inventory2 />} onClick={() => setAddAccessoriesOpen(true)}>
          Aksesorë
        </Button>
        <Button variant="contained" color="warning" startIcon={<Build />} onClick={() => setAddServicePartsOpen(true)}>
          Pjesë Shërbimi
        </Button>
        <Button variant="contained" color="secondary" startIcon={<Add />} onClick={() => setAddSupplyOpen(true)}>
          Furnizim i ri
        </Button>
      </PageHeader>

      <input type="file" accept=".xlsx,.csv" ref={fileInputRef} style={{ display: "none" }} onChange={handleFileImport} />

      {/* IMEI Search */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} color="text.secondary" mb={1.5}>
            Kërko produkt me IMEI
          </Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="IMEI ose 4-6 shifrat e fundit..."
              value={imeiSearch}
              onChange={(e) => { setImeiSearch(e.target.value); setImeiSearched(false); }}
              onKeyDown={(e) => e.key === "Enter" && handleImeiSearch()}
              inputProps={{ maxLength: 15, style: { fontFamily: "monospace" } }}
            />
            <Button variant="contained" startIcon={<Search />} onClick={handleImeiSearch} disabled={!imeiSearch.trim() || imeiLoading}>
              Kërko
            </Button>
          </Box>
          {imeiSearched && (
            <Box sx={{ mt: 2 }}>
              {imeiResult && imeiResult.length > 0 ? (
                <Box>
                  <Typography variant="body2" fontWeight={700} color="success.main" mb={1}>
                    {imeiResult.length} produkt{imeiResult.length > 1 ? "e" : ""} u gjet{imeiResult.length > 1 ? "ën" : ""}
                  </Typography>
                  {imeiResult.map((item, idx) => (
                    <Box key={idx} sx={{ p: 2, bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)", borderRadius: 2, mb: 1 }}>
                      <Typography variant="caption" fontWeight={700} color="success.main" display="block" mb={0.5}>
                        IMEI: {item.IMEI} · Furnizimi #{item.supply?.ID}
                      </Typography>
                      <Grid container spacing={1.5}>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Produkti</Typography>
                          <Typography variant="body2" fontWeight={600}>{item.Name}</Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                          <Typography variant="body2" fontWeight={600}>{item.supply?.SupplierName}</Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                          <Typography variant="body2">{item.supply?.Date ? fmtDateTime(item.supply.Date) : "—"}</Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Statusi</Typography>
                          <Chip label={item.supply?.SupplyStat} size="small" color={STAT_COLOR[item.supply?.SupplyStat] ?? "default"} variant="outlined" />
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Ngjyra</Typography>
                          <Typography variant="body2">{item.Color || "—"}</Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Memoria</Typography>
                          <Typography variant="body2">{item.Storage || "—"}</Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary" display="block">Çmimi blerjes</Typography>
                          <Typography variant="body2">{item.Price} {item.Currency}</Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  ))}
                </Box>
              ) : (
                <Box sx={{ p: 2, bgcolor: "rgba(234,88,12,0.09)", border: "1px solid rgba(234,88,12,0.30)", borderRadius: 2 }}>
                  <Typography variant="body2" color="#ea580c">IMEI nuk u gjet në asnjë furnizim.</Typography>
                </Box>
              )}
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Balance cards — admin only */}
      {isAdmin && <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ bgcolor: "rgba(37,99,235,0.09)", border: "1px solid rgba(37,99,235,0.30)" }}>
            <CardContent>
              <Typography variant="caption" color="#3b82f6" fontWeight={600} textTransform="uppercase">Balanca EUR</Typography>
              <Typography variant="h4" fontWeight={700} color="primary.main">€ {balance?.toFixed(2)}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ bgcolor: "rgba(124,58,237,0.09)", border: "1px solid rgba(124,58,237,0.30)" }}>
            <CardContent>
              <Typography variant="caption" color="#7c3aed" fontWeight={600} textTransform="uppercase">Balanca ALL</Typography>
              <Typography variant="h4" fontWeight={700} color="#8b5cf6">{ALL_Balance?.toFixed(0)} L</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)" }}>
            <CardContent>
              <Typography variant="caption" color="#16a34a" fontWeight={600} textTransform="uppercase">Gjithsej (1 € = {eurAllRate.toFixed(2)} L)</Typography>
              <Typography variant="h4" fontWeight={700} color="#16a34a">{fmtAll(balanceInAll(balance, ALL_Balance, eurAllRate))}</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>}

      {/* Supply table */}
      <Card>
        <CardContent sx={{ px: 2, py: 1.5, borderBottom: "1px solid", borderColor: "divider", display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <TextField
            size="small"
            placeholder="Kërko sipas NR..."
            value={supplyNrSearch}
            onChange={(e) => setSupplyNrSearch(e.target.value)}
            InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: "text.disabled" }} /> }}
            sx={{ width: 180 }}
          />
          <TextField
            size="small"
            placeholder="Kërko sipas furnitorit..."
            value={supplierSearch}
            onChange={(e) => setSupplierSearch(e.target.value)}
            InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: "text.disabled" }} /> }}
            sx={{ width: 280 }}
          />
        </CardContent>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>NR</TableCell>
                  <TableCell>Furnitori</TableCell>
                  <TableCell>Vlera</TableCell>
                  <TableCell>Dyqani</TableCell>
                  <TableCell>Data</TableCell>
                  <TableCell>Statusi</TableCell>
                  <TableCell>Pa Paguar</TableCell>
                  <TableCell>Paguar</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredSupply.slice(0, limit).map((s) => (
                  <TableRow key={s.ID}>
                    <TableCell sx={{ color: "text.secondary" }}>#{s.ID}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{s.SupplierName}</TableCell>
                    <TableCell>{s.SupplyValue} {s.SupplyCurrency}</TableCell>
                    <TableCell sx={{ color: "text.secondary" }}>{stores.find((st) => st.StoreID === s.StoreID)?.StoreName ?? "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>{s.Date ? fmtDateTime(s.Date) : "—"}</TableCell>
                    <TableCell>
                      <Chip label={s.SupplyStat} size="small" color={STAT_COLOR[s.SupplyStat] ?? "default"} variant="outlined" />
                    </TableCell>
                    <TableCell sx={{ color: s.AmountDue > 0 ? "warning.main" : "inherit", fontWeight: s.AmountDue > 0 ? 600 : 400 }}>
                      {s.AmountDue}
                    </TableCell>
                    <TableCell>{s.AmountPaid}</TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 1 }}>
                        {isAdmin && s.SupplyStat === "unpaid" && (
                          <Button size="small" variant="contained" startIcon={<Payment fontSize="small" />}
                            onClick={() => { setIsPaySupplyOpen(true); setSelectedSupplier(s); }}>
                            Paguaj
                          </Button>
                        )}
                        <Button size="small" variant="outlined" startIcon={<Inventory2 fontSize="small" />}
                          onClick={() => fetchSupplyProducts(s)}>
                          Produktet
                        </Button>
                        <Button size="small" variant="outlined" color="error" startIcon={<Download fontSize="small" />}
                          onClick={() => handleDownloadInvoice(s)}>
                          Faturë
                        </Button>
                        {isAdmin && (
                          <Button size="small" variant="outlined" color="error" startIcon={<DeleteForever fontSize="small" />}
                            onClick={() => setDeleteSupplyTarget(s)}>
                            Fshi
                          </Button>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredSupply.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 4, color: "text.secondary" }}>Nuk ka furnizime.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <LoadMore shown={Math.min(limit, filteredSupply.length)} total={filteredSupply.length} onClick={() => setLimit((n) => n + PAGE)} />
        </CardContent>
      </Card>

      {/* Add Supply Dialog */}
      <Dialog open={addSupplyOpen} onClose={() => { setAddSupplyOpen(false); setProductQuantity(1); setImeiFields([""]); setPaidOnCreate(false); }} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnizim</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            {/* Supplier info */}
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <SupplierSelect
                  value={newSupply.supplierName}
                  suppliers={suppliers}
                  advanceNote={advanceNote(newSupply.supplierRefId, newSupply.supplyCurrency, paidOnCreate)}
                  onNameChange={(v) => setNewSupply((p) => ({ ...p, supplierName: v }))}
                  onRefIdChange={(id) => setNewSupply((p) => ({ ...p, supplierRefId: id }))}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <TextField label="Monedha" fullWidth select value={newSupply.supplyCurrency}
                  onChange={(e) => { setNewSupply({ ...newSupply, supplyCurrency: e.target.value }); setCurrency(e.target.value); }}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <TextField select label="Dyqani" fullWidth value={newSupply.storeSupplied}
                  onChange={(e) => isAdmin && setNewSupply({ ...newSupply, storeSupplied: e.target.value })}
                  inputProps={{ readOnly: !isAdmin }}
                >
                  {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                    <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
                  ))}
                </TextField>
              </Grid>
            </Grid>

            {/* Product details */}
            <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="subtitle2" fontWeight={600} color="text.secondary">
                Shto produkt
              </Typography>
              <Autocomplete
                options={phoneModels}
                groupBy={(opt) => opt.brand}
                getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt.model_name)}
                isOptionEqualToValue={(opt, val) => opt.model_name === (typeof val === "string" ? val : val?.model_name)}
                value={phoneModels.find((m) => m.model_name === newProduct.name) ?? null}
                inputValue={newProduct.name}
                onInputChange={(_, val) => setNewProduct((prev) => ({ ...prev, name: val }))}
                onChange={(_, val) => {
                  setNewProduct((prev) => ({ ...prev, name: val && typeof val === "object" ? val.model_name : "" }));
                }}
                renderInput={(params) => <TextField {...params} label="Emri i produktit *" fullWidth />}
              />
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi blerjes (${newSupply.supplyCurrency})`} fullWidth type="number" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: parseFloat(e.target.value) })} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi shitjes (${newSupply.supplyCurrency})`} fullWidth type="number" value={newProduct.sale_price} onChange={(e) => setNewProduct({ ...newProduct, sale_price: parseFloat(e.target.value) })} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label="Ngjyra" fullWidth value={newProduct.color} onChange={(e) => setNewProduct({ ...newProduct, color: e.target.value })} /></Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    label="Sasia" fullWidth type="number" value={productQuantity}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    inputProps={{ min: 1 }}
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" fontWeight={600} mb={0.5} color="text.secondary">Gjendja</Typography>
                  <TextField select fullWidth value={newProduct.condition} onChange={(e) => setNewProduct({ ...newProduct, condition: e.target.value })}>
                    <MenuItem value="I ri">I ri</MenuItem>
                    <MenuItem value="I përdorur">I përdorur</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" fontWeight={600} mb={0.5} color="text.secondary">Memoria</Typography>
                  <TextField select fullWidth value={newProduct.storage} onChange={(e) => setNewProduct({ ...newProduct, storage: e.target.value })}>
                    <MenuItem value="">— Pa memorie —</MenuItem>
                    {["32GB","64GB","128GB","256GB","512GB","1TB","2TB"].map((s) => (
                      <MenuItem key={s} value={s}>{s}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </Grid>

              {/* IMEI — one field per unit of "Sasia"; Enter on the last field or Shto adds them all at once */}
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {imeiFields.map((val, idx) => (
                  <TextField
                    key={idx}
                    label={imeiFields.length > 1 ? `IMEI #${idx + 1} *` : "IMEI *"}
                    size="small" fullWidth
                    value={val}
                    onChange={(e) => handleImeiFieldChange(idx, e.target.value)}
                    onKeyDown={(e) => handleImeiKeyDown(e, idx)}
                    inputRef={(el) => { imeiInputRefs.current[idx] = el; }}
                    error={!!imeiError}
                  />
                ))}
                {imeiError && (
                  <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>{imeiError}</Typography>
                )}
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button
                    variant="contained"
                    onClick={handleAddImei}
                    disabled={imeiFields.some((v) => !v.trim()) || !newProduct.name.trim() || imeiChecking}
                    startIcon={imeiChecking ? <CircularProgress size={14} color="inherit" /> : undefined}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    Shto {imeiFields.length > 1 ? `(${imeiFields.length})` : ""}
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={handleGenerateImei}
                    disabled={!newProduct.name.trim()}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    Gjenero {imeiFields.length > 1 ? `(${imeiFields.length})` : ""}
                  </Button>
                </Box>
              </Box>
            </Box>

            {/* Added products summary */}
            {newSupply.products.length > 0 && (
              <Box sx={{ bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)", borderRadius: 2, p: 2 }}>
                <Typography variant="caption" fontWeight={700} color="#16a34a" display="block" mb={1}>
                  {newSupply.products.length} produkte të shtuara
                </Typography>
                {newSupply.products.map((p, i) => (
                  <Box key={i} sx={{
                    display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", py: 0.75,
                    borderBottom: i < newSupply.products.length - 1 ? "1px solid" : "none", borderColor: "rgba(22,163,74,0.30)",
                  }}>
                    <TextField size="small" variant="standard" label="Emri" value={p.name}
                      onChange={(e) => handleEditStagedProduct(i, "name", e.target.value)} sx={{ flex: "1 1 130px" }} />
                    <TextField size="small" variant="standard" label="IMEI" value={p.imei}
                      onChange={(e) => handleEditStagedProduct(i, "imei", e.target.value)}
                      sx={{ flex: "1 1 130px" }} InputProps={{ style: { fontFamily: "monospace", fontSize: 13 } }} />
                    <TextField size="small" variant="standard" type="number" label="Çmimi" value={p.price}
                      onChange={(e) => handleEditStagedProduct(i, "price", parseFloat(e.target.value))} sx={{ width: 70 }} />
                    <TextField size="small" variant="standard" select label="Monedha" value={p.currency}
                      onChange={(e) => handleEditStagedProduct(i, "currency", e.target.value)} sx={{ width: 65 }}>
                      {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </TextField>
                    <TextField size="small" variant="standard" type="number" label="Çmimi shitjes" value={p.sale_price}
                      onChange={(e) => handleEditStagedProduct(i, "sale_price", parseFloat(e.target.value))} sx={{ width: 90 }} />
                    <TextField size="small" variant="standard" label="Ngjyra" value={p.color}
                      onChange={(e) => handleEditStagedProduct(i, "color", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <TextField size="small" variant="standard" label="Memoria" value={p.storage}
                      onChange={(e) => handleEditStagedProduct(i, "storage", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <TextField size="small" variant="standard" select label="Gjendja" value={p.condition}
                      onChange={(e) => handleEditStagedProduct(i, "condition", e.target.value)} sx={{ width: 100 }}>
                      <MenuItem value="I ri">I ri</MenuItem>
                      <MenuItem value="I përdorur">I përdorur</MenuItem>
                    </TextField>
                    <IconButton size="small" color="error" onClick={() => handleRemoveProduct(i)}><Delete fontSize="small" /></IconButton>
                  </Box>
                ))}
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 1, mt: 0.5, borderTop: "1px solid", borderColor: "rgba(22,163,74,0.30)" }}>
                  <Typography variant="body2" fontWeight={700} color="#16a34a">Totali</Typography>
                  <Typography variant="body1" fontWeight={700} color="#16a34a">
                    {totalsLabel(newSupply.products, newSupply.supplyCurrency)}
                  </Typography>
                </Box>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={() => setAddSupplyOpen(false)} color="inherit">Anulo</Button>
          <Box sx={{ flex: 1 }} />
          <FormControlLabel
            control={<Switch checked={paidOnCreate} onChange={(e) => setPaidOnCreate(e.target.checked)} color="success" />}
            label={<Typography variant="body2" fontWeight={500}>Paguar plotësisht</Typography>}
          />
          <Button variant="contained" color={paidOnCreate ? "success" : "primary"} onClick={handleSubmitSupply} disabled={submitting || !newSupply.supplierName.trim() || newSupply.products.length === 0} startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : undefined}>
            Shto Furnizimin ({newSupply.products.length} produkte)
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Accessories Dialog */}
      <Dialog open={addAccessoriesOpen} onClose={() => { setAddAccessoriesOpen(false); setAccessoryCount(1); }} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnizim Aksesorësh</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            {/* Supplier info */}
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <SupplierSelect
                  value={newAccesoriesSupply.supplierName}
                  suppliers={suppliers}
                  advanceNote={advanceNote(newAccesoriesSupply.supplierRefId, newAccesoriesSupply.supplyCurrency)}
                  onNameChange={(v) => setNewAccesoriesSupply((p) => ({ ...p, supplierName: v }))}
                  onRefIdChange={(id) => setNewAccesoriesSupply((p) => ({ ...p, supplierRefId: id }))}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <TextField select label="Monedha" fullWidth value={newAccesoriesSupply.supplyCurrency} onChange={(e) => setNewAccesoriesSupply({ ...newAccesoriesSupply, supplyCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <TextField select label="Dyqani" fullWidth value={newAccesoriesSupply.storeSupplied}
                  onChange={(e) => isAdmin && setNewAccesoriesSupply({ ...newAccesoriesSupply, storeSupplied: e.target.value })}
                  inputProps={{ readOnly: !isAdmin }}
                >
                  {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                    <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
                  ))}
                </TextField>
              </Grid>
            </Grid>

            {/* Accessory details */}
            <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="subtitle2" fontWeight={600} color="text.secondary">Shto aksesor</Typography>
              <Autocomplete
                freeSolo
                options={accModels}
                groupBy={(opt) => opt.category}
                getOptionLabel={(opt) => typeof opt === "string" ? opt : opt.name}
                value={accModels.find((m) => m.name === newAccessory.name) || newAccessory.name}
                onChange={(_, val) => setNewAccessory({ ...newAccessory, name: typeof val === "string" ? val : (val?.name ?? "") })}
                onInputChange={(_, val) => setNewAccessory({ ...newAccessory, name: val })}
                renderInput={(params) => <TextField {...params} label="Emri i aksesorit *" fullWidth />}
              />
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi blerjes (${newAccesoriesSupply.supplyCurrency})`} type="number" fullWidth value={newAccessory.price} onChange={(e) => setNewAccessory({ ...newAccessory, price: parseFloat(e.target.value) })} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi shitjes (${newAccesoriesSupply.supplyCurrency})`} type="number" fullWidth value={newAccessory.salePrice} onChange={(e) => setNewAccessory({ ...newAccessory, salePrice: e.target.value })} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label="Ngjyra (opsionale)" fullWidth value={newAccessory.color} onChange={(e) => setNewAccessory({ ...newAccessory, color: e.target.value })} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label="Specifikimet (opsionale)" fullWidth placeholder="p.sh. 25W, ANC..." value={newAccessory.storage} onChange={(e) => setNewAccessory({ ...newAccessory, storage: e.target.value })} /></Grid>
              </Grid>

              {/* IMEI + quantity row — Enter or Shto adds instantly */}
              <Box sx={{ display: "flex", gap: 1 }}>
                <TextField
                  label="IMEI (opsionale)" size="small" sx={{ flex: 2 }}
                  value={newAccessory.imei}
                  onChange={(e) => setNewAccessory({ ...newAccessory, imei: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && handleAddAccesories()}
                  helperText="Shtyp Enter ose Shto për ta shtuar menjëherë"
                />
                <TextField
                  label="Sasia" size="small" type="number" sx={{ flex: 1 }}
                  value={accessoryCount}
                  onChange={(e) => setAccessoryCount(Math.max(1, Number(e.target.value)))}
                  inputProps={{ min: 1 }}
                />
                <Button
                  variant="contained"
                  onClick={handleAddAccesories}
                  disabled={!newAccessory.name.trim()}
                  sx={{ whiteSpace: "nowrap", alignSelf: "flex-start" }}
                >
                  Shto {accessoryCount > 1 ? `(${accessoryCount})` : ""}
                </Button>
              </Box>
            </Box>

            {/* Added accessories list */}
            {newAccesoriesSupply.accesories.length > 0 && (
              <Box sx={{ bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)", borderRadius: 2, p: 2 }}>
                <Typography variant="caption" fontWeight={700} color="#16a34a" display="block" mb={1}>
                  {newAccesoriesSupply.accesories.length} aksesorë të shtuar
                </Typography>
                {newAccesoriesSupply.accesories.map((acc, i) => (
                  <Box key={i} sx={{
                    display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", py: 0.75,
                    borderBottom: i < newAccesoriesSupply.accesories.length - 1 ? "1px solid" : "none", borderColor: "rgba(22,163,74,0.30)",
                  }}>
                    <TextField size="small" variant="standard" label="Emri" value={acc.name}
                      onChange={(e) => handleEditStagedAccessory(i, "name", e.target.value)} sx={{ flex: "1 1 130px" }} />
                    <TextField size="small" variant="standard" label="IMEI / Serial" value={acc.imei}
                      onChange={(e) => handleEditStagedAccessory(i, "imei", e.target.value)}
                      sx={{ flex: "1 1 130px" }} InputProps={{ style: { fontFamily: "monospace", fontSize: 13 } }} />
                    <TextField size="small" variant="standard" type="number" label="Çmimi" value={acc.price}
                      onChange={(e) => handleEditStagedAccessory(i, "price", parseFloat(e.target.value))} sx={{ width: 70 }} />
                    <TextField size="small" variant="standard" select label="Monedha" value={acc.Currency}
                      onChange={(e) => handleEditStagedAccessory(i, "Currency", e.target.value)} sx={{ width: 65 }}>
                      {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </TextField>
                    <TextField size="small" variant="standard" type="number" label="Çmimi shitjes" value={acc.salePrice}
                      onChange={(e) => handleEditStagedAccessory(i, "salePrice", e.target.value)} sx={{ width: 90 }} />
                    <TextField size="small" variant="standard" label="Ngjyra" value={acc.color}
                      onChange={(e) => handleEditStagedAccessory(i, "color", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <TextField size="small" variant="standard" label="Specifikimet" value={acc.storage}
                      onChange={(e) => handleEditStagedAccessory(i, "storage", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <IconButton size="small" color="error" onClick={() => setNewAccesoriesSupply((prev) => ({ ...prev, accesories: prev.accesories.filter((_, idx) => idx !== i) }))}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 1, mt: 0.5, borderTop: "1px solid", borderColor: "rgba(22,163,74,0.30)" }}>
                  <Typography variant="body2" fontWeight={700} color="#16a34a">Totali</Typography>
                  <Typography variant="body1" fontWeight={700} color="#16a34a">
                    {totalsLabel(newAccesoriesSupply.accesories, newAccesoriesSupply.supplyCurrency)}
                  </Typography>
                </Box>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddAccessoriesOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" color="success" onClick={handleAddAccessory} disabled={submitting || !newAccesoriesSupply.supplierName.trim() || newAccesoriesSupply.accesories.length === 0} startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : undefined}>
            Shto Furnizimin ({newAccesoriesSupply.accesories.length} aksesorë)
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Service Parts Dialog */}
      <Dialog open={addServicePartsOpen} onClose={() => { setAddServicePartsOpen(false); setServicePartCount(1); }} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnizim Pjesësh Shërbimi</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <SupplierSelect
                  value={newServicePartsSupply.supplierName}
                  suppliers={suppliers}
                  advanceNote={advanceNote(newServicePartsSupply.supplierRefId, newServicePartsSupply.supplyCurrency)}
                  onNameChange={(v) => setNewServicePartsSupply((p) => ({ ...p, supplierName: v }))}
                  onRefIdChange={(id) => setNewServicePartsSupply((p) => ({ ...p, supplierRefId: id }))}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <TextField select label="Monedha" fullWidth value={newServicePartsSupply.supplyCurrency}
                  onChange={(e) => setNewServicePartsSupply({ ...newServicePartsSupply, supplyCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <TextField select label="Dyqani" fullWidth value={newServicePartsSupply.storeSupplied}
                  onChange={(e) => isAdmin && setNewServicePartsSupply({ ...newServicePartsSupply, storeSupplied: e.target.value })}
                  inputProps={{ readOnly: !isAdmin }}
                >
                  {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                    <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
                  ))}
                </TextField>
              </Grid>
            </Grid>

            <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="subtitle2" fontWeight={600} color="text.secondary">Shto pjesë</Typography>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField label="Emri i pjesës *" fullWidth value={newServicePart.name}
                    onChange={(e) => setNewServicePart({ ...newServicePart, name: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && handleAddServicePart()}
                    placeholder="p.sh. Ekran iPhone 13, Bateri Samsung S21" />
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField label={`Çmimi (${newServicePartsSupply.supplyCurrency})`} fullWidth type="number"
                    value={newServicePart.price}
                    onChange={(e) => setNewServicePart({ ...newServicePart, price: parseFloat(e.target.value) || 0 })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField label="Sasia" fullWidth type="number" value={servicePartCount}
                    onChange={(e) => setServicePartCount(Math.max(1, Number(e.target.value)))}
                    inputProps={{ min: 1 }} />
                </Grid>
              </Grid>
              <Button variant="contained" color="warning" onClick={handleAddServicePart}
                disabled={!newServicePart.name.trim()} sx={{ alignSelf: "flex-start" }}>
                Shto {servicePartCount > 1 ? `(${servicePartCount})` : ""}
              </Button>
            </Box>

            {newServicePartsSupply.parts.length > 0 && (
              <Box sx={{ bgcolor: "rgba(234,88,12,0.09)", border: "1px solid rgba(234,88,12,0.30)", borderRadius: 2, p: 2 }}>
                <Typography variant="caption" fontWeight={700} color="#d97706" display="block" mb={1}>
                  {newServicePartsSupply.parts.length} pjesë të shtuara
                </Typography>
                {newServicePartsSupply.parts.map((p, i) => (
                  <Box key={i} sx={{
                    display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", py: 0.75,
                    borderBottom: i < newServicePartsSupply.parts.length - 1 ? "1px solid" : "none", borderColor: "rgba(234,88,12,0.30)",
                  }}>
                    <TextField size="small" variant="standard" label="Emri" value={p.name}
                      onChange={(e) => handleEditStagedServicePart(i, "name", e.target.value)} sx={{ flex: "1 1 160px" }} />
                    <TextField size="small" variant="standard" type="number" label="Çmimi" value={p.price}
                      onChange={(e) => handleEditStagedServicePart(i, "price", parseFloat(e.target.value))} sx={{ width: 80 }} />
                    <TextField size="small" variant="standard" select label="Monedha" value={p.currency}
                      onChange={(e) => handleEditStagedServicePart(i, "currency", e.target.value)} sx={{ width: 65 }}>
                      {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </TextField>
                    <IconButton size="small" color="error"
                      onClick={() => setNewServicePartsSupply((prev) => ({ ...prev, parts: prev.parts.filter((_, idx) => idx !== i) }))}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 1, mt: 0.5, borderTop: "1px solid", borderColor: "rgba(234,88,12,0.30)" }}>
                  <Typography variant="body2" fontWeight={700} color="#d97706">Totali</Typography>
                  <Typography variant="body1" fontWeight={700} color="#d97706">
                    {totalsLabel(newServicePartsSupply.parts, newServicePartsSupply.supplyCurrency)}
                  </Typography>
                </Box>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddServicePartsOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" color="warning" onClick={handleSubmitServiceParts}
            disabled={submitting || !newServicePartsSupply.supplierName.trim() || newServicePartsSupply.parts.length === 0}
            startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : undefined}>
            Shto Furnizimin ({newServicePartsSupply.parts.length} pjesë)
          </Button>
        </DialogActions>
      </Dialog>

      {/* Pay Supply Dialog */}
      <Dialog open={isPaySupplyOpen} onClose={() => setIsPaySupplyOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Paguaj Furnizimin #{selectedSupplier?.ID}</DialogTitle>
        <DialogContent>
          {selectedSupplier && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              {/* Supply info cards */}
              <Grid container spacing={1.5} sx={{ mt: 0 }}>
                <Grid size={{ xs: 6 }}>
                  <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
                    <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                    <Typography fontWeight={600} fontSize={14}>{selectedSupplier.SupplierName}</Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
                    <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                    <Typography fontWeight={600} fontSize={14}>
                      {selectedSupplier.Date ? fmtDateTime(selectedSupplier.Date) : "—"}
                    </Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <Box sx={{ p: 1.5, bgcolor: "rgba(37,99,235,0.09)", borderRadius: 2, border: "1px solid rgba(37,99,235,0.30)" }}>
                    <Typography variant="caption" color="#3b82f6" display="block">Totali</Typography>
                    <Typography fontWeight={700} fontSize={15} color="primary.main">
                      {selectedSupplier.SupplyValue} {selectedSupplier.SupplyCurrency}
                    </Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <Box sx={{ p: 1.5, bgcolor: "rgba(22,163,74,0.09)", borderRadius: 2, border: "1px solid rgba(22,163,74,0.30)" }}>
                    <Typography variant="caption" color="#16a34a" display="block">Paguar</Typography>
                    <Typography fontWeight={700} fontSize={15} color="success.main">
                      {selectedSupplier.AmountPaid} {selectedSupplier.SupplyCurrency}
                    </Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <Box sx={{ p: 1.5, bgcolor: "rgba(234,88,12,0.09)", borderRadius: 2, border: "1px solid rgba(234,88,12,0.30)" }}>
                    <Typography variant="caption" color="#d97706" display="block">Mbetur</Typography>
                    <Typography fontWeight={700} fontSize={15} color="#ea580c">
                      {selectedSupplier.AmountDue} {selectedSupplier.SupplyCurrency}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>

              {/* Quick-fill buttons */}
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button size="small" variant="outlined" onClick={() => setPaymentAmount(Number(selectedSupplier.AmountDue))}>
                  Paguaj gjithçka ({selectedSupplier.AmountDue} {selectedSupplier.SupplyCurrency})
                </Button>
                <Button size="small" variant="outlined" color="inherit" onClick={() => setPaymentAmount(Math.floor(selectedSupplier.AmountDue / 2))}>
                  Gjysma
                </Button>
              </Box>

              <TextField
                label="Shuma e pagesës"
                type="number"
                fullWidth
                value={paymentAmount}
                onChange={(e) => {
                  // Can't pay more than what's still due — that's what would
                  // push total paid past the supply's total.
                  const due = Number(selectedSupplier.AmountDue) || 0;
                  const val = Number(e.target.value);
                  setPaymentAmount(val > due ? due : val);
                }}
                inputProps={{ min: 0, max: Number(selectedSupplier.AmountDue) || 0, step: "0.01" }}
                helperText={paymentAmount > 0 && selectedSupplier.AmountDue
                  ? `Mbetet pas pagesës: ${(selectedSupplier.AmountDue - paymentAmount).toFixed(2)} ${selectedSupplier.SupplyCurrency}`
                  : `Maksimumi: ${selectedSupplier.AmountDue} ${selectedSupplier.SupplyCurrency}`}
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setIsPaySupplyOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" onClick={paySupply} disabled={!paymentAmount || paymentAmount <= 0}>
            Paguaj {paymentAmount > 0 ? `${paymentAmount} ${selectedSupplier?.SupplyCurrency}` : ""}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Supplier Products Modal */}
      <Dialog
        open={supplierProductsModalOpen}
        onClose={() => { if (!savingEdits) { setSupplierProductsModalOpen(false); setProductsEditMode(false); } }}
        maxWidth="lg" fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, pb: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          Furnizim #{selectedSupply?.ID}
          {isAdmin && !productsEditMode && (
            <Button size="small" variant="outlined" startIcon={<Edit fontSize="small" />} onClick={handleEnterEditMode}>
              Ndrysho
            </Button>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {selectedSupply && (
            <>
              {/* Summary cards */}
              <Grid container spacing={1.5} sx={{ mb: 2 }}>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                      {productsEditMode ? (
                        <TextField
                          size="small" variant="standard" fullWidth
                          value={editHeaderForm.SupplierName}
                          onChange={(e) => setEditHeaderForm({ ...editHeaderForm, SupplierName: e.target.value })}
                        />
                      ) : (
                        <Typography fontWeight={700} fontSize={14}>{selectedSupply.SupplierName}</Typography>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                      {productsEditMode ? (
                        <TextField
                          size="small" variant="standard" fullWidth type="date"
                          value={editHeaderForm.Date}
                          onChange={(e) => setEditHeaderForm({ ...editHeaderForm, Date: e.target.value })}
                        />
                      ) : (
                        <Typography fontWeight={700} fontSize={14}>{fmtDateTime(selectedSupply.Date)}</Typography>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Dyqani</Typography>
                      <Typography fontWeight={700} fontSize={14}>{stores.find((s) => s.StoreID === selectedSupply.StoreID)?.StoreName ?? "—"}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Statusi</Typography>
                      {(() => {
                        const liveStat = productsEditMode
                          ? (Math.max(0, (parseFloat(editHeaderForm.SupplyValue) || 0) - (parseFloat(editHeaderForm.AmountPaid) || 0)) <= 0 ? "Paid" : "unpaid")
                          : selectedSupply.SupplyStat;
                        return <Chip label={liveStat} size="small" color={STAT_COLOR[liveStat] ?? "default"} variant="outlined" />;
                      })()}
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              {/* Financial summary */}
              <Card variant="outlined" sx={{ mb: 2 }}>
                <CardContent sx={{ py: 1.5, "&:last-child": { pb: 1.5 } }}>
                  <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" display="block">Totali</Typography>
                      {productsEditMode ? (
                        <>
                          <Box sx={{ display: "flex", gap: 0.5 }}>
                            <TextField
                              size="small" variant="standard" type="number" sx={{ width: 110 }}
                              value={editHeaderForm.SupplyValue}
                              onChange={(e) => setEditHeaderForm({ ...editHeaderForm, SupplyValue: e.target.value })}
                            />
                            <TextField
                              size="small" variant="standard" select sx={{ width: 65 }}
                              value={editHeaderForm.SupplyCurrency}
                              onChange={(e) => handleEditSupplyCurrency(e.target.value)}
                            >
                              {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                            </TextField>
                          </Box>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {`Rillogaritet nga çmimet e produkteve (${editHeaderForm.SupplyCurrency})`}
                            {Object.values(editRows).some((r) => (r.Currency || "EUR") !== editHeaderForm.SupplyCurrency) &&
                              " — produktet në monedhë tjetër nuk përfshihen"}
                          </Typography>
                        </>
                      ) : (
                        <Typography fontWeight={700} fontSize={17}>{parseFloat(selectedSupply.SupplyValue || 0).toFixed(2)} {selectedSupply.SupplyCurrency}</Typography>
                      )}
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" display="block">Paguar</Typography>
                      {productsEditMode ? (
                        <>
                          <TextField
                            size="small" variant="standard" type="number" sx={{ width: 110 }}
                            value={editHeaderForm.AmountPaid}
                            onChange={(e) => setEditHeaderForm({ ...editHeaderForm, AmountPaid: e.target.value })}
                            inputProps={{ min: 0 }}
                          />
                          <Typography variant="caption" color="text.secondary" display="block">
                            {`${editHeaderForm.SupplyCurrency} · përditëson edhe bilancin e dyqanit`}
                          </Typography>
                        </>
                      ) : (
                        <Typography fontWeight={700} fontSize={17} color="success.main">{parseFloat(selectedSupply.AmountPaid || 0).toFixed(2)} {selectedSupply.SupplyCurrency}</Typography>
                      )}
                    </Box>
                    {(() => {
                      const amountPaid = parseFloat((productsEditMode ? editHeaderForm.AmountPaid : selectedSupply.AmountPaid) || 0);
                      const amountDue = productsEditMode
                        ? Math.max(0, (parseFloat(editHeaderForm.SupplyValue) || 0) - amountPaid)
                        : parseFloat(selectedSupply.AmountDue || 0);
                      if (amountDue <= 0) return null;
                      return (
                        <Box>
                          <Typography variant="caption" color="text.secondary" display="block">Mbetur</Typography>
                          <Typography fontWeight={700} fontSize={17} color="warning.main">{amountDue.toFixed(2)} {productsEditMode ? editHeaderForm.SupplyCurrency : selectedSupply.SupplyCurrency}</Typography>
                          {productsEditMode && (
                            <Typography variant="caption" color="text.secondary" display="block">Rillogaritet nga totali</Typography>
                          )}
                        </Box>
                      );
                    })()}
                  </Box>
                  {productsEditMode && (
                    <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                      Ndryshimi i vlerës rillogarit automatikisht shumën e papaguar.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {/* Products table */}
          <Card variant="outlined" sx={{ overflow: "hidden" }}>
            <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid", borderColor: "divider", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Typography fontWeight={600} fontSize={14}>Produktet ({supplierProducts.length})</Typography>
              {!productsEditMode && supplierProducts.some((p) => p.inStock) && (
                <Typography variant="caption" color="text.secondary">
                  {supplierProducts.filter((p) => p.inStock).length} në stok · klik "Kthe" për produkt defektoz
                </Typography>
              )}
            </Box>
            {supplierProducts.length > 0 ? (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Emri</TableCell>
                      <TableCell>IMEI</TableCell>
                      <TableCell>Ngjyra</TableCell>
                      <TableCell>Memoria</TableCell>
                      <TableCell align="right">Çmimi blerjes</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {supplierProducts.map((p) => {
                      const row = editRows[p.ID];
                      return (
                        <TableRow key={p.ID} sx={p.inStock ? {} : { opacity: 0.5 }}>
                          {productsEditMode && row ? (
                            <>
                              <TableCell>
                                <TextField size="small" variant="standard" fullWidth value={row.Name}
                                  onChange={(e) => handleEditRowChange(p.ID, "Name", e.target.value)} />
                              </TableCell>
                              <TableCell>
                                <TextField size="small" variant="standard" fullWidth value={row.IMEI}
                                  onChange={(e) => handleEditRowChange(p.ID, "IMEI", e.target.value)} />
                              </TableCell>
                              <TableCell>
                                <TextField size="small" variant="standard" fullWidth value={row.Color}
                                  onChange={(e) => handleEditRowChange(p.ID, "Color", e.target.value)} />
                              </TableCell>
                              <TableCell>
                                <TextField size="small" variant="standard" fullWidth value={row.Storage}
                                  onChange={(e) => handleEditRowChange(p.ID, "Storage", e.target.value)} />
                              </TableCell>
                              <TableCell align="right">
                                <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                                  <TextField size="small" variant="standard" type="number" sx={{ width: 70 }} value={row.Price}
                                    onChange={(e) => handleEditRowChange(p.ID, "Price", e.target.value)} />
                                  <TextField size="small" variant="standard" select sx={{ width: 65 }} value={row.Currency}
                                    onChange={(e) => handleEditRowChange(p.ID, "Currency", e.target.value)}>
                                    {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                  </TextField>
                                </Box>
                              </TableCell>
                              <TableCell />
                            </>
                          ) : (
                            <>
                              <TableCell sx={{ fontWeight: 500 }}>{p.Name}</TableCell>
                              <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>{p.IMEI || "—"}</TableCell>
                              <TableCell>{p.Color || "—"}</TableCell>
                              <TableCell>{p.Storage || "—"}</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 600 }}>{parseFloat(p.Price || 0).toFixed(2)} {p.Currency}</TableCell>
                              <TableCell align="right">
                                {p.inStock && p.IMEI && isAdmin ? (
                                  <Button size="small" variant="outlined" color="error" onClick={() => setReturnProduct(p)}>
                                    Kthe
                                  </Button>
                                ) : p.sold ? (
                                  <Chip label="Shitur" size="small" variant="outlined" sx={{ fontSize: 11, opacity: 0.6 }} />
                                ) : (
                                  <Chip label="Kthyer" size="small" color="warning" variant="outlined" sx={{ fontSize: 11 }} />
                                )}
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography color="text.secondary" sx={{ p: 3 }}>
                Produktet e këtij furnizimi janë shitur.
              </Typography>
            )}
          </Card>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {productsEditMode ? (
            <>
              <Button onClick={handleCancelEdit} color="inherit" disabled={savingEdits}>Anulo</Button>
              <Button
                variant="contained"
                onClick={handleSaveAllEdits}
                disabled={savingEdits}
                startIcon={savingEdits ? <CircularProgress size={14} color="inherit" /> : null}
              >
                Ruaj ndryshimet
              </Button>
            </>
          ) : (
            <Button onClick={() => setSupplierProductsModalOpen(false)} variant="outlined">Mbyll</Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Return product confirmation dialog */}
      <Dialog open={!!returnProduct} onClose={() => setReturnProduct(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600, color: "error.main" }}>Konfirmo kthimin</DialogTitle>
        <DialogContent>
          {returnProduct && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="body2">
                Produkti do të hiqet nga stoku dhe vlera e tij do të zbritet nga furnizimi.
              </Typography>
              <Box sx={{ p: 1.5, bgcolor: "rgba(234,88,12,0.09)", border: "1px solid rgba(234,88,12,0.30)", borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">Produkt</Typography>
                <Typography fontWeight={700}>{returnProduct.Name}</Typography>
                <Typography variant="caption" sx={{ fontFamily: "monospace" }} color="text.secondary">{returnProduct.IMEI}</Typography>
                <Typography variant="body2" fontWeight={600} color="error.main" mt={0.5}>
                  − {parseFloat(returnProduct.Price || 0).toFixed(2)} {returnProduct.Currency}
                </Typography>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReturnProduct(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" onClick={handleConfirmReturn}>Konfirmo kthimin</Button>
        </DialogActions>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onClose={() => { setImportOpen(false); setImportRows([]); setImportType("phone"); }} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 600 }}>Import CSV / Excel</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
            <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
              <Box sx={{ flex: "1 1 200px" }}>
                <SupplierSelect
                  value={importSupplierName}
                  suppliers={suppliers}
                  advanceNote={advanceNote(importSupplierRefId, importCurrency)}
                  onNameChange={(v) => setImportSupplierName(v)}
                  onRefIdChange={(id) => setImportSupplierRefId(id)}
                />
              </Box>
              <TextField
                select
                label="Lloji"
                value={importType}
                onChange={(e) => setImportType(e.target.value)}
                sx={{ flex: "0 0 140px" }}
              >
                <MenuItem value="phone">Telefon</MenuItem>
                <MenuItem value="accessory">Aksesor</MenuItem>
              </TextField>
              <TextField
                select
                label="Monedha"
                value={importCurrency}
                onChange={(e) => setImportCurrency(e.target.value)}
                sx={{ flex: "0 0 120px" }}
              >
                {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
              <TextField
                select
                label="Dyqani"
                value={importStore}
                onChange={(e) => isAdmin && setImportStore(e.target.value)}
                inputProps={{ readOnly: !isAdmin }}
                sx={{ flex: "1 1 160px" }}
              >
                {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                  <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
                ))}
              </TextField>
              <Button
                variant="outlined"
                startIcon={<FileUpload />}
                onClick={() => fileInputRef.current?.click()}
                sx={{ alignSelf: "center" }}
              >
                Zgjidh skedarin
              </Button>
            </Box>
            <Typography variant="caption" color="text.secondary">
              {importType === "accessory"
                ? "Kolonat e pranuara: Name, Price, SalePrice, Currency, Color, Storage, IMEI, Condition (IMEI opsionale — shto numrin serial p.sh. për AirPods, ose lëre bosh dhe gjenerohet automatikisht)"
                : "Kolonat e pranuara: Name, Price, SalePrice, Currency, Color, Storage, IMEI, Condition (një rresht për produkt/IMEI)"}
            </Typography>
            {importRows.length > 0 && (
              <TableContainer sx={{ maxHeight: 400, border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>#</TableCell>
                      <TableCell>Emri</TableCell>
                      <TableCell>IMEI</TableCell>
                      <TableCell>Çmimi</TableCell>
                      <TableCell>Shitja</TableCell>
                      <TableCell>Monedha</TableCell>
                      <TableCell>Ngjyra</TableCell>
                      <TableCell>Memoria</TableCell>
                      <TableCell>Gjendja</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importRows.map((row, i) => {
                      const invalid = !row.Name || (importType === "phone" && !row.IMEI);
                      return (
                        <TableRow key={i} sx={invalid ? { bgcolor: "rgba(234,88,12,0.09)" } : {}}>
                          <TableCell sx={{ color: "text.secondary" }}>{i + 1}</TableCell>
                          <TableCell sx={{ fontWeight: 500, color: !row.Name ? "error.main" : "inherit" }}>
                            {row.Name || "—"}
                          </TableCell>
                          <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: !row.IMEI ? (importType === "phone" ? "error.main" : "text.disabled") : "text.secondary" }}>
                            {row.IMEI || (importType === "phone" ? "Mungon" : "Auto-gjenerohet")}
                          </TableCell>
                          <TableCell>{row.Price}</TableCell>
                          <TableCell>{row.SalePrice}</TableCell>
                          <TableCell>{row.Currency}</TableCell>
                          <TableCell>{row.Color}</TableCell>
                          <TableCell>{row.Storage}</TableCell>
                          <TableCell>{row.Condition || "I ri"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {importRows.length > 0 && (() => {
              const isAcc = importType === "accessory";
              const valid = importRows.filter((r) => r.Name && (isAcc || r.IMEI));
              const invalid = importRows.filter((r) => !r.Name || (!isAcc && !r.IMEI));
              return (
                <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
                  <Chip label={`${importRows.length} rreshta total`} size="small" />
                  <Chip label={`${valid.length} të vlefshëm`} size="small" color="success" />
                  {invalid.length > 0 && (
                    <Chip label={`${invalid.length} me gabime (do të kalohen)`} size="small" color="warning" />
                  )}
                </Box>
              );
            })()}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => { setImportOpen(false); setImportRows([]); setImportType("phone"); }} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            color="success"
            onClick={handleConfirmImport}
            disabled={importLoading || importRows.filter((r) => r.Name && (importType === "accessory" || r.IMEI)).length === 0 || !importSupplierName.trim()}
            startIcon={importLoading ? <CircularProgress size={14} /> : undefined}
          >
            Konfirmo Importin ({importRows.filter((r) => r.Name && (importType === "accessory" || r.IMEI)).length} produkte)
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Supply Confirmation */}
      <Dialog open={!!deleteSupplyTarget} onClose={() => setDeleteSupplyTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600, color: "error.main" }}>Fshi furnizimin</DialogTitle>
        <DialogContent>
          {deleteSupplyTarget && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="body2">
                Ky veprim do të fshijë furnizimin, të gjitha produktet e tij nga stoku dhe porositë ku këto produkte janë shitur. Ky veprim nuk mund të kthehet.
              </Typography>
              {deleteImpact === null && <Typography variant="caption" color="text.secondary">Duke kontrolluar porositë...</Typography>}
              {deleteImpact === "error" && <Typography variant="caption" color="warning.main">Nuk u kontrolluan dot porositë e lidhura.</Typography>}
              {deleteImpact && deleteImpact !== "error" && (
                deleteImpact.orders > 0 ? (
                  <Alert severity="warning" sx={{ py: 0 }}>
                    {deleteImpact.removed} porosi do të fshihen plotësisht
                    {deleteImpact.orders > deleteImpact.removed ? ` dhe ${deleteImpact.orders - deleteImpact.removed} do të ndryshohen (hiqen vetëm produktet nga ky furnizim)` : ""}.
                  </Alert>
                ) : (
                  <Typography variant="caption" color="text.secondary">Asnjë porosi nuk është e lidhur me këtë furnizim.</Typography>
                )
              )}
              <Box sx={{ p: 1.5, bgcolor: "rgba(234,88,12,0.09)", border: "1px solid rgba(234,88,12,0.30)", borderRadius: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">Furnizimi</Typography>
                <Typography fontWeight={700}>#{deleteSupplyTarget.ID} · {deleteSupplyTarget.SupplierName}</Typography>
                <Typography variant="body2" color="error.main" fontWeight={600} mt={0.5}>
                  {deleteSupplyTarget.SupplyValue} {deleteSupplyTarget.SupplyCurrency}
                </Typography>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteSupplyTarget(null)} color="inherit">Anulo</Button>
          <Button variant="contained" color="error" startIcon={<DeleteForever />} onClick={handleConfirmDeleteSupply}>
            Fshi Furnizimin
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
