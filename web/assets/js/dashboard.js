// web/assets/js/dashboard.js


// ---------------- Session + per-user storage keys ----------------
const session = safeJsonParse(localStorage.getItem("et_session"), {}) || {};
const uid = session.uid;
if (!uid) window.location.href = "login.html";


const expensesKey = `expenses_${uid}`;
const peopleKey = `people_${uid}`;


// Signed-in label
const sessionLabel = document.getElementById("sessionLabel");
if (sessionLabel) {
  const who = session.email || session.phone || `User ${String(uid).slice(0, 6)}`;
  sessionLabel.textContent = `Signed in as: ${who}`;
}


// ---------------- Data ----------------
let expenses = safeJsonParse(localStorage.getItem(expensesKey), []);
let people = safeJsonParse(localStorage.getItem(peopleKey), []);


// ---------------- DOM ----------------
const addExpenseBtn = document.getElementById("addExpenseBtn");
const addExpenseModal = document.getElementById("addExpenseModal");
const cancelBtn = document.getElementById("cancelBtn");
const expenseForm = document.getElementById("expenseForm");
const expenseTableBody = document.getElementById("expenseTableBody");
const searchInput = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");
const monthlyTotalEl = document.getElementById("monthlyTotal");
const rangeHintEl = document.getElementById("rangeHint");
const recentActivityEl = document.getElementById("recentActivity");


const addPersonBtn = document.getElementById("addPersonBtn");
const addPersonModal = document.getElementById("addPersonModal");
const cancelPersonBtn = document.getElementById("cancelPersonBtn");
const personForm = document.getElementById("personForm");


// Range buttons
const rangeMonthBtn = document.getElementById("rangeMonthBtn");
const rangeWeekBtn = document.getElementById("rangeWeekBtn");
const rangeCustomBtn = document.getElementById("rangeCustomBtn");
const customRangeRow = document.getElementById("customRangeRow");
const customStartEl = document.getElementById("customStart");
const customEndEl = document.getElementById("customEnd");
const applyCustomBtn = document.getElementById("applyCustomBtn");


// Scan receipt
const scanReceiptBtn = document.getElementById("scanReceiptBtn");
const scanReceiptModal = document.getElementById("scanReceiptModal");
const scanCloseBtn = document.getElementById("scanCloseBtn");
const receiptFileInput = document.getElementById("receiptFileInput");
const receiptItemsBody = document.getElementById("receiptItemsBody");
const receiptDateEl = document.getElementById("receiptDate");
const receiptDefaultPeopleEl = document.getElementById("receiptDefaultPeople");
const addReceiptToExpensesBtn = document.getElementById("addReceiptToExpensesBtn");
const scanMsgEl = document.getElementById("scanMsg");
const scanCountEl = document.getElementById("scanCount");
const receiptFilePreview = document.getElementById("receiptFilePreview");


// CSV export
const exportCsvBtn = document.getElementById("exportCsvBtn");


// Logout
const logoutBtn = document.getElementById("logoutBtn");


// Chart
let expenseChart = null;


// ---------------- State (range) ----------------
const RangeMode = { MONTH: "month", WEEK: "week", CUSTOM: "custom" };
let rangeMode = RangeMode.MONTH;
let customRange = { start: null, end: null };


// ---------------- Receipt state ----------------
let receiptItems = []; // [{item, price, category, assignedTo: []}]
let receiptDefaultPeople = new Set();


// ---------------- Init ----------------
document.addEventListener("DOMContentLoaded", () => {
  const today = new Date();
  const dateInput = document.getElementById("date");
  if (dateInput) dateInput.valueAsDate = today;
  if (receiptDateEl) receiptDateEl.valueAsDate = today;


  bindEvents();
  renderPeopleCheckboxes();
  rerenderAll();
  renderRecentActivity();
});


