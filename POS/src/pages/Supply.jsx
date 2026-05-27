import {
  Add, Delete, Download, DownloadForOffline, Inventory2, Payment, Search,
  FileUpload, TableChart,
} from "@mui/icons-material";
import { fmtDate } from "../lib/date";
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, MenuItem, Snackbar, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, TextField,
  Typography, Grid, Chip, CircularProgress,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import dayjs from "dayjs";
import {
  getStores, getSupply, getTotalBalance, getTotalALLBalance,
  addSupply, getSupplyProducts, paySupplyAmount,
  searchSupplyByImei, getOrders, getExpenses, getPhoneModels, getAccessoryModels,
} from "../services/api";
import { supabase } from "../lib/supabase";
import PageHeader from "../components/PageHeader";

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "ALL"];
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

export default function SupplyPage() {
  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  const storeId = localStorage.getItem("StoreID");
  const turnId = localStorage.getItem("Turn");

  const [supply, setSupply] = useState([]);
  const [stores, setStores] = useState([]);
  const [balance, setBalance] = useState(null);
  const [ALL_Balance, setALL_Balance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("EUR");

  const [addSupplyOpen, setAddSupplyOpen] = useState(false);
  const [formTabValue, setFormTabValue] = useState(0);
  const [newSupply, setNewSupply] = useState({ supplierName: "", supplyCurrency: "EUR", storeSupplied: storeId ?? 0, products: [] });
  const [newProduct, setNewProduct] = useState({ name: "", price: 0, currency: "EUR", color: "", storage: "", sale_price: "", condition: "I ri" });
  const [imeiList, setImeiList] = useState([]);
  const [currentImei, setCurrentImei] = useState("");

  const [addAccessoriesOpen, setAddAccessoriesOpen] = useState(false);
  const [newAccesoriesSupply, setNewAccesoriesSupply] = useState({ supplierName: "", supplyCurrency: "EUR", storeSupplied: storeId ?? 0, accesories: [] });
  const [newAccessory, setNewAccessory] = useState({ name: "", price: 0, Currency: "EUR", color: "", storage: "", salePrice: "", imei: "" });
  const [accessoryCount, setAccessoryCount] = useState(1);

  const [isPaySupplyOpen, setIsPaySupplyOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState(0);

  const [supplierProductsModalOpen, setSupplierProductsModalOpen] = useState(false);
  const [supplierProducts, setSupplierProducts] = useState([]);
  const [selectedSupply, setSelectedSupply] = useState(null);

  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });

  const [imeiSearch, setImeiSearch] = useState("");
  const [imeiResult, setImeiResult] = useState(null);
  const [imeiSearched, setImeiSearched] = useState(false);
  const [imeiLoading, setImeiLoading] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importSupplierName, setImportSupplierName] = useState("");
  const [importStore, setImportStore] = useState(storeId ?? 0);
  const [importCurrency, setImportCurrency] = useState("EUR");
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
    } catch {
      setImeiResult([]);
    } finally {
      setImeiSearched(true);
      setImeiLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([getStores(), getSupply(), getTotalBalance(), getTotalALLBalance(), getPhoneModels(), getAccessoryModels()])
      .then(([s, sup, bal, allBal, models, accM]) => {
        setStores(s); setSupply(sup); setBalance(bal); setALL_Balance(allBal);
        setPhoneModels(models.sort((a, b) => a.brand.localeCompare(b.brand)));
        setAccModels(accM);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setNewSupply((prev) => ({ ...prev, supplyCurrency: currency }));
    setNewProduct((prev) => ({ ...prev, currency }));
  }, [currency]);

  const handleAddImei = () => {
    const imei = currentImei.trim();
    if (!imei) return;
    setImeiList((prev) => [...prev, imei]);
    setCurrentImei("");
  };

  const handleGenerateImei = () => {
    setImeiList((prev) => [...prev, generateIMEI()]);
  };

  const handleAddProduct = () => {
    if (!newProduct.name.trim() || imeiList.length === 0) return;
    const newProducts = imeiList.map((imei) => ({ ...newProduct, imei, type: "Telefon" }));
    setNewSupply((prev) => ({ ...prev, products: [...prev.products, ...newProducts] }));
    setNewProduct({ name: "", price: 0, currency, color: "", storage: "", sale_price: "", condition: "I ri" });
    setImeiList([]);
    setCurrentImei("");
  };

  const handleRemoveProduct = (index) => {
    setNewSupply((prev) => ({ ...prev, products: prev.products.filter((_, i) => i !== index) }));
  };

  const handleAddAccesories = () => {
    const typedImei = newAccessory.imei.trim();
    const newAccessories = Array.from({ length: accessoryCount }, (_, idx) => ({
      ...newAccessory,
      imei: idx === 0 && typedImei ? typedImei : generateIMEI(),
      type: "Aksesor",
    }));
    setNewAccesoriesSupply((prev) => ({ ...prev, accesories: [...prev.accesories, ...newAccessories] }));
    setNewAccessory({ name: "", price: 0, Currency: currency, color: "", storage: "", salePrice: "", imei: "" });
    setAccessoryCount(1);
  };

  const handleSubmitSupply = async () => {
    try {
      await addSupply({ supplierName: newSupply.supplierName, supplyCurrency: newSupply.supplyCurrency, storeSupplied: newSupply.storeSupplied, products: newSupply.products, turnId });
      setSnackbar({ open: true, message: "Furnizimi u shtua me sukses!", severity: "success" });
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
    }
  };

  const handleAddAccessory = async () => {
    try {
      await addSupply({
        supplierName: newAccesoriesSupply.supplierName,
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
      setSnackbar({ open: true, message: "Furnizimi u shtua!", severity: "success" });
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setSnackbar({ open: true, message: "Gabim: " + error.message, severity: "error" });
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
        Currency: String(r["Currency"] ?? r["Monedha"] ?? "EUR"),
        Color: String(r["Color"] ?? r["Ngjyra"] ?? ""),
        Storage: String(r["Storage"] ?? r["Memoria"] ?? ""),
        IMEI: String(r["IMEI"] ?? ""),
      }));
      setImportRows(rows);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleConfirmImport = async () => {
    if (!importSupplierName.trim() || importRows.length === 0) return;
    const validRows = importRows.filter((r) => r.Name && r.IMEI);
    if (validRows.length === 0) return;
    setImportLoading(true);
    try {
      await addSupply({
        supplierName: importSupplierName,
        supplyCurrency: importCurrency,
        storeSupplied: importStore,
        products: validRows.map((r) => ({
          name: r.Name,
          price: r.Price,
          sale_price: r.SalePrice,
          currency: r.Currency || importCurrency,
          color: r.Color,
          storage: r.Storage,
          imei: r.IMEI,
        })),
        turnId,
      });
      setSnackbar({ open: true, message: "Importimi u krye me sukses!", severity: "success" });
      setImportOpen(false);
      setImportRows([]);
      setImportSupplierName("");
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
      setSupplierProducts(data);
      setSelectedSupply(supply);
      setSupplierProductsModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const isPhone = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);

  const renderInvoicePage = (doc, s, products, isFirst) => {
    if (!isFirst) doc.addPage();
    const cur = s.SupplyCurrency || "EUR";
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text(`Fatura #${s.ID}`, 14, 20);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Furnitori: ${s.SupplierName || "—"}`, 14, 28);
    doc.text(`Data: ${s.Date ? fmtDate(s.Date) : "—"}`, 14, 34);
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
      renderInvoicePage(doc, s, products, true);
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
                  <Typography variant="body2" fontWeight={700} color="#15803d" mb={1}>
                    {imeiResult.length} produkt{imeiResult.length > 1 ? "e" : ""} u gjet{imeiResult.length > 1 ? "ën" : ""}
                  </Typography>
                  {imeiResult.map((item, idx) => (
                    <Box key={idx} sx={{ p: 2, bgcolor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 2, mb: 1 }}>
                      <Typography variant="caption" fontWeight={700} color="#15803d" display="block" mb={0.5}>
                        IMEI: {item.IMEI} · Furnizimi #{item.supply?.ID}
                      </Typography>
                      <Grid container spacing={1.5}>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Produkti</Typography>
                          <Typography variant="body2" fontWeight={600}>{item.Name}</Typography>
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                          <Typography variant="body2" fontWeight={600}>{item.supply?.SupplierName}</Typography>
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                          <Typography variant="body2">{item.supply?.Date ? fmtDate(item.supply.Date) : "—"}</Typography>
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Statusi</Typography>
                          <Chip label={item.supply?.SupplyStat} size="small" color={STAT_COLOR[item.supply?.SupplyStat] ?? "default"} variant="outlined" />
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Ngjyra</Typography>
                          <Typography variant="body2">{item.Color || "—"}</Typography>
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Memoria</Typography>
                          <Typography variant="body2">{item.Storage || "—"}</Typography>
                        </Grid>
                        <Grid item xs={6} sm={3}>
                          <Typography variant="caption" color="text.secondary" display="block">Çmimi blerjes</Typography>
                          <Typography variant="body2">{item.Price} {item.Currency}</Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  ))}
                </Box>
              ) : (
                <Box sx={{ p: 2, bgcolor: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 2 }}>
                  <Typography variant="body2" color="#c2410c">IMEI nuk u gjet në asnjë furnizim.</Typography>
                </Box>
              )}
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Balance cards — admin only */}
      {isAdmin && <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <Card sx={{ bgcolor: "#eff6ff", border: "1px solid #bfdbfe" }}>
            <CardContent>
              <Typography variant="caption" color="#3b82f6" fontWeight={600} textTransform="uppercase">Balanca EUR</Typography>
              <Typography variant="h4" fontWeight={700} color="#1e40af">€ {balance}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Card sx={{ bgcolor: "#f5f3ff", border: "1px solid #ddd6fe" }}>
            <CardContent>
              <Typography variant="caption" color="#7c3aed" fontWeight={600} textTransform="uppercase">Balanca ALL</Typography>
              <Typography variant="h4" fontWeight={700} color="#5b21b6">{ALL_Balance} L</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>}

      {/* Supply table */}
      <Card>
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
                {(isAdmin ? supply : supply.filter((s) => String(s.StoreID) === String(storeId))).map((s) => (
                  <TableRow key={s.ID}>
                    <TableCell sx={{ color: "text.secondary" }}>#{s.ID}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{s.SupplierName}</TableCell>
                    <TableCell>{s.SupplyValue} {s.SupplyCurrency}</TableCell>
                    <TableCell sx={{ color: "text.secondary" }}>{stores.find((st) => st.StoreID === s.StoreID)?.StoreName ?? "—"}</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontSize: 13 }}>{s.Date ? fmtDate(s.Date) : "—"}</TableCell>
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
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
                {supply.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 4, color: "text.secondary" }}>Nuk ka furnizime.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Add Supply Dialog */}
      <Dialog open={addSupplyOpen} onClose={() => { setAddSupplyOpen(false); setImeiList([]); setCurrentImei(""); setFormTabValue(0); }} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnizim</DialogTitle>
        <DialogContent>
          <Tabs value={formTabValue} onChange={(_, v) => setFormTabValue(v)} sx={{ mb: 2 }}>
            <Tab label="Të dhënat" />
            <Tab label="Produkte" />
          </Tabs>
          {formTabValue === 0 && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <TextField label="Emri i furnitorit" fullWidth value={newSupply.supplierName} onChange={(e) => setNewSupply({ ...newSupply, supplierName: e.target.value })} />
              <TextField label="Monedha" fullWidth select value={newSupply.supplyCurrency}
                onChange={(e) => { setNewSupply({ ...newSupply, supplyCurrency: e.target.value }); setCurrency(e.target.value); }}>
                {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
              <TextField select label="Dyqani" fullWidth value={newSupply.storeSupplied}
                onChange={(e) => isAdmin && setNewSupply({ ...newSupply, storeSupplied: e.target.value })}
                inputProps={{ readOnly: !isAdmin }}
              >
                {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                  <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
                ))}
              </TextField>
            </Box>
          )}
          {formTabValue === 1 && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {/* Product details */}
              <Autocomplete
                freeSolo
                options={phoneModels}
                groupBy={(opt) => opt.brand}
                getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt.model_name)}
                inputValue={newProduct.name}
                onInputChange={(_, val) => setNewProduct((prev) => ({ ...prev, name: val }))}
                onChange={(_, val) => {
                  if (val && typeof val === "object") {
                    setNewProduct((prev) => ({ ...prev, name: val.model_name }));
                  }
                }}
                renderInput={(params) => <TextField {...params} label="Emri i produktit *" fullWidth />}
              />
              <Grid container spacing={1.5}>
                <Grid item xs={6}><TextField label={`Çmimi blerjes (${newSupply.supplyCurrency})`} fullWidth type="number" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: parseFloat(e.target.value) })} /></Grid>
                <Grid item xs={6}><TextField label={`Çmimi shitjes (${newSupply.supplyCurrency})`} fullWidth type="number" value={newProduct.sale_price} onChange={(e) => setNewProduct({ ...newProduct, sale_price: parseFloat(e.target.value) })} /></Grid>
                <Grid item xs={6}><TextField label="Ngjyra" fullWidth value={newProduct.color} onChange={(e) => setNewProduct({ ...newProduct, color: e.target.value })} /></Grid>
                <Grid item xs={6}><TextField label="Memoria" fullWidth value={newProduct.storage} onChange={(e) => setNewProduct({ ...newProduct, storage: e.target.value })} /></Grid>
                <Grid item xs={6}>
                  <TextField select label="Gjendja" fullWidth value={newProduct.condition} onChange={(e) => setNewProduct({ ...newProduct, condition: e.target.value })}>
                    <MenuItem value="I ri">I ri</MenuItem>
                    <MenuItem value="I përdorur">I përdorur</MenuItem>
                  </TextField>
                </Grid>
              </Grid>

              {/* IMEI list builder */}
              <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2 }}>
                <Typography variant="subtitle2" fontWeight={600} color="text.secondary" mb={1.5}>
                  IMEI — {imeiList.length} {imeiList.length === 1 ? "produkt" : "produkte"}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, mb: 1.5 }}>
                  <TextField
                    label="Shkruaj IMEI" size="small" fullWidth
                    value={currentImei}
                    onChange={(e) => setCurrentImei(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddImei()}
                    inputProps={{ maxLength: 15 }}
                    placeholder="p.sh. 356938035643809"
                  />
                  <Button variant="outlined" onClick={handleAddImei} disabled={!currentImei.trim()} sx={{ whiteSpace: "nowrap" }}>
                    Shto
                  </Button>
                  <Button variant="outlined" color="secondary" onClick={handleGenerateImei} sx={{ whiteSpace: "nowrap" }}>
                    Gjenero
                  </Button>
                </Box>
                {imeiList.length > 0 ? (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {imeiList.map((imei, i) => (
                      <Chip
                        key={i}
                        label={imei}
                        size="small"
                        onDelete={() => setImeiList((prev) => prev.filter((_, idx) => idx !== i))}
                        sx={{ fontFamily: "monospace", fontSize: 11 }}
                      />
                    ))}
                  </Box>
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Shto ose gjenero IMEI-n për çdo produkt që dëshiron të shtosh.
                  </Typography>
                )}
              </Box>

              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={handleAddProduct}
                disabled={!newProduct.name.trim() || imeiList.length === 0}
              >
                Shto {imeiList.length > 0 ? `${imeiList.length} ` : ""}Produkte në Listë
              </Button>

              {/* Added products summary */}
              {newSupply.products.length > 0 && (
                <Box sx={{ bgcolor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 2, p: 2 }}>
                  <Typography variant="caption" fontWeight={700} color="#16a34a" display="block" mb={1}>
                    {newSupply.products.length} produkte të shtuara
                  </Typography>
                  {newSupply.products.map((p, i) => (
                    <Box key={i} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", py: 0.3 }}>
                      <Typography variant="body2">
                        {p.name} · <Box component="span" sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>{p.imei}</Box>
                      </Typography>
                      <IconButton size="small" color="error" onClick={() => handleRemoveProduct(i)}><Delete fontSize="small" /></IconButton>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddSupplyOpen(false)} color="inherit">Anulo</Button>
          {formTabValue === 0
            ? <Button variant="contained" onClick={() => setFormTabValue(1)}>Vazhdo</Button>
            : <Button variant="contained" color="success" onClick={handleSubmitSupply}>Shto</Button>}
        </DialogActions>
      </Dialog>

      {/* Add Accessories Dialog */}
      <Dialog open={addAccessoriesOpen} onClose={() => setAddAccessoriesOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Furnizim Aksesorësh</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 1 }}>
            <TextField label="Emri i furnitorit" fullWidth value={newAccesoriesSupply.supplierName} onChange={(e) => setNewAccesoriesSupply({ ...newAccesoriesSupply, supplierName: e.target.value })} />
            <TextField select label="Monedha" fullWidth value={newAccesoriesSupply.supplyCurrency} onChange={(e) => setNewAccesoriesSupply({ ...newAccesoriesSupply, supplyCurrency: e.target.value })}>
              {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <TextField select label="Dyqani" fullWidth value={newAccesoriesSupply.storeSupplied}
              onChange={(e) => isAdmin && setNewAccesoriesSupply({ ...newAccesoriesSupply, storeSupplied: e.target.value })}
              inputProps={{ readOnly: !isAdmin }}
            >
              {(isAdmin ? stores : stores.filter((st) => String(st.StoreID) === String(storeId))).map((st) => (
                <MenuItem key={st.StoreID} value={st.StoreID}>{st.StoreName}</MenuItem>
              ))}
            </TextField>
            <Autocomplete
              freeSolo
              options={accModels}
              groupBy={(opt) => opt.category}
              getOptionLabel={(opt) => typeof opt === "string" ? opt : opt.name}
              value={accModels.find((m) => m.name === newAccessory.name) || newAccessory.name}
              onChange={(_, val) => setNewAccessory({ ...newAccessory, name: typeof val === "string" ? val : (val?.name ?? "") })}
              onInputChange={(_, val) => setNewAccessory({ ...newAccessory, name: val })}
              renderInput={(params) => <TextField {...params} label="Emri i aksesorit" fullWidth />}
            />
            <Grid container spacing={1.5}>
              <Grid item xs={6}><TextField label="Çmimi blerjes" type="number" fullWidth value={newAccessory.price} onChange={(e) => setNewAccessory({ ...newAccessory, price: parseFloat(e.target.value) })} /></Grid>
              <Grid item xs={6}><TextField label="Çmimi shitjes" type="number" fullWidth value={newAccessory.salePrice} onChange={(e) => setNewAccessory({ ...newAccessory, salePrice: e.target.value })} /></Grid>
              <Grid item xs={6}><TextField label="Sasia" type="number" fullWidth value={accessoryCount} onChange={(e) => setAccessoryCount(Number(e.target.value))} /></Grid>
              <Grid item xs={6}><TextField select label="Monedha" fullWidth value={newAccessory.Currency} onChange={(e) => setNewAccessory({ ...newAccessory, Currency: e.target.value })}>{CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField></Grid>
              <Grid item xs={6}><TextField label="Specifikimet (opsionale)" fullWidth placeholder="p.sh. 25W, ANC..." value={newAccessory.storage} onChange={(e) => setNewAccessory({ ...newAccessory, storage: e.target.value })} /></Grid>
              <Grid item xs={6}><TextField label="Ngjyra (opsionale)" fullWidth value={newAccessory.color} onChange={(e) => setNewAccessory({ ...newAccessory, color: e.target.value })} /></Grid>
              <Grid item xs={6}><TextField label="IMEI (opsionale)" fullWidth value={newAccessory.imei} onChange={(e) => setNewAccessory({ ...newAccessory, imei: e.target.value })} /></Grid>
            </Grid>
            <Button variant="outlined" startIcon={<Add />} onClick={handleAddAccesories} sx={{ alignSelf: "flex-start" }}>
              Shto Aksesorin
            </Button>
            {newAccesoriesSupply.accesories.length > 0 && (
              <Box sx={{ bgcolor: "action.hover", borderRadius: 2, p: 2 }}>
                {newAccesoriesSupply.accesories.map((acc, i) => (
                  <Typography key={i} variant="body2">{acc.name} — {acc.price} {acc.Currency}</Typography>
                ))}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddAccessoriesOpen(false)} color="inherit">Anulo</Button>
          <Button variant="contained" color="success" onClick={handleAddAccessory}>Shto Furnizim</Button>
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
                <Grid item xs={6}>
                  <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
                    <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                    <Typography fontWeight={600} fontSize={14}>{selectedSupplier.SupplierName}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
                    <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                    <Typography fontWeight={600} fontSize={14}>
                      {selectedSupplier.Date ? fmtDate(selectedSupplier.Date) : "—"}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={4}>
                  <Box sx={{ p: 1.5, bgcolor: "#eff6ff", borderRadius: 2, border: "1px solid #bfdbfe" }}>
                    <Typography variant="caption" color="#3b82f6" display="block">Totali</Typography>
                    <Typography fontWeight={700} fontSize={15} color="#1d4ed8">
                      {selectedSupplier.SupplyValue} {selectedSupplier.SupplyCurrency}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={4}>
                  <Box sx={{ p: 1.5, bgcolor: "#f0fdf4", borderRadius: 2, border: "1px solid #bbf7d0" }}>
                    <Typography variant="caption" color="#16a34a" display="block">Paguar</Typography>
                    <Typography fontWeight={700} fontSize={15} color="#15803d">
                      {selectedSupplier.AmountPaid} {selectedSupplier.SupplyCurrency}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={4}>
                  <Box sx={{ p: 1.5, bgcolor: "#fff7ed", borderRadius: 2, border: "1px solid #fed7aa" }}>
                    <Typography variant="caption" color="#d97706" display="block">Mbetur</Typography>
                    <Typography fontWeight={700} fontSize={15} color="#c2410c">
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
                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                inputProps={{ min: 0, step: "0.01" }}
                helperText={paymentAmount > 0 && selectedSupplier.AmountDue
                  ? `Mbetet pas pagesës: ${(selectedSupplier.AmountDue - paymentAmount).toFixed(2)} ${selectedSupplier.SupplyCurrency}`
                  : " "}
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
      <Dialog open={supplierProductsModalOpen} onClose={() => setSupplierProductsModalOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, pb: 0 }}>
          Furnizim #{selectedSupply?.ID}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {selectedSupply && (
            <>
              {/* Summary cards */}
              <Grid container spacing={1.5} sx={{ mb: 2 }}>
                <Grid item xs={6} sm={3}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Furnitori</Typography>
                      <Typography fontWeight={700} fontSize={14}>{selectedSupply.SupplierName}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Data</Typography>
                      <Typography fontWeight={700} fontSize={14}>{fmtDate(selectedSupply.Date)}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Dyqani</Typography>
                      <Typography fontWeight={700} fontSize={14}>{stores.find((s) => s.StoreID === selectedSupply.StoreID)?.StoreName ?? "—"}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Card variant="outlined">
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Typography variant="caption" color="text.secondary" display="block">Statusi</Typography>
                      <Chip label={selectedSupply.SupplyStat} size="small" color={STAT_COLOR[selectedSupply.SupplyStat] ?? "default"} variant="outlined" />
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
                      <Typography fontWeight={700} fontSize={17}>{parseFloat(selectedSupply.SupplyValue || 0).toFixed(2)} {selectedSupply.SupplyCurrency}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" display="block">Paguar</Typography>
                      <Typography fontWeight={700} fontSize={17} color="success.main">{parseFloat(selectedSupply.AmountPaid || 0).toFixed(2)} {selectedSupply.SupplyCurrency}</Typography>
                    </Box>
                    {parseFloat(selectedSupply.AmountDue || 0) > 0 && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block">Mbetur</Typography>
                        <Typography fontWeight={700} fontSize={17} color="warning.main">{parseFloat(selectedSupply.AmountDue).toFixed(2)} {selectedSupply.SupplyCurrency}</Typography>
                      </Box>
                    )}
                  </Box>
                </CardContent>
              </Card>
            </>
          )}

          {/* Products table */}
          <Card variant="outlined" sx={{ overflow: "hidden" }}>
            <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
              <Typography fontWeight={600} fontSize={14}>Produktet ({supplierProducts.length})</Typography>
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
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {supplierProducts.map((p) => (
                      <TableRow key={p.ID}>
                        <TableCell sx={{ fontWeight: 500 }}>{p.Name}</TableCell>
                        <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>{p.IMEI || "—"}</TableCell>
                        <TableCell>{p.Color || "—"}</TableCell>
                        <TableCell>{p.Storage || "—"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{parseFloat(p.Price || 0).toFixed(2)} {p.Currency}</TableCell>
                      </TableRow>
                    ))}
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
          <Button onClick={() => setSupplierProductsModalOpen(false)} variant="outlined">Mbyll</Button>
        </DialogActions>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onClose={() => { setImportOpen(false); setImportRows([]); }} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 600 }}>Import CSV / Excel</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
            <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
              <TextField
                label="Emri i furnitorit *"
                value={importSupplierName}
                onChange={(e) => setImportSupplierName(e.target.value)}
                sx={{ flex: "1 1 200px" }}
              />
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
              Kolonat e pranuara: Name, Price, SalePrice, Currency, Color, Storage, IMEI (një rresht për produkt/IMEI)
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
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importRows.map((row, i) => {
                      const invalid = !row.Name || !row.IMEI;
                      return (
                        <TableRow key={i} sx={invalid ? { bgcolor: "#fff7ed" } : {}}>
                          <TableCell sx={{ color: "text.secondary" }}>{i + 1}</TableCell>
                          <TableCell sx={{ fontWeight: 500, color: !row.Name ? "error.main" : "inherit" }}>
                            {row.Name || "—"}
                          </TableCell>
                          <TableCell sx={{ fontFamily: "monospace", fontSize: 12, color: !row.IMEI ? "error.main" : "text.secondary" }}>
                            {row.IMEI || "Mungon"}
                          </TableCell>
                          <TableCell>{row.Price}</TableCell>
                          <TableCell>{row.SalePrice}</TableCell>
                          <TableCell>{row.Currency}</TableCell>
                          <TableCell>{row.Color}</TableCell>
                          <TableCell>{row.Storage}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {importRows.length > 0 && (
              <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
                <Chip label={`${importRows.length} rreshta total`} size="small" />
                <Chip
                  label={`${importRows.filter((r) => r.Name && r.IMEI).length} të vlefshëm`}
                  size="small"
                  color="success"
                />
                {importRows.some((r) => !r.Name || !r.IMEI) && (
                  <Chip label={`${importRows.filter((r) => !r.Name || !r.IMEI).length} me gabime (do të kalohen)`} size="small" color="warning" />
                )}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => { setImportOpen(false); setImportRows([]); }} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            color="success"
            onClick={handleConfirmImport}
            disabled={importLoading || importRows.filter((r) => r.Name && r.IMEI).length === 0 || !importSupplierName.trim()}
            startIcon={importLoading ? <CircularProgress size={14} /> : undefined}
          >
            Konfirmo Importin ({importRows.filter((r) => r.Name && r.IMEI).length} produkte)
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
