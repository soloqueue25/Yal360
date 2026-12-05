const firebaseConfig = {
  apiKey: "AIzaSyA816BLCOQcgwsJ49kvk26iIy19msyhEhI",
  authDomain: "budgetplan-63f78.firebaseapp.com",
  projectId: "budgetplan-63f78",
  storageBucket: "budgetplan-63f78.firebasestorage.app",
  messagingSenderId: "1017650496746",
  appId: "1:1017650496746:web:070a5e17f70bc582fd4393"
};
if (!window.firebase) {
  document.getElementById("auth-message").textContent = "Could not load Firebase. Check your internet connection and reload.";
  throw new Error("Firebase SDK failed to load.");
}
firebase.initializeApp(firebaseConfig);
const firebaseAuth = firebase.auth();
const firestore = firebase.firestore();
let offlinePersistenceEnabled = false;

const palette = {
      Electricity: "#e5c777",
      Water: "#9eb9c4",
      Internet: "#8b9fc5",
      Gasoline: "#e7a26f",
      Motorcycle: "#ce8b82",
      Food: "#e7a26f",
      Others: "#a69ab8",
      Salary: "#537c60",
      Freelance: "#9eb9c4"
    };
    const categoryIcons = { Electricity: "ϟ", Water: "◒", Internet: "⌁", Gasoline: "↗", Motorcycle: "◉", Food: "◒", Others: "·", Salary: "↙", Freelance: "✳" };
    const categoryOptions = {
      expense: ["Electricity", "Water", "Internet", "Gasoline", "Motorcycle", "Food", "Others"],
      income: ["Salary", "Freelance", "Others"]
    };
    const legacyTransactionsStorageKey = "penny-transactions-v1";
    const legacyProspectivesStorageKey = "penny-prospectives-v1";
    let transactions = [];
    let prospectives = [];
    let transactionCollection = null;
    let prospectiveCollection = null;
    let transactionUnsubscribe = null;
    let prospectiveUnsubscribe = null;
    let authLoadVersion = 0;
    let transactionsFromCache = true;
    let prospectivesFromCache = true;
    let transactionHasPendingWrites = false;
    let prospectiveHasPendingWrites = false;
    let transactionSyncError = false;
    let prospectiveSyncError = false;

    let currentType = "expense";
    const currency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
    const formatMoney = value => currency.format(value);
    const localDateValue = date => {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 10);
    };
    const dateInput = document.getElementById("transaction-date");
    dateInput.value = localDateValue(new Date());
    dateInput.defaultValue = dateInput.value;
    dateInput.max = dateInput.value;
    const statisticsPeriodInput = document.getElementById("statistics-period");
    const statisticsStartInput = document.getElementById("statistics-start");
    const statisticsEndInput = document.getElementById("statistics-end");
    statisticsStartInput.value = localDateValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    statisticsEndInput.value = dateInput.value;
    statisticsStartInput.max = dateInput.value;
    statisticsEndInput.max = dateInput.value;
    const authPanel = document.getElementById("auth-panel");
    const authMessage = document.getElementById("auth-message");
    const appContent = document.getElementById("app-content");
    const syncStatus = document.getElementById("sync-status");

    function updateSyncStatus() {
      if (!navigator.onLine) {
        syncStatus.textContent = offlinePersistenceEnabled
          ? "Offline · changes will sync when connected"
          : "Offline · local storage unavailable";
      } else if (transactionSyncError || prospectiveSyncError) {
        syncStatus.textContent = "Sync error";
      } else if (!offlinePersistenceEnabled) {
        syncStatus.textContent = "Offline storage unavailable";
      } else if (transactionHasPendingWrites || prospectiveHasPendingWrites) {
        syncStatus.textContent = "Syncing changes…";
      } else if (transactionsFromCache || prospectivesFromCache) {
        syncStatus.textContent = "Waiting for connection…";
      } else {
        syncStatus.textContent = "Synced";
      }
    }

    window.addEventListener("online", updateSyncStatus);
    window.addEventListener("offline", updateSyncStatus);

    function reportWriteFailure(promise, action) {
      promise.catch(error => {
        console.error(`${action}:`, error);
        window.alert(`${action}: ${error.message}`);
      });
    }

    function readLegacyItems(key) {
      try {
        const saved = localStorage.getItem(key);
        if (saved === null) return [];
        const records = JSON.parse(saved);
        if (!Array.isArray(records)) throw new Error(`Saved data in ${key} is not a list.`);
        return records;
      } catch (error) {
        console.error(`Could not read local data from ${key}:`, error);
        return [];
      }
    }

    function importLegacyItems(collection, records) {
      const commits = [];
      for (let offset = 0; offset < records.length; offset += 450) {
        const batch = firestore.batch();
        records.slice(offset, offset + 450).forEach(record => {
          if (!record || typeof record !== "object") return;
          const id = typeof record.id === "string" && record.id ? record.id : collection.doc().id;
          batch.set(collection.doc(id), { ...record, id });
        });
        commits.push(batch.commit());
      }
      return Promise.all(commits);
    }

    function stopDataListeners() {
      if (transactionUnsubscribe) transactionUnsubscribe();
      if (prospectiveUnsubscribe) prospectiveUnsubscribe();
      transactionUnsubscribe = null;
      prospectiveUnsubscribe = null;
    }

    async function initializeUserData(user, version) {
      updateSyncStatus();
      const userCollection = firestore.collection("users").doc(user.uid);
      transactionCollection = userCollection.collection("transactions");
      prospectiveCollection = userCollection.collection("prospectives");

      const [transactionSnapshot, prospectiveSnapshot] = await Promise.all([
        transactionCollection.get(),
        prospectiveCollection.get()
      ]);
      if (version !== authLoadVersion) return;

      const migrationKey = "penny-firestore-migrated-v1";
      let migrated = false;
      try {
        migrated = localStorage.getItem(migrationKey) === "true";
      } catch (error) {
        console.error("Could not check local migration status:", error);
      }
      if (!migrated) {
        const imports = [];
        if (transactionSnapshot.empty) {
          imports.push(importLegacyItems(transactionCollection, readLegacyItems(legacyTransactionsStorageKey)));
        }
        if (prospectiveSnapshot.empty) {
          imports.push(importLegacyItems(prospectiveCollection, readLegacyItems(legacyProspectivesStorageKey)));
        }
        try {
          localStorage.setItem(migrationKey, "true");
        } catch (error) {
          console.error("Could not save local migration status:", error);
        }
        Promise.all(imports).catch(error => {
          console.error("Could not import legacy local data:", error);
          try {
            localStorage.removeItem(migrationKey);
          } catch (storageError) {
            console.error("Could not reset local migration status:", storageError);
          }
        });
      }
      if (version !== authLoadVersion) return;

      const [currentTransactions, currentProspectives] = await Promise.all([
        transactionCollection.get(),
        prospectiveCollection.get()
      ]);
      if (version !== authLoadVersion) return;
      transactions = currentTransactions.docs.map(document => ({ ...document.data(), id: document.id }));
      prospectives = currentProspectives.docs.map(document => ({ ...document.data(), id: document.id }));
      authPanel.hidden = true;
      appContent.hidden = false;
      updateSyncStatus();
      render();

      transactionUnsubscribe = transactionCollection.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        transactions = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
        transactionsFromCache = snapshot.metadata.fromCache;
        transactionHasPendingWrites = snapshot.metadata.hasPendingWrites;
        transactionSyncError = false;
        updateSyncStatus();
        render();
      }, error => {
        console.error("Transaction sync failed:", error);
        transactionSyncError = true;
        updateSyncStatus();
      });
      prospectiveUnsubscribe = prospectiveCollection.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        prospectives = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
        prospectivesFromCache = snapshot.metadata.fromCache;
        prospectiveHasPendingWrites = snapshot.metadata.hasPendingWrites;
        prospectiveSyncError = false;
        updateSyncStatus();
        renderProspectives();
      }, error => {
        console.error("Prospective sync failed:", error);
        prospectiveSyncError = true;
        updateSyncStatus();
      });
    }

    function showAuthError(error) {
      console.error("Firebase authentication failed:", error);
      if (error.code === "auth/operation-not-allowed") {
        authMessage.textContent = "Enable Email/Password sign-in in Firebase Authentication, then try again.";
      } else if (error.code === "auth/invalid-credential") {
        authMessage.textContent = "Email or password is incorrect.";
      } else {
        authMessage.textContent = error.message || "Authentication failed. Please try again.";
      }
    }

    const currentMonthTransactions = () => {
      const now = new Date();
      return transactions.filter(item => {
        const date = new Date(item.date);
        return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
      });
    };
    const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date());
    document.getElementById("month-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date());
    document.getElementById("chart-period").textContent = monthName;
    function renderCategoryOptions() {
      const select = document.getElementById("category");
      select.innerHTML = categoryOptions[currentType].map(name => `<option value="${name}">${name}</option>`).join("");
      updateOtherDetailsField();
    }

    function updateOtherDetailsField() {
      const detailsField = document.getElementById("other-details-field");
      const detailsInput = document.getElementById("other-details");
      const showDetails = document.getElementById("category").value === "Others";
      detailsField.hidden = !showDetails;
      detailsInput.required = showDetails;
      document.querySelector('label[for="other-details"]').textContent = currentType === "income" ? "Specify income" : "Specify expense";
    }

    function renderChart(expenses) {
      const svg = document.getElementById("spending-chart");
      const legend = document.getElementById("chart-legend");
      const totals = {};
      expenses.forEach(item => { totals[item.category] = (totals[item.category] || 0) + item.amount; });
      const categories = Object.entries(totals).sort((a, b) => b[1] - a[1]);
      const total = expenses.reduce((sum, item) => sum + item.amount, 0);
      document.getElementById("chart-total").textContent = formatMoney(total).replace(/\.00$/, "");

      const radius = 78;
      const circumference = 2 * Math.PI * radius;
      let offset = 0;
      svg.innerHTML = `<circle class="chart-track" cx="110" cy="110" r="${radius}"></circle>`;
      if (total > 0) {
        categories.forEach(([name, value]) => {
          const length = (value / total) * circumference;
          const segment = document.createElementNS("http://www.w3.org/2000/svg", "circle");
          segment.setAttribute("class", "chart-segment");
          segment.setAttribute("cx", "110");
          segment.setAttribute("cy", "110");
          segment.setAttribute("r", String(radius));
          segment.setAttribute("stroke", palette[name] || palette.Other);
          segment.setAttribute("stroke-dasharray", `${length} ${circumference - length}`);
          segment.setAttribute("stroke-dashoffset", String(-offset));
          svg.appendChild(segment);
          offset += length;
        });
      }

      legend.innerHTML = categories.length
        ? categories.map(([name, value]) => `<div class="legend-row"><span class="legend-dot" style="background:${palette[name] || palette.Other}"></span><span class="legend-name">${escapeHtml(name)}</span><span class="legend-value">${formatMoney(value)}</span></div>`).join("")
        : "";
    }

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    }

    function renderTransactionRows(records, emptyMessage) {
      if (!records.length) return `<div class="empty-state">${emptyMessage}</div>`;
      return records.map(item => {
        const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(item.date));
        const amount = `${item.type === "income" ? "+" : "−"}${formatMoney(item.amount)}`;
        return `<div class="transaction">
          <div class="transaction-icon" aria-hidden="true">${categoryIcons[item.category] || "·"}</div>
          <div class="transaction-main"><div class="transaction-name">${escapeHtml(item.description)}</div><div class="transaction-meta">${escapeHtml(item.category)}${item.details ? ` · ${escapeHtml(item.details)}` : ""} · ${date}</div></div>
          <div class="transaction-amount ${item.type === "income" ? "income" : ""}">${amount}</div>
          <button class="remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.description)}">×</button>
        </div>`;
      }).join("");
    }

    function renderTransactions() {
      const recent = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
      document.getElementById("transaction-list").innerHTML = renderTransactionRows(recent, "No transactions yet");
    }

    function renderExpenses() {
      const expenses = transactions
        .filter(item => item.type === "expense")
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      document.getElementById("expense-list").innerHTML = renderTransactionRows(expenses, "No expenses recorded yet");
    }

    function renderIncomeHistory() {
      const list = document.getElementById("income-list");
      const income = transactions
        .filter(item => item.type === "income")
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      if (!income.length) {
        list.innerHTML = '<div class="empty-state">No income recorded yet</div>';
        return;
      }
      list.innerHTML = income.map(item => {
        const date = new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date(item.date));
        return `<div class="income-row">
          <div class="income-row-main"><div class="income-row-name">${escapeHtml(item.description)}</div><div class="income-row-date">${item.details ? `${escapeHtml(item.details)} · ` : ""}${date}</div></div>
          <div class="income-row-amount">+${formatMoney(item.amount)}</div>
          <button class="income-remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.description)}">×</button>
        </div>`;
      }).join("");
    }

    function getStatisticsRange(period) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let start;
      let end;

      if (period === "weekly") {
        start = new Date(today);
        start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        end = new Date(start);
        end.setDate(end.getDate() + 7);
      } else if (period === "monthly") {
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        end = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      } else if (period === "yearly") {
        start = new Date(today.getFullYear(), 0, 1);
        end = new Date(today.getFullYear() + 1, 0, 1);
      } else {
        const startValue = statisticsStartInput.value;
        const endValue = statisticsEndInput.value;
        if (!startValue || !endValue || startValue > endValue) return null;
        const [startYear, startMonth, startDay] = startValue.split("-").map(Number);
        const [endYear, endMonth, endDay] = endValue.split("-").map(Number);
        start = new Date(startYear, startMonth - 1, startDay);
        end = new Date(endYear, endMonth - 1, endDay + 1);
      }

      const rangeEnd = new Date(end);
      rangeEnd.setDate(rangeEnd.getDate() - 1);
      const dateFormatter = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });
      let label;
      if (period === "monthly") {
        label = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(start);
      } else if (period === "yearly") {
        label = String(start.getFullYear());
      } else if (start.getTime() === rangeEnd.getTime()) {
        label = dateFormatter.format(start);
      } else {
        label = `${dateFormatter.format(start)} – ${dateFormatter.format(rangeEnd)}`;
      }
      return { start, end, label };
    }

    function renderStatistics() {
      const customRange = statisticsPeriodInput.value === "custom";
      document.getElementById("statistics-date-range").hidden = !customRange;
      statisticsStartInput.required = customRange;
      statisticsEndInput.required = customRange;

      const range = getStatisticsRange(statisticsPeriodInput.value);
      const rangeLabel = document.getElementById("statistics-range-label");
      const list = document.getElementById("statistics-list");
      const incomeTotal = document.getElementById("statistics-income");
      const expenseTotal = document.getElementById("statistics-expenses");
      const netTotal = document.getElementById("statistics-net");
      const count = document.getElementById("statistics-count");
      if (!range) {
        rangeLabel.textContent = "Choose a valid date range.";
        incomeTotal.textContent = formatMoney(0);
        expenseTotal.textContent = formatMoney(0);
        netTotal.textContent = formatMoney(0);
        count.textContent = "0";
        list.innerHTML = '<div class="empty-state">No transactions for this period</div>';
        return;
      }

      rangeLabel.textContent = range.label;
      const records = transactions
        .filter(item => {
          const date = new Date(item.date);
          return !Number.isNaN(date.getTime()) && date >= range.start && date < range.end;
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      const income = records.filter(item => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
      const expenses = records.filter(item => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
      incomeTotal.textContent = formatMoney(income);
      expenseTotal.textContent = formatMoney(expenses);
      netTotal.textContent = formatMoney(income - expenses);
      count.textContent = String(records.length);

      if (!records.length) {
        list.innerHTML = '<div class="empty-state">No transactions for this period</div>';
        return;
      }
      const fullDate = new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      list.innerHTML = records.map(item => {
        const amount = `${item.type === "income" ? "+" : "−"}${formatMoney(item.amount)}`;
        return `<div class="transaction">
          <div class="transaction-icon" aria-hidden="true">${categoryIcons[item.category] || "·"}</div>
          <div class="transaction-main"><div class="transaction-name">${escapeHtml(item.description)}</div><div class="transaction-meta">${escapeHtml(item.category)}${item.details ? ` · ${escapeHtml(item.details)}` : ""} · ${fullDate.format(new Date(item.date))}</div></div>
          <div class="transaction-amount ${item.type === "income" ? "income" : ""}">${amount}</div>
        </div>`;
      }).join("");
    }

    function renderProspectiveCategoryOptions() {
      const select = document.getElementById("prospective-category");
      select.innerHTML = categoryOptions.expense.map(name => `<option value="${name}">${name}</option>`).join("");
      updateProspectiveOtherField();
    }

    function updateProspectiveOtherField() {
      const showDetails = document.getElementById("prospective-category").value === "Others";
      document.getElementById("prospective-other-field").hidden = !showDetails;
      document.getElementById("prospective-other").required = showDetails;
    }

    function renderProspectives() {
      const list = document.getElementById("prospective-list");
      const total = prospectives.reduce((sum, item) => sum + item.amount, 0);
      document.getElementById("prospective-total").textContent = formatMoney(total);
      if (!prospectives.length) {
        list.innerHTML = '<div class="empty-state">No planned expenses yet</div>';
        return;
      }
      list.innerHTML = [...prospectives]
        .sort((a, b) => {
          if (!a.plannedDate) return 1;
          if (!b.plannedDate) return -1;
          return a.plannedDate.localeCompare(b.plannedDate);
        })
        .map(item => {
          const dateLabel = item.plannedDate
            ? `Planned for ${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${item.plannedDate}T12:00:00`))}`
            : "Wishlist";
          return `<div class="prospective-row">
            <div class="transaction-icon" aria-hidden="true">${categoryIcons[item.category] || "·"}</div>
            <div class="prospective-row-main">
              <div class="prospective-name">${escapeHtml(item.description)}</div>
              <div class="prospective-meta">${escapeHtml(item.category)}${item.details ? ` · ${escapeHtml(item.details)}` : ""} · ${dateLabel}</div>
            </div>
            <div class="prospective-amount">${formatMoney(item.amount)}</div>
            <div class="prospective-actions">
              <button type="button" data-action="spent" data-id="${escapeHtml(item.id)}">Mark as spent</button>
              <button class="prospective-remove" type="button" data-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.description)}">Remove</button>
            </div>
          </div>`;
        }).join("");
    }

    function render() {
      const monthly = currentMonthTransactions();
      const income = monthly.filter(item => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
      const expenses = monthly.filter(item => item.type === "expense");
      const spent = expenses.reduce((sum, item) => sum + item.amount, 0);
      const allBalance = transactions.reduce((sum, item) => sum + (item.type === "income" ? item.amount : -item.amount), 0);
      document.getElementById("balance-value").textContent = formatMoney(allBalance);
      document.getElementById("income-value").textContent = formatMoney(income);
      document.getElementById("spent-value").textContent = formatMoney(spent);
      document.getElementById("net-value").textContent = formatMoney(income - spent);
      document.getElementById("spent-note").textContent = `${expenses.length} expense${expenses.length === 1 ? "" : "s"} this month`;
      document.getElementById("transaction-count").textContent = `${monthly.length} transaction${monthly.length === 1 ? "" : "s"} this month`;
      renderChart(expenses);
      renderTransactions();
      renderExpenses();
      renderIncomeHistory();
      renderStatistics();
      renderProspectives();
    }

    document.querySelectorAll(".type-option").forEach(button => {
      button.addEventListener("click", () => {
        currentType = button.dataset.type;
        document.querySelectorAll(".type-option").forEach(option => {
          const active = option === button;
          option.classList.toggle("active", active);
          option.setAttribute("aria-pressed", String(active));
        });
        const descriptionField = document.getElementById("description-field");
        const descriptionInput = document.getElementById("description");
        descriptionField.hidden = currentType === "income";
        descriptionInput.required = currentType === "expense";
        descriptionInput.disabled = currentType === "income";
        renderCategoryOptions();
        document.getElementById("date-label").textContent = currentType === "income" ? "Date received" : "Date";
      });
    });

    document.getElementById("category").addEventListener("change", updateOtherDetailsField);

    document.querySelector(".history-tabs").addEventListener("click", event => {
      const tab = event.target.closest('[role="tab"]');
      if (!tab) return;
      document.querySelectorAll(".history-tab").forEach(item => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      document.querySelectorAll('[role="tabpanel"]').forEach(panel => {
        panel.hidden = panel.id !== tab.getAttribute("aria-controls");
      });
    });

    statisticsPeriodInput.addEventListener("change", renderStatistics);
    statisticsStartInput.addEventListener("change", renderStatistics);
    statisticsEndInput.addEventListener("change", renderStatistics);

    document.getElementById("prospective-category").addEventListener("change", updateProspectiveOtherField);

    document.getElementById("prospective-form").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const amount = Number(data.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) return;
      const prospective = {
        id: (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        description: String(data.get("description")).trim(),
        amount,
        category: String(data.get("category")),
        details: data.get("category") === "Others" ? String(data.get("details")).trim() : "",
        plannedDate: String(data.get("plannedDate") || "")
      };
      try {
        reportWriteFailure(
          prospectiveCollection.doc(prospective.id).set(prospective),
          "Could not save the planned expense"
        );
        form.reset();
        updateProspectiveOtherField();
      } catch (error) {
        console.error("Could not save planned expense to Firestore:", error);
        window.alert(`Could not save the planned expense: ${error.message}`);
      }
    });

    document.getElementById("prospective-list").addEventListener("click", async event => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const prospective = prospectives.find(item => item.id === button.dataset.id);
      if (!prospective) return;
      if (button.dataset.action === "spent") {
        const transaction = {
          id: (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          description: prospective.description,
          amount: prospective.amount,
          category: prospective.category,
          details: prospective.details || "",
          type: "expense",
          date: new Date().toISOString()
        };
        try {
          const batch = firestore.batch();
          batch.set(transactionCollection.doc(transaction.id), transaction);
          batch.delete(prospectiveCollection.doc(prospective.id));
          reportWriteFailure(batch.commit(), "Could not mark the planned expense as spent");
        } catch (error) {
          console.error("Could not mark planned expense as spent:", error);
          window.alert(`Could not mark the planned expense as spent: ${error.message}`);
        }
      } else {
        try {
          reportWriteFailure(
            prospectiveCollection.doc(prospective.id).delete(),
            "Could not remove the planned expense"
          );
        } catch (error) {
          console.error("Could not remove planned expense:", error);
          window.alert(`Could not remove the planned expense: ${error.message}`);
        }
      }
    });

    document.getElementById("transaction-form").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const amount = Number(data.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) return;
      const receivedDate = String(data.get("date"));
      const transactionDate = new Date(`${receivedDate}T12:00:00`);
      if (Number.isNaN(transactionDate.getTime())) return;
      const category = String(data.get("category"));
      const details = category === "Others" ? String(data.get("otherDetails")).trim() : "";
      const transaction = {
        id: (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        description: currentType === "income" ? category : String(data.get("description")).trim(),
        amount,
        category,
        details,
        type: currentType,
        date: transactionDate.toISOString()
      };
      try {
        reportWriteFailure(
          transactionCollection.doc(transaction.id).set(transaction),
          "Could not save the transaction"
        );
        form.reset();
      } catch (error) {
        console.error("Could not save transaction to Firestore:", error);
        window.alert(`Could not save the transaction: ${error.message}`);
      }
    });

    async function removeTransaction(event) {
      const button = event.target.closest(".remove-button");
      if (!button) return;
      try {
        reportWriteFailure(
          transactionCollection.doc(button.dataset.id).delete(),
          "Could not remove the transaction"
        );
      } catch (error) {
        console.error("Could not remove transaction from Firestore:", error);
        window.alert(`Could not remove the transaction: ${error.message}`);
      }
    }

    document.getElementById("transaction-list").addEventListener("click", removeTransaction);
    document.getElementById("expense-list").addEventListener("click", removeTransaction);

    document.getElementById("income-list").addEventListener("click", async event => {
      const button = event.target.closest(".income-remove-button");
      if (!button) return;
      try {
        reportWriteFailure(
          transactionCollection.doc(button.dataset.id).delete(),
          "Could not remove the income record"
        );
      } catch (error) {
        console.error("Could not remove income from Firestore:", error);
        window.alert(`Could not remove the income record: ${error.message}`);
      }
    });

    document.getElementById("auth-form").addEventListener("submit", async event => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      const email = document.getElementById("auth-email").value.trim();
      const password = document.getElementById("auth-password").value;
      authMessage.textContent = "Signing in…";
      try {
        await firebaseAuth.signInWithEmailAndPassword(email, password);
      } catch (error) {
        showAuthError(error);
      }
    });

    document.getElementById("create-account-button").addEventListener("click", async () => {
      const form = document.getElementById("auth-form");
      if (!form.reportValidity()) return;
      const email = document.getElementById("auth-email").value.trim();
      const password = document.getElementById("auth-password").value;
      authMessage.textContent = "Creating account…";
      try {
        await firebaseAuth.createUserWithEmailAndPassword(email, password);
      } catch (error) {
        showAuthError(error);
      }
    });

    document.getElementById("sign-out-button").addEventListener("click", async () => {
      try {
        await firebaseAuth.signOut();
      } catch (error) {
        console.error("Could not sign out:", error);
        window.alert(`Could not sign out: ${error.message}`);
      }
    });

    renderCategoryOptions();
    renderProspectiveCategoryOptions();
    firestore.enablePersistence({ synchronizeTabs: true }).then(() => {
      offlinePersistenceEnabled = true;
      updateSyncStatus();
    }).catch(error => {
      console.error("Could not enable Firestore offline storage:", error);
      updateSyncStatus();
    }).then(() => {
      firebaseAuth.onAuthStateChanged(user => {
        const version = ++authLoadVersion;
        stopDataListeners();
        transactionsFromCache = true;
        prospectivesFromCache = true;
        transactionHasPendingWrites = false;
        prospectiveHasPendingWrites = false;
        transactionSyncError = false;
        prospectiveSyncError = false;
        if (!user) {
          transactions = [];
          prospectives = [];
          transactionCollection = null;
          prospectiveCollection = null;
          appContent.hidden = true;
          authPanel.hidden = false;
          authMessage.textContent = "";
          return;
        }
        authPanel.hidden = false;
        appContent.hidden = true;
        authMessage.textContent = "Loading your finances…";
        initializeUserData(user, version).catch(error => {
          if (version !== authLoadVersion) return;
          console.error("Could not load Firestore data:", error);
          authMessage.textContent = `Unable to load your finances: ${error.message}`;
        });
      });
    });