// ---------------- Events ----------------
function bindEvents() {
  // Expense modal
  if (addExpenseBtn) addExpenseBtn.addEventListener("click", () => openModal(addExpenseModal));
  if (cancelBtn) cancelBtn.addEventListener("click", closeExpenseModal);
  if (addExpenseModal) addExpenseModal.addEventListener("click", (e) => { if (e.target === addExpenseModal) closeExpenseModal(); });
  if (expenseForm) expenseForm.addEventListener("submit", addExpense);


  // People modal
  if (addPersonBtn) addPersonBtn.addEventListener("click", () => openModal(addPersonModal));
  if (cancelPersonBtn) cancelPersonBtn.addEventListener("click", closePersonModal);
  if (addPersonModal) addPersonModal.addEventListener("click", (e) => { if (e.target === addPersonModal) closePersonModal(); });
  if (personForm) personForm.addEventListener("submit", addPerson);


  // Search/filter
  if (searchInput) searchInput.addEventListener("input", rerenderAll);
  if (categoryFilter) categoryFilter.addEventListener("change", rerenderAll);


  // Table actions (edit/delete)
  if (expenseTableBody) {
    expenseTableBody.addEventListener("click", (e) => {
      const del = e.target.closest("[data-action='delete-expense']");
      const edit = e.target.closest("[data-action='edit-expense']");
      if (del) handleDeleteExpense(del);
      else if (edit) handleEditExpense(edit);
    });
  }


  // Range mode
  if (rangeMonthBtn) rangeMonthBtn.addEventListener("click", () => setRangeMode(RangeMode.MONTH));
  if (rangeWeekBtn) rangeWeekBtn.addEventListener("click", () => setRangeMode(RangeMode.WEEK));
  if (rangeCustomBtn) rangeCustomBtn.addEventListener("click", () => setRangeMode(RangeMode.CUSTOM));
  if (applyCustomBtn) applyCustomBtn.addEventListener("click", applyCustomRange);


  // Export expenses CSV
  if (exportCsvBtn) exportCsvBtn.addEventListener("click", exportExpensesCsv);


  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem("et_session");
      window.location.href = "login.html";
    });
  }


  // Scan receipt modal
  if (scanReceiptBtn) {
    scanReceiptBtn.addEventListener("click", () => {
      if (!people.length) {
        showToast("Add people first (so you can assign items).", true);
        openModal(addPersonModal);
        return;
      }
      openScanModal();
    });
  }


  if (scanCloseBtn) scanCloseBtn.addEventListener("click", closeScanModal);
  if (scanReceiptModal) scanReceiptModal.addEventListener("click", (e) => { if (e.target === scanReceiptModal) closeScanModal(); });


  // unified file handler: CSV / image / PDF
  if (receiptFileInput) {
    receiptFileInput.addEventListener("change", handleReceiptFileChange);
  }


  if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.addEventListener("click", addReceiptItemsToExpenses);
}


// ---------------- Persistence ----------------
function persist() {
  localStorage.setItem(expensesKey, JSON.stringify(expenses));
  localStorage.setItem(peopleKey, JSON.stringify(people));
}


// ---------------- Range helpers ----------------
function setRangeMode(mode) {
  rangeMode = mode;
  setActive(rangeMonthBtn, mode === RangeMode.MONTH);
  setActive(rangeWeekBtn, mode === RangeMode.WEEK);
  setActive(rangeCustomBtn, mode === RangeMode.CUSTOM);
  if (customRangeRow) customRangeRow.classList.toggle("hidden", mode !== RangeMode.CUSTOM);
  updateRangeHint();
  rerenderAll();
}


function applyCustomRange() {
  const s = customStartEl?.value || "";
  const e = customEndEl?.value || "";
  if (!s || !e) return showToast("Pick start and end dates", true);


  const start = new Date(s);
  const end = new Date(e);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return showToast("Invalid custom dates", true);
  if (end < start) return showToast("End date must be after start date", true);


  customRange = { start, end };
  updateRangeHint();
  rerenderAll();
}


function updateRangeHint() {
  if (!rangeHintEl) return;
  if (rangeMode === RangeMode.MONTH) rangeHintEl.textContent = "(This month)";
  else if (rangeMode === RangeMode.WEEK) rangeHintEl.textContent = "(This week)";
  else if (customRange.start && customRange.end) {
    rangeHintEl.textContent = `(Custom: ${formatShortDate(customRange.start)} → ${formatShortDate(customRange.end)})`;
  } else {
    rangeHintEl.textContent = "(Custom range)";
  }
}


