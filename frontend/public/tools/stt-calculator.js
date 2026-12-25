(function () {
  const $ = (id) => document.getElementById(id);
  const fmtInr = (n) =>
    "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function update() {
    const buy = Math.max(0, parseFloat($("stt-buy")?.value) || 0);
    const sell = Math.max(0, parseFloat($("stt-sell")?.value) || 0);
    const qty = Math.max(0, Math.floor(parseFloat($("stt-qty")?.value) || 0));
    const brokPct = Math.max(0, parseFloat($("stt-brok")?.value) || 0);
    const dpCharge = Math.max(0, parseFloat($("stt-dp")?.value) || 0);

    const buyVal = buy * qty;
    const sellVal = sell * qty;
    const turnover = buyVal + sellVal;
    const grossPnl = sellVal - buyVal;

    // Standard NSE equity delivery charges (editable brokerage % & sell-side DP charge)
    const brokerage = turnover * (brokPct / 100);
    const stt = turnover * 0.001; // 0.1% on buy + sell delivery
    const exchTxn = turnover * 0.0000297; // ~0.00297% NSE CM
    const sebi = turnover * 0.000001; // ₹10 per crore
    const stampDuty = buyVal * 0.00015; // 0.015% buy side delivery
    const gst = (brokerage + exchTxn + sebi) * 0.18;
    const totalCharges = brokerage + stt + exchTxn + sebi + stampDuty + gst + dpCharge;
    const netPnl = grossPnl - totalCharges;
    const breakeven = qty > 0 ? totalCharges / qty : 0;

    if ($("stt-out-gross")) $("stt-out-gross").textContent = fmtInr(grossPnl);
    if ($("stt-out-total")) $("stt-out-total").textContent = fmtInr(totalCharges);
    if ($("stt-out-net")) {
      $("stt-out-net").textContent = fmtInr(netPnl);
      $("stt-out-net").style.color = netPnl >= 0 ? "var(--up)" : "var(--dn)";
    }
    if ($("stt-out-be")) $("stt-out-be").textContent = "+" + fmtInr(breakeven) + "/share";
    if ($("stt-out-brok")) $("stt-out-brok").textContent = fmtInr(brokerage);
    if ($("stt-out-stt")) $("stt-out-stt").textContent = fmtInr(stt);
    if ($("stt-out-exch")) $("stt-out-exch").textContent = fmtInr(exchTxn);
    if ($("stt-out-sebi")) $("stt-out-sebi").textContent = fmtInr(sebi);
    if ($("stt-out-stamp")) $("stt-out-stamp").textContent = fmtInr(stampDuty);
    if ($("stt-out-gst")) $("stt-out-gst").textContent = fmtInr(gst);
    if ($("stt-out-dp")) $("stt-out-dp").textContent = fmtInr(dpCharge);
  }

  ["stt-buy", "stt-sell", "stt-qty", "stt-brok", "stt-dp"].forEach((id) => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    }
  });
  update();
})();
