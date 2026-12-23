(function () {
  var KEY = "caveatemptor.founding_waitlist";
  var form = document.getElementById("ce-waitlist-form");
  var emailEl = document.getElementById("ce-waitlist-email");
  var pickEls = document.querySelectorAll('input[name="ce-perk"]');
  var statusEl = document.getElementById("ce-waitlist-status");
  var submitBtn = document.getElementById("ce-waitlist-btn");
  var mailLink = document.getElementById("ce-waitlist-mail");

  function showSaved(data) {
    if (!statusEl) return;
    var perks = (data.perks || []).join(", ") || "All Pro features";
    var mailto =
      "mailto:alllovevidit@gmail.com?subject=" +
      encodeURIComponent("Founding Member Access — Caveat Emptor") +
      "&body=" +
      encodeURIComponent(
        "Please reserve my Founding Member spot (₹0 today).\n\nEmail: " +
          data.email +
          "\nMost wanted: " +
          perks +
          "\nSource: caveat-emptor-nse.vercel.app/pro/"
      );
    statusEl.hidden = false;
    if (mailLink) mailLink.setAttribute("href", mailto);
    var savedEmail = document.getElementById("ce-waitlist-saved-email");
    if (savedEmail) savedEmail.textContent = data.email;
    if (submitBtn) submitBtn.textContent = "Spot Reserved Locally ✓";
  }

  try {
    var existing = localStorage.getItem(KEY);
    if (existing) showSaved(JSON.parse(existing));
  } catch {}

  if (!form || !emailEl) return;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = String(emailEl.value || "").trim();
    if (!email || !email.includes("@")) {
      emailEl.focus();
      return;
    }
    var perks = [];
    pickEls.forEach(function (el) {
      if (el.checked) perks.push(el.value);
    });
    var payload = { email: email, perks: perks, ts: new Date().toISOString() };
    try {
      localStorage.setItem(KEY, JSON.stringify(payload));
    } catch {}
    showSaved(payload);
  });
})();