function getRangeBounds() {
  const now = new Date();
  if (rangeMode === RangeMode.WEEK) {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  if (rangeMode === RangeMode.CUSTOM && customRange.start && customRange.end) {
    const start = new Date(customRange.start);
    const end = new Date(customRange.end);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}


function inRange(expenseDateStr) {
  const { start, end } = getRangeBounds();
  const d = new Date(expenseDateStr);
  if (Number.isNaN(d.getTime())) return false;
  return d >= start && d <= end;
}


// ---------------- Modals ----------------
function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("hidden");
  modalEl.classList.add("flex");
}


function closeExpenseModal() {
  if (!addExpenseModal || !expenseForm) return;
  addExpenseModal.classList.add("hidden");
  addExpenseModal.classList.remove("flex");
  expenseForm.reset();
  const dateInput = document.getElementById("date");
  if (dateInput) dateInput.valueAsDate = new Date();
  setExpenseModalMode("add");
}


function closePersonModal() {
  if (!addPersonModal || !personForm) return;
  addPersonModal.classList.add("hidden");
  addPersonModal.classList.remove("flex");
  personForm.reset();
}


// ---------------- Expenses (Add/Edit/Delete) ----------------
function setExpenseModalMode(mode, expense) {
  const title = document.getElementById("expenseModalTitle");
  const editId = document.getElementById("editExpenseId");


  if (mode === "edit" && expense) {
    if (title) title.textContent = "Edit Expense";
    if (editId) editId.value = String(expense.id);
    setValue("amount", expense.amount);
    setValue("category", expense.category);
    setValue("description", expense.description);
    setValue("date", expense.date);
    renderPeopleCheckboxes(expense.people || []);
  } else {
    if (title) title.textContent = "Add Expense";
    if (editId) editId.value = "";
    renderPeopleCheckboxes([]);
  }
}


function addExpense(e) {
  e.preventDefault();
  const editId = document.getElementById("editExpenseId")?.value || "";
  const isEdit = !!editId;


  const checkedBoxes = document.querySelectorAll('input[name="expensePeople"]:checked');
  const assignedPeople = Array.from(checkedBoxes).map((box) => box.value);


  const amount = parseFloat(document.getElementById("amount")?.value || "0");
  const category = (document.getElementById("category")?.value || "").trim();
  const description = (document.getElementById("description")?.value || "").trim();
  const date = (document.getElementById("date")?.value || "").trim();


  if (!Number.isFinite(amount) || amount <= 0) return showToast("Enter a valid amount", true);
  if (!category) return showToast("Select a category", true);
  if (!description) return showToast("Enter a description", true);
  if (!date) return showToast("Pick a date", true);


  if (isEdit) {
    const idNum = Number(editId);
    const idx = expenses.findIndex((x) => x.id === idNum);
    if (idx === -1) return showToast("Couldn’t find that expense", true);
    expenses[idx] = { ...expenses[idx], amount, category, description, date, people: assignedPeople };
    showToast("Expense updated ✅");
  } else {
    expenses.push({
      id: Date.now(),
      amount,
      category,
      description,
      date,
      people: assignedPeople,
      createdAt: Date.now(),
    });
    showToast("Expense added ✅");
  }
  persist();
  closeExpenseModal();
  rerenderAll();
}


function handleDeleteExpense(btn) {
  const id = Number(btn.dataset.id);
  if (!Number.isFinite(id)) return;
  expenses = expenses.filter((exp) => exp.id !== id);
  persist();
  rerenderAll();
  showToast("Expense deleted ✅");
}


function handleEditExpense(btn) {
  const id = Number(btn.dataset.id);
  const exp = expenses.find((x) => x.id === id);
  if (!exp) return;
  setExpenseModalMode("edit", exp);
  openModal(addExpenseModal);
}


// ---------------- Central re-render ----------------
function rerenderAll() {
  const searchTerm = (searchInput?.value || "").toLowerCase();
  const selectedCategory = categoryFilter?.value || "";
  const filtered = expenses
    .filter((e) => inRange(e.date))
    .filter((e) => {
      const matchesSearch = (e.description || "").toLowerCase().includes(searchTerm);
      const matchesCategory = !selectedCategory || e.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });


  renderExpenses(filtered);
  renderPersonBreakdown(filtered);
  updateMonthlyTotal(filtered);
  updateChart(filtered);
  renderRecentActivity();
}


// ---------------- Table rendering ----------------
function renderExpenses(filtered) {
  if (!expenseTableBody) return;
  if (!filtered.length) {
    const hasFilters = !!(searchInput?.value || categoryFilter?.value);
    expenseTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="p-10 text-center text-slate-500">
          <div class="flex flex-col items-center">
            <div class="text-5xl mb-3">🧾</div>
            <p class="text-lg font-medium">${hasFilters ? "No expenses found" : "No expenses yet"}</p>
            <p class="text-sm">${hasFilters ? "Change your search or filters" : "Start by adding your first expense!"}</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }


  expenseTableBody.innerHTML = filtered
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((expense) => `
      <tr class="hover:bg-white/[0.03] transition">
        <td class="p-4 whitespace-nowrap text-slate-300">${safeDate(expense.date)}</td>
        <td class="p-4 whitespace-nowrap text-slate-200">${getCategoryIcon(expense.category)} ${capitalize(expense.category)}</td>
        <td class="p-4 whitespace-nowrap font-semibold text-slate-100">$${Number(expense.amount).toFixed(2)}</td>
        <td class="p-4 text-slate-200">${escapeHtml(expense.description)}</td>
        <td class="p-4 text-slate-400">${expense.people?.length ? escapeHtml(expense.people.join(", ")) : ""}</td>
        <td class="p-4 whitespace-nowrap">
          <div class="flex items-center gap-2">
            <button data-action="edit-expense" data-id="${expense.id}"
              class="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10 transition">
              Edit
            </button>
            <button data-action="delete-expense" data-id="${expense.id}"
              class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-500/20 transition">
              Delete
            </button>
          </div>
        </td>
      </tr>
    `).join("");
}


// ---------------- Totals + chart ----------------
function updateMonthlyTotal(filtered) {
  let total = 0;
  for (const e of filtered) total += Number(e.amount || 0);
  if (monthlyTotalEl) monthlyTotalEl.textContent = `$${total.toFixed(2)}`;
}


function updateChart(filtered) {
  const canvas = document.getElementById("expenseChart");
  if (!canvas || typeof Chart === "undefined") return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (expenseChart) expenseChart.destroy();


  const categoryTotals = {};
  for (const e of filtered) {
    const cat = e.category || "misc";
    categoryTotals[cat] = (categoryTotals[cat] || 0) + Number(e.amount || 0);
  }


  const categories = Object.keys(categoryTotals);
  if (!categories.length) {
    expenseChart = new Chart(ctx, {
      type: "doughnut",
      data: { labels: ["No Data"], datasets: [{ data: [1], borderWidth: 0, backgroundColor: ["rgba(148,163,184,0.25)"] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } } },
    });
    return;
  }


  const palette = {
    food: "rgba(34, 211, 238, 0.75)",
    rent: "rgba(168, 85, 247, 0.75)",
    utilities: "rgba(251, 191, 36, 0.75)",
    transport: "rgba(52, 211, 153, 0.75)",
    misc: "rgba(148, 163, 184, 0.65)",
  };


  expenseChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: categories.map((c) => `${getCategoryIcon(c)} ${capitalize(c)}`),
      datasets: [{
        data: categories.map((c) => categoryTotals[c]),
        borderWidth: 2,
        borderColor: "rgba(255,255,255,0.12)",
        backgroundColor: categories.map((c) => palette[c] || palette.misc),
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
    },
  });
}


