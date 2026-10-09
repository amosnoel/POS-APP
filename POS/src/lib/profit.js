// Cost and profit of an order line. profit/cost are in the order's currency;
// costRaw/costCurrency are the cost as originally bought.
// rate = how many ALL per 1 EUR. Returns null when the item has no recorded cost.
export function itemCostProfit(item, orderCurrency, rate) {
  if (item.CostPrice == null || item.CostPrice === "") return null;
  const costCur = item.CostCurrency || "EUR";
  const raw = parseFloat(item.CostPrice) || 0;
  let cost = raw;
  if (costCur !== orderCurrency) cost = orderCurrency === "ALL" ? raw * rate : raw / rate;
  const price = parseFloat(item.Price ?? item.SalePrice ?? 0) || 0;
  return { cost, costRaw: raw, costCurrency: costCur, profit: price - cost };
}

export function fmtProfit(n) {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;
}
