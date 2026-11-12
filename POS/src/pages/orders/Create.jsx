import {
  Add, Clear, Dangerous, Delete, PersonAdd, PhoneIphone, Print, Save, Tune,
} from "@mui/icons-material";
import { fmtDateTime } from "../../lib/date";
import {
  Autocomplete,
  Box, Button, Chip, Dialog, DialogContent, DialogTitle, Grid,
  IconButton, InputAdornment, List, ListItemButton, ListItemText, MenuItem, Paper,
  TextField, Tooltip,
  Typography, Snackbar, Alert, DialogActions, FormControl,
  FormLabel, RadioGroup, FormControlLabel, Radio, Card, CardContent,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getProducts, getStores, createOrder, createOnlineOrderRecord, createBonuses, ONLINE_BONUS_LABEL, getTurnBonusCount, getPhoneModels } from "../../services/api";
import { supabase } from "../../lib/supabase";
import PageHeader from "../../components/PageHeader";
import { matchesSearch } from "../../utils/search";

export default function CreateOrder() {
  const navigate = useNavigate();
  // Opened from the Online Orders page: same flow, but the order is saved
  // unpaid and also recorded as an online order.
  const isOnline = !!useLocation().state?.online;

  const [products, setProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [customPrices, setCustomPrices] = useState({});
  const [clientName, setClientName] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [currency, setCurrency] = useState("ALL");
  const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "info" });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [exchangeType, setExchangeType] = useState("normal");
  const [exchangedProducts, setExchangedProducts] = useState([]);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [phoneModels, setPhoneModels] = useState([]);
  const [exchangeProductName, setExchangeProductName] = useState("");
  const [exchangeProductQuantity, setExchangeProductQuantity] = useState(1);
  const [exchangeProductPrice, setExchangeProductPrice] = useState("");
  const [exchangeProductColor, setExchangeProductColor] = useState("");
  const [exchangeProductStorage, setExchangeProductStorage] = useState("");
  const [exchangeProductSalePrice, setExchangeProductSalePrice] = useState("");
  const [exchangeProductCondition, setExchangeProductCondition] = useState("I ri");
  const [exchangeImeis, setExchangeImeis] = useState([""]); // one IMEI input per unit of quantity
  const exchangeImeiRefs = useRef([]);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [discounts, setDiscounts] = useState({});
  const [newClientOpen, setNewClientOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [savingClient, setSavingClient] = useState(false);
  const [warrantyMonths, setWarrantyMonths] = useState("12"); // default for phones
  const [warranties, setWarranties] = useState({}); // per-product override: { [productId]: months }
  const warrantyFor = (p) => warranties[p.ID] ?? warrantyMonths;
  // Only phones carry a warranty — accessories never do.
  const isPhoneProduct = (p) => p.Type === "Telefon" || (!p.Type && p.IMEI);
  const [orderNote, setOrderNote] = useState("");
  const [stores, setStores] = useState([]);
  // Admins aren't tied to one store, so they can sell from either — the
  // first product they add to the cart picks which one this order is for;
  // it stays locked to that store until the cart is emptied again.
  const [orderStoreId, setOrderStoreId] = useState(null);

  const isAdmin = localStorage.getItem("role")?.toLowerCase() === "admin";
  // Agents are locked to their own store; admins aren't tied to one, so
  // this is whichever store their cart got locked to (see handleSelectProduct).
  const effectiveStoreId = isAdmin ? orderStoreId : localStorage.getItem("StoreID");

  const showSnackbar = (msg, severity = "info") => setSnackbar({ open: true, message: msg, severity });

  const handleSaveNewClient = async () => {
    const name = newClientName.trim();
    if (!name) return;
    setSavingClient(true);
    const { error } = await supabase
      .from("customers")
      .insert({ Name: name, Phone: newClientPhone.trim() || null });
    if (error) {
      setSavingClient(false);
      showSnackbar("Gabim gjatë shtimit të klientit.", "error");
      return;
    }
    // Reload full customer list so we get the new ID
    const { data: all } = await supabase.from("customers").select("*").order('"ID"');
    setSavingClient(false);
    const updated = all ?? [];
    setCustomers(updated);
    const created = [...updated].reverse().find((c) => c.Name === name);
    if (created) setSelectedCustomerId(created.ID);
    setClientName(name);
    setNewClientOpen(false);
    setNewClientName("");
    setNewClientPhone("");
  };

  useEffect(() => {
    const storeId = localStorage.getItem("StoreID");
    // Agents only ever see their own store's stock; admins see every store
    // in their business at once (each item tagged with its store below) so
    // they can sell from either one.
    getProducts()
      .then((all) => setProducts(isAdmin ? all : all.filter((p) => String(p.StoreID) === String(storeId))))
      .catch(() => showSnackbar("Gabim gjatë ngarkimit të produkteve.", "error"));
    if (isAdmin) getStores().then(setStores).catch(console.error);
    supabase.from("customers").select("*").order('"ID"').then(({ data }) => {
      if (data) setCustomers(data);
    });
    getPhoneModels().then(setPhoneModels).catch(console.error);
  }, []);

  const handleEditExchanged = (index, field, value) =>
    setExchangedProducts((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));

  const handleAddExchanged = () => {
    // One entry per unit so each carries its own IMEI
    setExchangedProducts((prev) => [...prev, ...exchangeImeis.map((imei) => ({
      name: exchangeProductName,
      quantity: 1,
      price: exchangeProductPrice,
      color: exchangeProductColor,
      storage: exchangeProductStorage,
      salePrice: exchangeProductSalePrice,
      condition: exchangeProductCondition,
      currency: currency,
      imei: imei.trim(),
    }))]);
    setExchangeProductName(""); setExchangeProductQuantity(1);
    setExchangeProductPrice(""); setExchangeProductColor("");
    setExchangeProductStorage(""); setExchangeProductSalePrice("");
    setExchangeProductCondition("I ri");
    setExchangeImeis([""]);
  };

  const handleExchangeQuantityChange = (val) => {
    const n = Math.max(1, parseInt(val, 10) || 1);
    setExchangeProductQuantity(n);
    setExchangeImeis((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push("");
      return next;
    });
  };

  const focusNextEmptyExchangeImei = (idx, val) => {
    const filled = exchangeImeis.map((v, i) => (i === idx ? val : v).trim());
    const order = [...filled.keys()];
    const next = [...order.slice(idx + 1), ...order.slice(0, idx)].find((i) => !filled[i]);
    if (next !== undefined) exchangeImeiRefs.current[next]?.focus();
  };

  const handleExchangeImeiChange = (idx, val) => {
    // A scan or paste lands as one complete 15-digit IMEI — jump to the next empty field
    if (/^\d{15}$/.test(val.trim())) focusNextEmptyExchangeImei(idx, val);
    setExchangeImeis((prev) => prev.map((v, i) => (i === idx ? val : v)));
  };

  const calculateTotal = () => {
    const base = selectedProducts.reduce((acc, p) => {
      const price = parseFloat(customPrices[p.ID]) || 0;
      const disc = parseFloat(discounts[p.ID]) || 0;
      return acc + price * (1 - disc / 100);
    }, 0);
    return paymentMethod === "Card" ? base * 1.03 : base;
  };

  useEffect(() => {
    setAmountPaid(isOnline ? "0" : calculateTotal().toFixed(2));
  }, [selectedProducts, customPrices, paymentMethod]);

  const handleSelectProduct = (product) => {
    if (selectedProducts.some((p) => p.ID === product.ID)) {
      showSnackbar("Ky produkt është shtuar tashmë!", "warning");
      return;
    }
    if (isAdmin) {
      if (orderStoreId == null) {
        setOrderStoreId(product.StoreID);
      } else if (String(product.StoreID) !== String(orderStoreId)) {
        const lockedName = stores.find((s) => String(s.StoreID) === String(orderStoreId))?.StoreName ?? `#${orderStoreId}`;
        showSnackbar(`Kjo porosi është për "${lockedName}". Hiqni produktet për të shitur nga një dyqan tjetër.`, "warning");
        return;
      }
    }
    setSelectedProducts((prev) => [...prev, { ...product }]);
    // Default price to SalePrice only when payment currency matches product currency
    setCustomPrices((prev) => ({
      ...prev,
      [product.ID]: product.Currency === currency ? product.SalePrice : "",
    }));
  };

  const handleDeleteProduct = (productId) => {
    setSelectedProducts((prev) => {
      const next = prev.filter((p) => p.ID !== productId);
      if (isAdmin && next.length === 0) setOrderStoreId(null);
      return next;
    });
    setCustomPrices((prev) => { const u = { ...prev }; delete u[productId]; return u; });
    setDiscounts((prev) => { const u = { ...prev }; delete u[productId]; return u; });
    setWarranties((prev) => { const u = { ...prev }; delete u[productId]; return u; });
  };

  const validateOrder = () => {
    if (!clientName.trim()) { showSnackbar("Shkruani emrin e klientit.", "warning"); return false; }
    if (selectedProducts.length === 0) { showSnackbar("Zgjidhni të paktën një produkt.", "warning"); return false; }
    if (!isAdmin && !localStorage.getItem("Turn")) { showSnackbar("Nuk ka turn aktiv. Hyni sërish.", "error"); return false; }
    if (!localStorage.getItem("ID") || !effectiveStoreId) { showSnackbar("Sesioni është i pavlefshëm. Hyni sërish.", "error"); return false; }
    // Blocks a genuinely missing/blank price (e.g. a currency-mismatched
    // item left unfilled) — an explicit 0 is allowed through for gifted /
    // promotional items, only an empty or unparseable value is rejected.
    const missingPrice = selectedProducts.find((p) => {
      const val = customPrices[p.ID];
      return val === "" || val === null || val === undefined || isNaN(parseFloat(val));
    });
    if (missingPrice) {
      showSnackbar(`Vendos çmimin për "${missingPrice.Name}" (shkruaj 0 nëse është dhuratë).`, "warning");
      return false;
    }
    return true;
  };

  const handleCreateOrder = async () => {
    if (!validateOrder()) return;
    const hasBigPriceDiff = selectedProducts.some((p) => {
      const diff = Math.abs(parseFloat(customPrices[p.ID]) - parseFloat(p.SalePrice));
      return p.Currency === "EUR" ? diff > 100 : diff > 10000;
    });
    if (hasBigPriceDiff) { setConfirmOpen(true); return; }
    await submitOrder();
  };

  const resolveTurnId = async () => {
    const stored = localStorage.getItem("Turn");
    if (stored && !isAdmin) return stored;
    // Admin may not have Turn in localStorage — look up the active turn for
    // whichever store this order ended up locked to
    if (!effectiveStoreId) return null;
    const { data } = await supabase
      .from("sales_turns")
      .select('"TurnID"')
      .eq('"StoreID"', effectiveStoreId)
      .is('"ClosedAt"', null)
      .order('"OpenedAt"', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.TurnID ?? null;
  };

  const submitOrder = async () => {
    // Ref lock: state updates are async, so a fast double click would slip past `submitting`
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    const paid = isOnline ? 0 : parseFloat(amountPaid);
    const total = calculateTotal();
    try {
      const turnId = await resolveTurnId();
      const result = await createOrder({
        ClientName: clientName,
        TotalValue: total,
        Currency: currency,
        AgentID: localStorage.getItem("ID"),
        StoreID: effectiveStoreId,
        TurnID: turnId,
        Type: exchangeType,
        AmountPaid: paid,
        Status: paid >= total ? "Paid" : paid > 0 ? "Partial" : "Unpaid",
        Notes: orderNote.trim() || null,
        OrderItems: selectedProducts.map((p) => {
          const basePrice = parseFloat(customPrices[p.ID]) || 0;
          const disc = parseFloat(discounts[p.ID]) || 0;
          const finalPrice = basePrice * (1 - disc / 100);
          return {
            ProductID:      p.ID,
            Price:          finalPrice.toFixed(2),
            ProductName:    p.Name,
            Color:          p.Color,
            Storage:        p.Storage,
            IMEI:           p.IMEI ?? null,
            Currency:       p.Currency,
            SalePrice:      p.SalePrice,
            CostPrice:      parseFloat(p.Price) || 0,
            CostCurrency:   p.Currency || 'EUR',
            SupplierID:     p.SupplierID ?? null,
            DiscountPercent: disc,
            Condition:      p.Condition || "I ri",
            WarrantyMonths: isPhoneProduct(p) ? (warrantyFor(p) || null) : null,
          };
        }),
        ExchangedProducts: exchangedProducts.map((p) => ({
          ProductName: p.name,
          Quantity: p.quantity,
          Price: p.price,
          Color: p.color,
          Storage: p.storage || "—",
          SalePrice: p.salePrice,
          Currency: p.currency,
          IMEI: p.imei || null,
          Condition: p.condition || "I ri",
        })),
      });

      // Progressive bonuses per turn: 1st → 100 ALL, 2nd → 200 ALL, 3rd+ → 300 ALL
      // Counts all accessories already bonused in this turn so the progression is continuous
      const hasPhone = selectedProducts.some((p) => p.Type === "Telefon" || (!p.Type && p.IMEI));
      if (hasPhone) {
        const qualifying = selectedProducts
          .filter((p) => p.Type === "Aksesor" || (!p.Type && !p.IMEI))
          .map((p) => {
            const basePrice = parseFloat(customPrices[p.ID]) || 0;
            const disc = parseFloat(discounts[p.ID]) || 0;
            return { product: p, finalPrice: basePrice * (1 - disc / 100) };
          })
          .filter(({ finalPrice }) =>
            currency === "EUR" ? finalPrice >= 10 : finalPrice >= 1000
          );

        if (qualifying.length > 0) {
          const bonusTurnId = parseInt(turnId ?? 0);
          const alreadyBonused = await getTurnBonusCount(bonusTurnId);
          const bonusScale = [100, 200, 300];

          const bonusList = qualifying.map(({ product, finalPrice }, idx) => ({
            OrderID:       result?.order_id,
            TurnID:        bonusTurnId,
            AgentID:       parseInt(localStorage.getItem("ID")),
            StoreID:       parseInt(effectiveStoreId),
            ProductName:   product.Name,
            SalePrice:     finalPrice,
            Currency:      currency,
            BonusAmount:   bonusScale[Math.min(alreadyBonused + idx, bonusScale.length - 1)],
            BonusCurrency: "ALL",
            Status:        "Unpaid",
          }));

          try {
            await createBonuses(bonusList);
          } catch (e) {
            console.error("Bonus error:", e);
            alert("Porosia u krijua, por bonusi dështoi:\n" + e.message);
          }
        }
      }

      if (isOnline && result?.order_id) {
        try {
          const customer = customers.find((c) => String(c.ID) === String(selectedCustomerId));
          await createOnlineOrderRecord({
            customerName: clientName,
            phone: customer?.Phone,
            items: selectedProducts.map((p) => {
              const disc = parseFloat(discounts[p.ID]) || 0;
              return {
                name: p.Name, color: p.Color, memory: p.Storage, quality: p.Condition || "I ri",
                price: ((parseFloat(customPrices[p.ID]) || 0) * (1 - disc / 100)).toFixed(2),
                currency, quantity: 1,
              };
            }),
            total,
            currency,
            storeName: stores.find((s) => String(s.StoreID) === String(effectiveStoreId))?.StoreName,
            orderId: result.order_id,
            notes: orderNote.trim(),
          });
        } catch (e) {
          console.error("Online order record error:", e);
          alert("Porosia u krijua, por regjistrimi si porosi online dështoi:\n" + e.message);
        }
        // Flat 500 ALL bonus for whoever recorded the online sale
        try {
          await createBonuses([{
            OrderID:       result.order_id,
            TurnID:        parseInt(turnId ?? 0),
            AgentID:       parseInt(localStorage.getItem("ID")),
            StoreID:       parseInt(effectiveStoreId),
            ProductName:   ONLINE_BONUS_LABEL,
            SalePrice:     total,
            Currency:      currency,
            BonusAmount:   500,
            BonusCurrency: "ALL",
            Status:        "Unpaid",
          }]);
        } catch (e) {
          console.error("Online bonus error:", e);
          alert("Porosia u krijua, por bonusi dështoi:\n" + e.message);
        }
      }

      showSnackbar("Porosia është krijuar me sukses!", "success");
      setTimeout(() => navigate("/orders"), 1000);
    } catch (error) {
      showSnackbar("Gabim gjatë krijimit të porosisë: " + error.message, "error");
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    return matchesSearch(p.Name, searchTerm) || p.IMEI?.toLowerCase().includes(q);
  });

  const handlePrintInvoice = () => {
    if (!clientName.trim() || selectedProducts.length === 0) {
      showSnackbar("Plotësoni emrin e klientit dhe zgjidhni produkte.", "warning");
      return;
    }
    const doc = new jsPDF();
    doc.setFillColor(255, 255, 255);
    doc.addImage("/logo.png", "PNG", 10, 10, 25, 25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(clientName || "-", 10, 45);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text("Data e faturës: ", 10, 52);
    doc.setFont("helvetica", "bold");
    doc.text(fmtDateTime(new Date().toISOString()), 45, 52);
    doc.setFont("helvetica", "normal");
    doc.text("Numri i faturës: ", 10, 59);
    doc.setFont("helvetica", "bold");
    doc.text(`${Date.now()}`, 45, 59);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("3V Fejzo Muhamet Gjollesha", 150, 50);
    doc.text("Muhamet Gjollesha", 150, 56);
    doc.text("Tirane, Tirane", 150, 62);

    autoTable(doc, {
      startY: 110,
      margin: { left: 10, right: 10 },
      head: [["ARTIKULLI", "IMEI", "GJENDJA", "GARANCIA", "SASIA", "ÇMIMI", "NËNTOTALI"]],
      body: selectedProducts.map((product) => {
        const price = parseFloat(customPrices[product.ID]) || 0;
        return [
          product.Name || "-",
          product.IMEI || "-",
          product.Condition || "I ri",
          isPhoneProduct(product) && warrantyFor(product) ? `${warrantyFor(product)} muaj` : "-",
          "1",
          `${price.toFixed(2)} ${currency}`,
          `${price.toFixed(2)} ${currency}`,
        ];
      }),
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 10,
        cellPadding: { top: 2, right: 1, bottom: 2, left: 1 },
        lineWidth: { bottom: 0.2 },
        lineColor: [0, 0, 0],
        overflow: "linebreak",
      },
      headStyles: { fontStyle: "bold", lineWidth: { bottom: 0.2 } },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 35 },
        2: { cellWidth: 25 },
        3: { cellWidth: 25 },
        4: { cellWidth: 15 },
        5: { cellWidth: 25 },
        6: { cellWidth: 25 },
      },
    });

    let startY = doc.lastAutoTable.finalY + 6;
    startY += 5;
    doc.setFont("helvetica", "bold");
    doc.text("DATA E PAGESËS", 10, startY);
    startY += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.text(fmtDateTime(new Date().toISOString()), 10, startY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(200, 0, 0);
    doc.setFontSize(16);
    doc.text(`${calculateTotal().toFixed(2)} ${currency}`, 200 - 10, startY, { align: "right" });
    doc.setTextColor(0, 0, 0);

    startY += 50;
    doc.setFontSize(11);
    doc.text("Zotërues", 10, startY);
    doc.text("Klient", 200 - 10, startY, { align: "right" });
    startY += 6;
    doc.setFont("helvetica", "bold");
    doc.text("3V Fejzo Muhamet Gjollesha", 10, startY);
    doc.text(clientName || "-", 200 - 10, startY, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Faleminderit!", 10, 280);
    doc.setFontSize(9);
    doc.text("info@3vfejzo.al   |   +355696644433   |   https://3vfejzoshop.com/", 105, 280, { align: "center" });

    // Warranty terms page only when the order has a phone
    if (selectedProducts.some(isPhoneProduct)) {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Kushtet e Garancise", 105, 15, { align: "center" });
    doc.setLineWidth(0.3);
    doc.line(10, 19, 200, 19);

    const wLineH = 4.5;
    const wGap = 2.5;
    let yPos = 26;

    const wPrint = (text, bold = false, size = 8.5) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, 190);
      doc.text(lines, 10, yPos);
      yPos += lines.length * wLineH + wGap;
    };

    wPrint("Perpara perdorimit te produktit qe keni blere, lexoni me kujdes manualin/udhëzimet e prodhuesit dhe me pas veproni ne perputhje me rregullat e percaktuara per te perfituar rezultate maksimale te pajisjes tuaj si dhe perdorim te sigurt.");
    const phoneItems = selectedProducts.filter(isPhoneProduct);
    const periods = [...new Set(phoneItems.map((p) => warrantyFor(p) || "—"))];
    const periodText = periods.length === 1
      ? `${periods[0]} muaj`
      : phoneItems.map((p) => `${p.Name} (${warrantyFor(p) || "—"} muaj)`).join(", ");
    wPrint(`Periudha e Garancise eshte ${periodText} nga data e blerjes dhe perfundon ne afatin e shprehur ne Fleten e Garancise.`);
    wPrint("Garancia hyn ne fuqi vetem per produktet qe shiten nga dyqani, duke paraqitur fleten e garancise. Ruani paketimin origjinal derisa te siguroheni qe pajisja qe keni blere funksionon ne rregull.");
    wPrint("Garancia mbulohet sipas kushteve me poshte:", true);
    wPrint("• Garancia mbulon riparimin (kthimin ne gjendje pune) falas te produkteve te shitura nga 3V Fejzo Mobile Shop (brenda 1-7 dite pune nga momenti i blerjes, ne rast se konstatohen probleme me origjine fabrike/prodhimi).");
    wPrint("• Produkti dorezohet prane dyqanit brenda periudhes se Garancise. Sherbimi i garancise kryhet vetem kur klienti paraqet fleten e garancise dhe produktin.");
    wPrint("• Klienti njoftohet per problemin pasi diagnostifikohet nga servisi per 1 deri ne 2 dite pune (sherbimi kryhet brenda afatit kohor 1 deri ne 21 dite pune).");
    wPrint("• Per cdo produkt telefon apo pajisje elektronike, malli nuk kthehet mbrapsht (ne rast defekti me origjine fabrike/prodhimi vetem nderrohet brenda 7 diteve).");
    wPrint("• Sigurohuni qe te keni bere backup te te dhenave ne kompjuterin tuaj. 3V Fejzo Mobile Shop nuk mban pergjegjesi per humbjen e te dhenave tuaja. Hiqni fjalekalimin ose pajisni punonjesin e qendres se servisit me fjalekalimin perkates.");

    yPos += 1;
    wPrint("CFFARE NUK MBULON KJO GARANCI?", true, 9);

    wPrint("• Pajisjet/produktet te cilave u eshte demtuar/hequr/fshire Numri Serial. Nderhyrje ne sistem (IOS, Android).");
    wPrint("• Pjeset e konsumueshme te produkteve: Bateri, Karikues, Baze Karikimi, etj. 3V Fejzo Mobile Shop nuk mban pergjegjesi per baterine e telefonit pas 30 diteve perdorimi.");
    wPrint("• Demtime fizike (te jashtme dhe te brendshme) nga keqeperdorimi, perplasjet, goditjet, shtypjet, tronditjet e forta ose transporti i papershtatshem.");
    wPrint("• 3V Fejzo Mobile Shop nuk mban pergjegjesi per Ekranin ne rast se shfaq probleme si pasoje e demtimeve fizike, te brendshme dhe te jashtme.");
    wPrint("• Demet nga viruset. Tjetersimi i funksionalitetit apo keqperdorimi i kapaciteteve te produktit. Demtimet e shkaktuara ne sistemin software nga keqeperdorimi.");
    wPrint("• Perdorimi i produktit ne ambiente te papershtatshme (pluhur, lageshtire, dridhje, nxehtesi, fusha magnetike, etj). Materiale te lengshme (uje, etj), zjarri, shkaqe natyrore apo vjedhje.");
    wPrint("• 3V Fejzo Mobile Shop nuk mund te mbaje garanci nese telefoni demtohet nga kontakti me ujin.");
    wPrint("• Ne rast se telefoni eshte hapur ne servis tjeter garancia bie automatikisht. Nese produktit i jane kryer sherbime nga persona te pa autorizuar me shkrim nga 3V Fejzo Mobile Shop.");
    wPrint("• Defektet e shkaktuara per shkak te lidhjes se tij me produkte te tjera jo te blera ose jo kompatibel me produktin.");
    wPrint("• Demtimet per shkak te mbitensionit elektrik. Instalimi ne nje rrjet elektrik jo te tokezuar, perdorimi ne ambjente te papershtatshme. Fusha te fuqishme Magnetike, Viruse apo Malware.");
    wPrint("• 3V Fejzo Mobile Shop nuk mban asnje pergjegjesi per demtimet eventuale te softeve aplikative dhe te informacioneve qe klienti ka te rezervuara ne paisje.");

    yPos = Math.max(yPos + 4, 248);
    doc.setLineWidth(0.2);
    doc.line(10, yPos, 85, yPos);
    doc.line(125, yPos, 200, yPos);
    yPos += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("3V Fejzo Mobile Shop", 10, yPos);
    doc.text("3vfejzo_muhametgjollesha  |  069 66 444 33", 47, yPos);
    doc.text("Klienti", 200, yPos, { align: "right" });

    }

    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

  return (
    <Box>
      <PageHeader title={isOnline ? "Porosi Online e Re" : "Porosi e Re"}>
        <Button variant="outlined" startIcon={<Print />} onClick={handlePrintInvoice}>
          Printo faturën
        </Button>
        <Button variant="contained" color="success" startIcon={<Save />} onClick={handleCreateOrder} disabled={submitting}>
          Ruaj porosinë
        </Button>
      </PageHeader>

      <Grid container spacing={2} alignItems="flex-start">
        {/* Left: product search */}
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper sx={{ p: 2, display: "flex", flexDirection: "column" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
              <Typography variant="subtitle1" fontWeight={600}>Artikujt</Typography>
              {isAdmin && (
                <Chip
                  size="small"
                  color={orderStoreId ? "primary" : "default"}
                  variant={orderStoreId ? "filled" : "outlined"}
                  label={orderStoreId
                    ? `Duke shitur për: ${stores.find((s) => String(s.StoreID) === String(orderStoreId))?.StoreName ?? `#${orderStoreId}`}`
                    : "Zgjidh një produkt — shihni stokun e të dy dyqaneve"}
                />
              )}
            </Box>
            <TextField
              fullWidth placeholder="Kërko artikull..."
              value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
              sx={{ mb: 1.5 }}
            />
            <List sx={{ overflow: "auto", maxHeight: "65vh" }}>
              {filteredProducts.map((product) => {
                const otherStore = isAdmin && orderStoreId != null && String(product.StoreID) !== String(orderStoreId);
                return (
                <ListItemButton
                  key={product.ID}
                  onClick={() => handleSelectProduct(product)}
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
              {filteredProducts.length === 0 && (
                <Typography color="text.secondary" fontSize={14} sx={{ p: 2, textAlign: "center" }}>
                  Nuk u gjet asnjë produkt.
                </Typography>
              )}
            </List>
          </Paper>
        </Grid>

        {/* Middle: selected products */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} mb={1.5}>Produktet e Zgjedhura</Typography>
            {selectedProducts.length === 0 ? (
              <Chip label="Asnjë produkt i zgjedhur" icon={<Dangerous />} color="default" />
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                {selectedProducts.map((product) => {
                  const basePrice = parseFloat(customPrices[product.ID]) || 0;
                  const disc = parseFloat(discounts[product.ID]) || 0;
                  const finalPrice = basePrice * (1 - disc / 100);
                  return (
                    <Box key={product.ID} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1.5 }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography fontWeight={600} fontSize={14} sx={{ wordBreak: "break-word" }}>
                            {product.Name}
                          </Typography>
                          {product.Currency !== currency && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              Lista: {product.SalePrice} {product.Currency}
                            </Typography>
                          )}
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ fontFamily: "monospace" }}>
                            {product.Storage ? `${product.Storage} · ` : ""}IMEI: {product.IMEI || "—"}
                          </Typography>
                        </Box>
                        <IconButton size="small" color="error" onClick={() => handleDeleteProduct(product.ID)}>
                          <Delete fontSize="small" />
                        </IconButton>
                      </Box>
                      <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
                        <TextField
                          label={`Çmimi (${currency})`} type="number" size="small"
                          value={customPrices[product.ID] ?? ""}
                          onChange={(e) => setCustomPrices((prev) => ({ ...prev, [product.ID]: e.target.value }))}
                          placeholder={product.Currency !== currency ? `në ${currency}` : ""}
                          sx={{ flex: 1 }}
                        />
                        <TextField
                          label="Zbritje %" type="number" size="small"
                          value={discounts[product.ID] ?? 0}
                          onChange={(e) => {
                            const v = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
                            setDiscounts((prev) => ({ ...prev, [product.ID]: v }));
                          }}
                          inputProps={{ min: 0, max: 100, step: 1 }}
                          sx={{ width: 90 }}
                        />
                        {isPhoneProduct(product) && (
                          <TextField
                            select label="Garancia" size="small"
                            value={warrantyFor(product)}
                            onChange={(e) => setWarranties((prev) => ({ ...prev, [product.ID]: e.target.value }))}
                            sx={{ width: 110 }}
                          >
                            {["3", "6", "12", "24", "36"].map((m) => (
                              <MenuItem key={m} value={m}>{m} muaj</MenuItem>
                            ))}
                            <MenuItem value="">Pa garanci</MenuItem>
                          </TextField>
                        )}
                      </Box>
                      <Box sx={{ mt: 1 }}>
                        {disc > 0 ? (
                          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
                            <Typography variant="body2" fontWeight={600} color="success.main">
                              {finalPrice.toFixed(2)} {currency}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ textDecoration: "line-through" }}>
                              {basePrice.toFixed(2)}
                            </Typography>
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Çmimi final: {basePrice.toFixed(2)} {currency}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}

            {exchangedProducts.length > 0 && (
              <Box mt={3}>
                <Typography variant="subtitle1" fontWeight={600} mb={1}>Produkte për Shkëmbim</Typography>
                {exchangedProducts.map((prod, index) => (
                  <Card key={index} variant="outlined" sx={{ mb: 1 }}>
                    <CardContent sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", py: "8px !important" }}>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>{prod.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Sasia: {prod.quantity} · Çmimi: {prod.price} {prod.currency}
                          {prod.imei ? ` · IMEI: ${prod.imei}` : ""}
                        </Typography>
                      </Box>
                      <IconButton size="small" color="error" onClick={() => setExchangedProducts((prev) => prev.filter((_, i) => i !== index))}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </CardContent>
                  </Card>
                ))}
              </Box>
            )}
          </Paper>
        </Grid>

        {/* Right: config panel */}
        <Grid size={{ xs: 12, md: 3 }}>
          <Paper sx={{ p: 2, position: "sticky", top: 16 }}>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>Konfigurimet</Typography>
            <Box sx={{ display: "flex", gap: 1, mb: 1.5 }}>
              <Autocomplete
                fullWidth
                options={customers}
                value={customers.find((c) => String(c.ID) === String(selectedCustomerId)) ?? null}
                getOptionLabel={(c) => `${c.Name ?? ""}${c.Phone ? ` · ${c.Phone}` : ""}`}
                isOptionEqualToValue={(a, b) => String(a.ID) === String(b.ID)}
                filterOptions={(opts, { inputValue }) => {
                  const q = inputValue.trim().toLowerCase();
                  if (!q) return opts;
                  return opts.filter((c) =>
                    (c.Name ?? "").toLowerCase().includes(q) || (c.Phone ?? "").toLowerCase().includes(q));
                }}
                onChange={(_, found) => {
                  setSelectedCustomerId(found ? found.ID : "");
                  if (found) setClientName(found.Name);
                }}
                noOptionsText="Nuk u gjet klient"
                renderInput={(params) => <TextField {...params} label="Klienti ekzistues" placeholder="Kërko emër ose telefon" />}
              />
              <Tooltip title="Shto klient të ri">
                <IconButton onClick={() => setNewClientOpen(true)} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1 }}>
                  <PersonAdd fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <TextField
              fullWidth label="Emri i klientit" value={clientName}
              onChange={(e) => { setClientName(e.target.value); setSelectedCustomerId(""); }}
              sx={{ mb: 2 }}
              error={!clientName.trim() && selectedProducts.length > 0}
            />
            <TextField
              fullWidth label="Pagesa këtë herë" type="number" value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)} sx={{ mb: 2 }}
              disabled={isOnline}
              helperText={isOnline ? "Porosi online — ruhet e papaguar" : undefined}
            />
            <TextField select fullWidth label="Mënyra e pagesës" value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)} sx={{ mb: 2 }}>
              <MenuItem value="Cash">Cash</MenuItem>
              <MenuItem value="Card">Kartë (+3%)</MenuItem>
            </TextField>
            <TextField select fullWidth label="Monedha e pagesës" value={currency}
              onChange={(e) => {
                const newCurrency = e.target.value;
                setCurrency(newCurrency);
                setCustomPrices(
                  selectedProducts.reduce((acc, p) => ({
                    ...acc,
                    [p.ID]: p.Currency === newCurrency ? p.SalePrice : "",
                  }), {}),
                );
              }} sx={{ mb: 2 }}>
              <MenuItem value="EUR">EUR (€)</MenuItem>
              <MenuItem value="ALL">ALL (L)</MenuItem>
            </TextField>
            {(selectedProducts.length === 0 || selectedProducts.some(isPhoneProduct)) && (
              <TextField fullWidth select label="Garancia për të gjitha (muaj)" value={warrantyMonths}
                onChange={(e) => { setWarrantyMonths(e.target.value); setWarranties({}); }} sx={{ mb: 2 }}
                helperText="Ndryshoje për secilin produkt te lista e zgjedhur">
                {["3", "6", "12", "24", "36"].map((m) => (
                  <MenuItem key={m} value={m}>{m} muaj</MenuItem>
                ))}
                <MenuItem value="">Pa garanci</MenuItem>
              </TextField>
            )}
            <TextField
              fullWidth
              label="Shënim (opsionale)"
              multiline
              rows={2}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              sx={{ mb: 2 }}
            />
            <FormControl component="fieldset" sx={{ mb: 2 }}>
              <FormLabel sx={{ fontSize: 13 }}>Lloji i Shitjes</FormLabel>
              <RadioGroup value={exchangeType} onChange={(e) => {
                const val = e.target.value;
                setExchangeType(val);
                if (val === "exchange") setShowAddProductModal(true);
                else setExchangedProducts([]);
              }}>
                <FormControlLabel value="normal" control={<Radio size="small" />} label="Shitje Normale" />
                <FormControlLabel value="exchange" control={<Radio size="small" />} label="Shkëmbim Produkti" />
              </RadioGroup>
            </FormControl>
            {exchangeType === "exchange" && (
              <Button size="small" variant="outlined" startIcon={<Add />} onClick={() => setShowAddProductModal(true)} sx={{ mb: 2 }} fullWidth>
                Shto produkt shkëmbimi
              </Button>
            )}
            <Box sx={{ bgcolor: "action.hover", borderRadius: 2, p: 2 }}>
              <Typography variant="caption" color="text.secondary">Totali</Typography>
              <Typography variant="h5" fontWeight={700} color="primary">
                {calculateTotal().toFixed(2)} {currency}
              </Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Price deviation confirm dialog */}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Konfirmo veprimin</DialogTitle>
        <DialogContent>
          <Typography>Disa çmime janë më shumë se 100€ nga çmimi i pritur. Dëshiron të vazhdosh?</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmOpen(false)} color="inherit">Jo</Button>
          <Button onClick={() => { setConfirmOpen(false); submitOrder(); }} variant="contained" disabled={submitting}>Po</Button>
        </DialogActions>
      </Dialog>

      {/* Exchange product dialog — same layout as the "Shto Furnizim" product form */}
      <Dialog open={showAddProductModal} onClose={() => setShowAddProductModal(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Shto Produkt për Shkëmbim</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 0.5 }}>
            <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="subtitle2" fontWeight={600} color="text.secondary">
                Shto produkt
              </Typography>
              <Autocomplete
                options={phoneModels}
                groupBy={(opt) => opt.brand}
                getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt.model_name)}
                isOptionEqualToValue={(opt, val) => opt.model_name === (typeof val === "string" ? val : val?.model_name)}
                value={phoneModels.find((m) => m.model_name === exchangeProductName) ?? null}
                inputValue={exchangeProductName}
                onInputChange={(_, val) => setExchangeProductName(val)}
                onChange={(_, val) => setExchangeProductName(val && typeof val === "object" ? val.model_name : "")}
                renderInput={(params) => <TextField {...params} label="Emri i produktit *" fullWidth />}
              />
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi blerjes (${currency})`} fullWidth type="number" value={exchangeProductPrice} onChange={(e) => setExchangeProductPrice(parseFloat(e.target.value))} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label={`Çmimi shitjes (${currency})`} fullWidth type="number" value={exchangeProductSalePrice} onChange={(e) => setExchangeProductSalePrice(parseFloat(e.target.value))} /></Grid>
                <Grid size={{ xs: 6 }}><TextField label="Ngjyra" fullWidth value={exchangeProductColor} onChange={(e) => setExchangeProductColor(e.target.value)} /></Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField label="Sasia" fullWidth type="number" value={exchangeProductQuantity}
                    onChange={(e) => handleExchangeQuantityChange(e.target.value)} inputProps={{ min: 1 }} />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" fontWeight={600} mb={0.5} color="text.secondary">Gjendja</Typography>
                  <TextField select fullWidth value={exchangeProductCondition} onChange={(e) => setExchangeProductCondition(e.target.value)}>
                    <MenuItem value="I ri">I ri</MenuItem>
                    <MenuItem value="I përdorur">I përdorur</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" fontWeight={600} mb={0.5} color="text.secondary">Memoria</Typography>
                  <TextField select fullWidth value={exchangeProductStorage} onChange={(e) => setExchangeProductStorage(e.target.value)}>
                    <MenuItem value="">— Pa memorie —</MenuItem>
                    {["32GB","64GB","128GB","256GB","512GB","1TB","2TB"].map((m) => (
                      <MenuItem key={m} value={m}>{m}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </Grid>

              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {exchangeImeis.map((val, idx) => (
                  <TextField
                    key={idx}
                    label={exchangeImeis.length > 1 ? `IMEI #${idx + 1}` : "IMEI"}
                    size="small" fullWidth value={val}
                    onChange={(e) => handleExchangeImeiChange(idx, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      focusNextEmptyExchangeImei(idx, e.target.value);
                    }}
                    inputRef={(el) => { exchangeImeiRefs.current[idx] = el; }}
                    inputProps={{ maxLength: 15 }}
                    placeholder="IMEI i produktit që merret si shkëmbim"
                  />
                ))}
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button
                    variant="contained"
                    onClick={handleAddExchanged}
                    disabled={!exchangeProductName.trim()}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    Shto {exchangeImeis.length > 1 ? `(${exchangeImeis.length})` : ""}
                  </Button>
                </Box>
              </Box>
            </Box>

            {/* Added products summary */}
            {exchangedProducts.length > 0 && (
              <Box sx={{ bgcolor: "rgba(22,163,74,0.09)", border: "1px solid rgba(22,163,74,0.30)", borderRadius: 2, p: 2 }}>
                <Typography variant="caption" fontWeight={700} color="#16a34a" display="block" mb={1}>
                  {exchangedProducts.length} produkte të shtuara
                </Typography>
                {exchangedProducts.map((p, i) => (
                  <Box key={i} sx={{
                    display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", py: 0.75,
                    borderBottom: i < exchangedProducts.length - 1 ? "1px solid" : "none", borderColor: "rgba(22,163,74,0.30)",
                  }}>
                    <TextField size="small" variant="standard" label="Emri" value={p.name}
                      onChange={(e) => handleEditExchanged(i, "name", e.target.value)} sx={{ flex: "1 1 130px" }} />
                    <TextField size="small" variant="standard" label="IMEI" value={p.imei}
                      onChange={(e) => handleEditExchanged(i, "imei", e.target.value)}
                      sx={{ flex: "1 1 130px" }} InputProps={{ style: { fontFamily: "monospace", fontSize: 13 } }} />
                    <TextField size="small" variant="standard" type="number" label="Çmimi" value={p.price}
                      onChange={(e) => handleEditExchanged(i, "price", parseFloat(e.target.value))} sx={{ width: 70 }} />
                    <TextField size="small" variant="standard" type="number" label="Çmimi shitjes" value={p.salePrice}
                      onChange={(e) => handleEditExchanged(i, "salePrice", parseFloat(e.target.value))} sx={{ width: 90 }} />
                    <TextField size="small" variant="standard" label="Ngjyra" value={p.color}
                      onChange={(e) => handleEditExchanged(i, "color", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <TextField size="small" variant="standard" label="Memoria" value={p.storage}
                      onChange={(e) => handleEditExchanged(i, "storage", e.target.value)} sx={{ flex: "1 1 90px" }} />
                    <TextField size="small" variant="standard" select label="Gjendja" value={p.condition || "I ri"}
                      onChange={(e) => handleEditExchanged(i, "condition", e.target.value)} sx={{ width: 100 }}>
                      <MenuItem value="I ri">I ri</MenuItem>
                      <MenuItem value="I përdorur">I përdorur</MenuItem>
                    </TextField>
                    <IconButton size="small" color="error" onClick={() => setExchangedProducts((prev) => prev.filter((_, j) => j !== i))}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setShowAddProductModal(false)} variant="contained" color="inherit">Mbyll</Button>
        </DialogActions>
      </Dialog>

      {/* Add new client dialog */}
      <Dialog open={newClientOpen} onClose={() => setNewClientOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Shto Klient të Ri</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          <TextField
            label="Emri i klientit" fullWidth autoFocus
            value={newClientName} onChange={(e) => setNewClientName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSaveNewClient()}
          />
          <TextField
            label="Numri i telefonit (opsional)" fullWidth
            value={newClientPhone} onChange={(e) => setNewClientPhone(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSaveNewClient()}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setNewClientOpen(false)} color="inherit">Anulo</Button>
          <Button
            variant="contained"
            disabled={!newClientName.trim() || savingClient}
            onClick={handleSaveNewClient}
          >
            {savingClient ? "Duke ruajtur..." : "Shto"}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: "100%" }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