// ---------------- People ----------------
function addPerson(e) {
  e.preventDefault();
  const inputEl = document.getElementById("personNames");
  const namesInput = (inputEl?.value || "").trim();
  if (!namesInput) return;


  const newNames = namesInput.split(",").map((n) => n.trim()).filter(Boolean);
  const existingLower = new Set(people.map((p) => p.name.toLowerCase()));
  const added = [];


  for (const name of newNames) {
    const lower = name.toLowerCase();
    if (!existingLower.has(lower)) {
      people.push({ name });
      added.push(name);
      existingLower.add(lower);
    }
  }


  persist();
  closePersonModal();
  renderPeopleCheckboxes([]);
  renderReceiptDefaultPeople();
  rerenderAll();
  if (added.length) showToast(`Added: ${added.join(", ")}`);
}


function renderPeopleCheckboxes(preselected = []) {
  const group = document.getElementById("peopleCheckboxGroup");
  if (!group) return;
  if (!people.length) {
    group.innerHTML = `<p class="text-sm text-slate-500">No people added yet. Add people first!</p>`;
    return;
  }


  const selected = new Set((preselected || []).map(String));
  group.innerHTML = people.map((p) => `
    <label class="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
      <input type="checkbox" name="expensePeople" value="${escapeAttr(p.name)}" class="accent-emerald-400"
        ${selected.has(p.name) ? "checked" : ""}>
      <span class="text-slate-200">${escapeHtml(p.name)}</span>
    </label>
  `).join("");
}


