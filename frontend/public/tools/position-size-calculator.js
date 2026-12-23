(function () {
  const $ = (id) => document.getElementById(id);
  const fmtInr = (n) =>
    "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function update() {
    const capital = parseFloat($("calc-capital")?.value) || 0;
    const riskPct = parseFloat($("calc-risk")?.value) || 0;
    const entry = parseFloat($("calc-entry")?.value) || 0;
    const atr = parseFloat($("calc-atr")?.value) || 0;
    const mult = parseFloat($("calc-mult")?.value) || 0;
    const direction = $("calc-dir")?.value === "short" ? "short" : "long";

    const riskAmount = capital * (riskPct / 100);
    const stopDistance = atr * mult;
    const qty = stopDistance > 0 ? Math.floor(riskAmount / stopDistance) : 0;
    const positionValue = qty * entry;
    const capitalPct = capital > 0 ? (positionValue / capital) * 100 : 0;
    const stopPrice = direction === "long" ? Math.max(0, entry - stopDistance) : entry + stopDistance;
    const actualRisk = qty * stopDistance;
    const target2R = direction === "long" ? entry + 2 * stopDistance : Math.max(0, entry - 2 * stopDistance);

    if ($("out-qty")) $("out-qty").textContent = qty.toLocaleString("en-IN") + " shares";
    if ($("out-value")) $("out-value").textContent = fmtInr(positionValue) + ` (${capitalPct.toFixed(1)}% of capital)`;
    if ($("out-stop")) $("out-stop").textContent = stopDistance > 0 ? fmtInr(stopPrice) : "—";
    if ($("out-risk")) $("out-risk").textContent = fmtInr(actualRisk) + ` (budget ${fmtInr(riskAmount)})`;
    if ($("out-dist")) $("out-dist").textContent = stopDistance > 0 ? `${fmtInr(stopDistance)} (${entry > 0 ? ((stopDistance / entry) * 100).toFixed(2) : "0.00"}%)` : "—";
    if ($("out-r2")) $("out-r2").textContent = stopDistance > 0 ? fmtInr(target2R) : "—";
  }

  ["calc-capital", "calc-risk", "calc-entry", "calc-atr", "calc-mult", "calc-dir"].forEach((id) => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    }
  });
  update();
})();