// ---------------- Individual breakdown ----------------
function renderPersonBreakdown(filtered) {
  const container = document.getElementById("personBreakdownContainer");
  if (!container) return;
  if (!people.length) {
    container.innerHTML = `<p class="text-sm text-slate-500">Add people to see breakdowns.</p>`;
    return;
  }


  const personExpenses = {};
  for (const person of people) {
    personExpenses[person.name] = { expenses: [], total: 0 };
  }


  for (const expense of filtered) {
    const list = expense.people || [];
    const n = list.length;
    if (!n) continue;
    const split = Number(expense.amount) / n;
    for (const name of list) {
      if (!personExpenses[name]) continue;
      personExpenses[name].expenses.push({ ...expense, splitAmount: split });
      personExpenses[name].total += split;
    }
  }


  container.innerHTML = Object.entries(personExpenses).map(([name, data]) => {
    const sorted = data.expenses.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!sorted.length) {
      return `
        <div class="mb-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-slate-200">👤 ${escapeHtml(name)}</h3>
            <div class="text-right">
              <div class="text-xl font-bold text-slate-100">$${data.total.toFixed(2)}</div>
              <div class="text-xs text-slate-500">0 item(s)</div>
            </div>
          </div>
          <p class="text-sm text-slate-500 mt-3">No items yet.</p>
        </div>
      `;
    }


    return `
      <div class="mb-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <div class="flex items-center justify-between">
          <h3 class="font-semibold text-slate-200">👤 ${escapeHtml(name)}</h3>
          <div class="text-right">
            <div class="text-xl font-bold text-slate-100">$${data.total.toFixed(2)}</div>
            <div class="text-xs text-slate-500">${data.expenses.length} item(s)</div>
          </div>
        </div>
        <div class="mt-3 space-y-2">
          ${sorted.slice(0, 6).map((exp) => `
            <div class="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div class="min-w-0">
                <div class="text-sm text-slate-200 truncate">${getCategoryIcon(exp.category)} ${escapeHtml(exp.description)}</div>
                <div class="text-xs text-slate-500">${safeDate(exp.date)} ${exp.people?.length > 1 ? `• split ${exp.people.length}` : ""}</div>
              </div>
              <div class="text-sm font-semibold text-slate-100">$${Number(exp.splitAmount).toFixed(2)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }).join("");
}


// ---------------- Recent activity (last 5) ----------------
function renderRecentActivity() {
  if (!recentActivityEl) return;
  const sorted = expenses
    .slice()
    .sort((a, b) => Number(b.createdAt || b.id) - Number(a.createdAt || a.id))
    .slice(0, 5);


  if (!sorted.length) {
    recentActivityEl.innerHTML = `<div class="text-sm text-slate-500">No activity yet.</div>`;
    return;
  }


  recentActivityEl.innerHTML = sorted.map((e) => `
    <div class="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2 flex items-center justify-between">
      <div class="min-w-0">
        <div class="text-sm text-slate-200 truncate">${getCategoryIcon(e.category)} ${escapeHtml(e.description)}</div>
        <div class="text-xs text-slate-500">${safeDate(e.date)}${e.people?.length ? ` • ${escapeHtml(e.people.join(", "))}` : ""}</div>
      </div>
      <div class="text-sm font-semibold text-slate-100">$${Number(e.amount).toFixed(2)}</div>
    </div>
  `).join("");
}


// ---------------- Export expenses CSV ----------------
function exportExpensesCsv() {
  const rows = [['id','date','category','amount','description','people'].join(",")];
  for (const e of expenses) {
    rows.push([
      e.id,
      csvCell(e.date),
      csvCell(e.category),
      e.amount,
      csvCell(e.description),
      csvCell((e.people || []).join(";")),
    ].join(","));
  }


  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "expenses_export.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("Exported CSV ✅");
}


function csvCell(v) {
  const s = String(v ?? "");
  return (s.includes(",") || s.includes('"') || s.includes("\n"))
    ? `"${s.replaceAll('"','""')}"`
    : s;
}


// ---------------- Scan receipt (CSV / image / PDF) ----------------

// Python API endpoint
const SCAN_API_URL = "http://127.0.0.1:8000/api/scan-receipt";

function openScanModal() {
  receiptItems = [];
  receiptDefaultPeople = new Set();
  if (receiptFileInput) receiptFileInput.value = "";
  if (receiptFilePreview) receiptFilePreview.textContent = "";
  if (scanMsgEl) scanMsgEl.textContent = "";
  if (scanCountEl) scanCountEl.textContent = "0 items";

  renderReceiptDefaultPeople();
  renderReceiptItemsTable();
  openModal(scanReceiptModal);
  if (receiptDateEl) receiptDateEl.valueAsDate = new Date();
  if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
}

function closeScanModal() {
  if (!scanReceiptModal) return;
  scanReceiptModal.classList.add("hidden");
  scanReceiptModal.classList.remove("flex");
}

function renderReceiptDefaultPeople() {
  if (!receiptDefaultPeopleEl) return;
  if (!people.length) {
    receiptDefaultPeopleEl.innerHTML = `<p class="text-sm text-slate-500">Add people first.</p>`;
    return;
  }

  receiptDefaultPeopleEl.innerHTML = people
    .map((p) => {
      const checked = receiptDefaultPeople.has(p.name);
      return `
      <label class="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
        <input type="checkbox" class="accent-cyan-400" data-default-person="${escapeAttr(
          p.name
        )}" ${checked ? "checked" : ""}>
        <span class="text-slate-200 text-sm">${escapeHtml(p.name)}</span>
      </label>
    `;
    })
    .join("");

  receiptDefaultPeopleEl.querySelectorAll("[data-default-person]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const name = cb.getAttribute("data-default-person");
      if (!name) return;
      if (cb.checked) receiptDefaultPeople.add(name);
      else receiptDefaultPeople.delete(name);

      const defaults = [...receiptDefaultPeople];
      for (const item of receiptItems) {
        if (!item.assignedTo || !item.assignedTo.length) {
          item.assignedTo = defaults;
        }
      }
      renderReceiptItemsTable();
    });
  });
}

// unified handler for CSV / image / PDF
async function handleReceiptFileChange() {
  if (!receiptFileInput) return;
  const file = receiptFileInput.files?.[0];
  if (!file) {
    if (receiptFilePreview) receiptFilePreview.textContent = "";
    if (scanMsgEl) scanMsgEl.textContent = "";
    receiptItems = [];
    renderReceiptItemsTable();
    if (scanCountEl) scanCountEl.textContent = "0 items";
    if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
    return;
  }

  const name = (file.name || "").toLowerCase();
  const type = file.type || "";

  // --- 1) CSV: handled entirely on the client ---
  if (name.endsWith(".csv") || type === "text/csv") {
    const text = await file.text();
    await parseReceiptCsvText(text);
    if (receiptFilePreview) {
      receiptFilePreview.textContent = `Attached CSV: ${file.name}`;
    }
    return;
  }

  // --- 2) Image / PDF: send to Python API ---
  if (receiptFilePreview) {
    receiptFilePreview.textContent = `Attached file: ${file.name}`;
  }

    if (scanMsgEl) {
    scanMsgEl.textContent = "Scanning receipt with OpenAI…";
    scanMsgEl.className = "text-xs text-slate-400";
  }

  // NEW: show loading state in preview
  if (receiptItemsBody) {
    receiptItemsBody.innerHTML =
      `<tr><td colspan="4" class="p-6 text-center text-slate-400">Scanning receipt…</td></tr>`;
  }
  if (scanCountEl) scanCountEl.textContent = "0 items";

  const form = new FormData();
  form.append("file", file);

  try {
    const res = await fetch(SCAN_API_URL, {
      method: "POST",
      body: form,
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      const msg = errJson.error || `Scan failed with status ${res.status}`;
      scanMsg(msg, false);
      receiptItems = [];
      renderReceiptItemsTable();
      if (scanCountEl) scanCountEl.textContent = "0 items";
      if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
      return;
    }

    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    const defaults = [...receiptDefaultPeople];

    receiptItems = items
      .map((it) => ({
        item: String(it.item || "").trim(),
        price: Number(it.price || 0),
        category: normalizeReceiptCategory(it.category || "misc"),
        assignedTo: defaults.slice(),
      }))
      .filter((it) => it.item && Number.isFinite(it.price) && it.price > 0);

    renderReceiptItemsTable();
    if (scanCountEl) scanCountEl.textContent = `${receiptItems.length} items`;
    if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = !receiptItems.length;

    scanMsg(
      receiptItems.length ? "Scanned items from receipt ✅" : "Scan complete, but no items detected.",
      !!receiptItems.length
    );
  } catch (err) {
    console.error("Scan error", err);
    scanMsg("Network error while scanning receipt.", false);
    receiptItems = [];
    renderReceiptItemsTable();
    if (scanCountEl) scanCountEl.textContent = "0 items";
    if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
  }
}

// CSV helper
async function parseReceiptCsvText(text) {
  const rows = parseCsv(text);
  if (!rows.length) {
    scanMsg("Could not read CSV.", true);
    receiptItems = [];
    renderReceiptItemsTable();
    if (scanCountEl) scanCountEl.textContent = "0 items";
    if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
    return;
  }

  const headers = rows[0].map((h) => String(h || "").trim().toLowerCase());
  const iItem = headers.indexOf("item");
  const iPrice = headers.indexOf("price");
  const iCat = headers.indexOf("category");
  if (iItem === -1 || iPrice === -1 || iCat === -1) {
    scanMsg("CSV must have headers: item, price, category", true);
    receiptItems = [];
    renderReceiptItemsTable();
    if (scanCountEl) scanCountEl.textContent = "0 items";
    if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = true;
    return;
  }

  const items = [];
  const defaults = [...receiptDefaultPeople];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const item = String(row[iItem] ?? "").trim();
    const price = Number(row[iPrice] ?? 0);
    const cat = String(row[iCat] ?? "").trim();
    if (!item || !Number.isFinite(price) || price <= 0) continue;
    items.push({
      item,
      price,
      category: normalizeReceiptCategory(cat),
      assignedTo: defaults.slice(),
    });
  }

  receiptItems = items;
  renderReceiptItemsTable();
  if (scanCountEl) scanCountEl.textContent = `${receiptItems.length} items`;
  if (addReceiptToExpensesBtn) addReceiptToExpensesBtn.disabled = !receiptItems.length;
  scanMsg(
    receiptItems.length ? "Loaded receipt items from CSV ✅" : "No valid items found in CSV.",
    !!receiptItems.length
  );
}

function renderReceiptItemsTable() {
  if (!receiptItemsBody) return;
  if (!receiptItems.length) {
    receiptItemsBody.innerHTML =
      `<tr><td colspan="4" class="p-6 text-center text-slate-500">Upload a receipt CSV or attach a file.</td></tr>`;
    return;
  }

  receiptItemsBody.innerHTML = receiptItems
    .map(
      (it, idx) => `
    <tr class="hover:bg-white/[0.03] transition">
      <td class="p-3 text-slate-200">${escapeHtml(it.item)}</td>
      <td class="p-3 text-slate-100 font-semibold">$${Number(it.price).toFixed(2)}</td>
      <td class="p-3 text-slate-300">${getCategoryIcon(it.category)} ${capitalize(it.category)}</td>
      <td class="p-3">
        <div class="flex flex-wrap gap-2">
          ${people
            .map((p) => {
              const checked = (it.assignedTo || []).includes(p.name);
              return `
              <label class="flex items-center gap-2 bg-white/5 px-2 py-1 rounded-xl border border-white/10">
                <input type="checkbox" class="accent-cyan-400" data-assign="${idx}" data-person="${escapeAttr(
                p.name
              )}" ${checked ? "checked" : ""}>
                <span class="text-xs text-slate-200">${escapeHtml(p.name)}</span>
              </label>
            `;
            })
            .join("")}
        </div>
        <div class="text-xs text-slate-500 mt-2">
          ${sharePreview(it)}
        </div>
      </td>
    </tr>
  `
    )
    .join("");

  receiptItemsBody.querySelectorAll("[data-assign]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const idx = Number(cb.getAttribute("data-assign"));
      const person = cb.getAttribute("data-person");
      if (!Number.isFinite(idx) || !receiptItems[idx] || !person) return;
      const assigned = new Set(receiptItems[idx].assignedTo || []);
      if (cb.checked) assigned.add(person);
      else assigned.delete(person);
      receiptItems[idx].assignedTo = [...assigned];
      const row = cb.closest("tr");
      if (!row) return;
      const shareEl = row.querySelector(".text-xs.text-slate-500.mt-2");
      if (shareEl) shareEl.textContent = sharePreview(receiptItems[idx]);
    });
  });
}

function sharePreview(it) {
  const n = (it.assignedTo || []).length;
  if (!n) return "Not assigned to anyone (won’t be added).";
  const share = Number(it.price) / n;
  return `Share: $${share.toFixed(2)} each (${n} people)`;
}

function addReceiptItemsToExpenses() {
  if (!receiptItems.length) return;
  const date = (receiptDateEl?.value || "").trim();
  if (!date) return showToast("Pick a receipt date", true);

  let added = 0;
  const now = Date.now();
  for (const it of receiptItems) {
    const assignedTo = (it.assignedTo || []).filter(Boolean);
    if (!assignedTo.length) continue;
    expenses.push({
      id: now + Math.floor(Math.random() * 100000),
      amount: Number(it.price),
      category: it.category,
      description: it.item,
      date,
      people: assignedTo,
      createdAt: now,
      meta: { source: "receipt_scan" },
    });
    added++;
  }

  persist();
  closeScanModal();
  rerenderAll();
  showToast(
    added ? `Added ${added} item(s) ✅` : "No items added (none assigned).",
    !added
  );
}

function scanMsg(text, ok) {
  if (!scanMsgEl) return;
  scanMsgEl.textContent = text;
  scanMsgEl.className = ok
    ? "text-xs text-emerald-300"
    : "text-xs text-rose-300";
}

function normalizeReceiptCategory(cat) {
  const c = String(cat || "").trim().toLowerCase();
  if (c.includes("food") || c.includes("grocery")) return "food";
  if (c.includes("rent")) return "rent";
  if (c.includes("util")) return "utilities";
  if (c.includes("trans") || c.includes("uber") || c.includes("lyft")) return "transport";
  return "misc";
}


// ---------------- CSV parser (handles quotes) ----------------
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;


  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];


    if (ch === '"' && inQuotes && next === '"') {
      cur += '"';
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === "," && !inQuotes) {
      row.push(cur);
      cur = "";
      continue;
    }
    if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cur);
      cur = "";
      if (row.some((x) => String(x).trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    cur += ch;
  }


  row.push(cur);
  if (row.some((x) => String(x).trim() !== "")) rows.push(row);
  return rows;
}


// ---------------- Helpers ----------------
function setActive(btn, on) {
  if (!btn) return;
  btn.classList.toggle("active", !!on);
}


function getCategoryIcon(category) {
  const icons = { food: "🍕", rent: "🏠", utilities: "⚡", transport: "🚗", misc: "📦" };
  return icons[category] || "📦";
}


function capitalize(s) {
  const str = String(s || "");
  return str.charAt(0).toUpperCase() + str.slice(1);
}


function showToast(message, isError = false) {
  const div = document.createElement("div");
  div.className = "fixed top-4 right-4 text-white px-6 py-3 rounded-lg shadow-lg z-50";
  div.style.background = isError ? "#ef4444" : "#10b981";
  div.textContent = message;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 2500);
}


function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


function escapeAttr(str) {
  return escapeHtml(str).replaceAll("`", "&#096;");
}


function safeDate(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return escapeHtml(String(dateStr || ""));
  return d.toLocaleDateString();
}


function formatShortDate(d) {
  const dt = new Date(d);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}


function safeJsonParse(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}


function setValue(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v ?? "";
}