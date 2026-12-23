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
      Gasoline: "#6f9e75",
      Motorcycle: "#ce8b82",
      Food: "#e7a26f",
      Haircut: "#c56f86",
      "Self-Expenses": "#7e9f70",
      Grocery: "#d69a3a",
      Mom: "#9275a8",
      Dad: "#55a0a5",
      Bunso: "#6e91aa",
      Reese: "#b56b67",
      Others: "#a69ab8",
      Salary: "#537c60",
      Freelance: "#9eb9c4"
    };
    const categoryIcons = {
      Electricity: "ϟ", Water: "◒", Internet: "⌁", Gasoline: "↗", Motorcycle: "◉",
      Food: "◒", Haircut: "✂", "Self-Expenses": "◈", Grocery: "▦",
      Mom: "♡", Dad: "◇", Bunso: "☆", Reese: "✦", Others: "·",
      Salary: "↙", Freelance: "✳"
    };
    const categoryOptions = {
      expense: ["Electricity", "Water", "Internet", "Gasoline", "Motorcycle", "Food", "Haircut", "Self-Expenses", "Grocery", "Mom", "Dad", "Bunso", "Reese", "Others"],
      income: ["Salary", "Freelance", "Others"]
    };
    const legacyTransactionsStorageKey = "penny-transactions-v1";
    const legacyProspectivesStorageKey = "penny-prospectives-v1";
    let transactions = [];
    let prospectives = [];
    let workouts = [];
    let workdays = [];
    let healthLogs = [];
    let dailyCalorieTarget = null;
    let dailyMacroTargets = { protein: null, carbohydrates: null, fat: null };
    let transactionCollection = null;
    let prospectiveCollection = null;
    let workoutCollection = null;
    let workdayCollection = null;
    let healthLogCollection = null;
    let healthSettingsCollection = null;
    let transactionUnsubscribe = null;
    let prospectiveUnsubscribe = null;
    let workoutUnsubscribe = null;
    let workdayUnsubscribe = null;
    let healthLogUnsubscribe = null;
    let healthSettingsUnsubscribe = null;
    let authLoadVersion = 0;
    let transactionsFromCache = true;
    let prospectivesFromCache = true;
    let transactionHasPendingWrites = false;
    let prospectiveHasPendingWrites = false;
    let transactionSyncError = false;
    let prospectiveSyncError = false;
    let workoutSyncError = false;
    let workdaySyncError = false;
    let healthLogSyncError = false;
    let healthSettingsSyncError = false;
    let workoutsFromCache = true;
    let workdaysFromCache = true;
    let workoutHasPendingWrites = false;
    let workdayHasPendingWrites = false;
    let healthLogHasPendingWrites = false;
    let healthLogsFromCache = true;
    let healthSettingsHasPendingWrites = false;
    let healthSettingsFromCache = true;

    let currentType = "expense";
    let editingTransactionId = null;
    let inlineEditingExpenseId = null;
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
    document.getElementById("workout-date").value = localDateValue(new Date());
    document.getElementById("nutrition-date").value = localDateValue(new Date());
    document.getElementById("weight-date").value = localDateValue(new Date());
    document.getElementById("job-date").value = localDateValue(new Date());
    let selectedHealthDate = localDateValue(new Date());
    let healthCalendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let selectedWorkDate = localDateValue(new Date());
    let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let selectedWorkdayCutoff = "first";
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
      } else if (transactionSyncError || prospectiveSyncError || workoutSyncError || workdaySyncError || healthLogSyncError || healthSettingsSyncError) {
        syncStatus.textContent = "Sync error";
      } else if (!offlinePersistenceEnabled) {
        syncStatus.textContent = "Offline storage unavailable";
      } else if (transactionHasPendingWrites || prospectiveHasPendingWrites || workoutHasPendingWrites || workdayHasPendingWrites || healthLogHasPendingWrites || healthSettingsHasPendingWrites) {
        syncStatus.textContent = "Syncing changes…";
      } else if (transactionsFromCache || prospectivesFromCache || workoutsFromCache || workdaysFromCache || healthLogsFromCache || healthSettingsFromCache) {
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

    function normalizeDailyCalorieTarget(value) {
      if (value === undefined || value === null || value === "") return null;
      const target = Number(value);
      return Number.isFinite(target) && target > 0 ? target : null;
    }

    function normalizeDailyMacroTargets(value) {
      const targets = value && typeof value === "object" ? value : {};
      return {
        protein: normalizeMacroTarget(targets.protein),
        carbohydrates: normalizeMacroTarget(targets.carbohydrates),
        fat: normalizeMacroTarget(targets.fat)
      };
    }

    function normalizeMacroTarget(value) {
      if (value === undefined || value === null || value === "") return null;
      const target = Number(value);
      return Number.isFinite(target) && target >= 0 ? target : null;
    }

    function deleteHealthLogMetric(logId, metric) {
      if (metric !== "calories" && metric !== "weightKg") return;
      const record = healthLogs.find(item => (item.id || item.date) === logId);
      if (!record || !healthLogCollection) return;
      const otherMetric = metric === "calories" ? "weightKg" : "calories";
      const reference = healthLogCollection.doc(record.id || record.date);
      const action = metric === "calories" ? "calorie log" : "weight log";
      const hasOtherMetric = record[otherMetric] !== undefined
        && record[otherMetric] !== null
        && record[otherMetric] !== "";
      const write = hasOtherMetric
        ? reference.update({
          [metric]: firebase.firestore.FieldValue.delete(),
          updatedAt: new Date().toISOString()
        })
        : reference.delete();
      reportWriteFailure(write, `Could not delete the ${action}`);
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
      if (workoutUnsubscribe) workoutUnsubscribe();
      if (workdayUnsubscribe) workdayUnsubscribe();
      if (healthLogUnsubscribe) healthLogUnsubscribe();
      if (healthSettingsUnsubscribe) healthSettingsUnsubscribe();
      transactionUnsubscribe = null;
      prospectiveUnsubscribe = null;
      workoutUnsubscribe = null;
      workdayUnsubscribe = null;
      healthLogUnsubscribe = null;
      healthSettingsUnsubscribe = null;
    }

    async function initializeUserData(user, version) {
      updateSyncStatus();
      const userCollection = firestore.collection("users").doc(user.uid);
      transactionCollection = userCollection.collection("transactions");
      prospectiveCollection = userCollection.collection("prospectives");
      workoutCollection = userCollection.collection("workouts");
      workdayCollection = userCollection.collection("workdays");
      healthLogCollection = userCollection.collection("healthLogs");
      healthSettingsCollection = userCollection.collection("healthSettings");

      const [transactionSnapshot, prospectiveSnapshot, workoutSnapshot, workdaySnapshot, healthLogSnapshot, healthSettingsSnapshot] = await Promise.all([
        transactionCollection.get(),
        prospectiveCollection.get(),
        workoutCollection.get(),
        workdayCollection.get(),
        healthLogCollection.get(),
        healthSettingsCollection.doc("preferences").get()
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
      workouts = workoutSnapshot.docs.map(document => ({ ...document.data(), id: document.id }));
      workdays = workdaySnapshot.docs.map(document => ({ ...document.data(), id: document.id }));
      healthLogs = healthLogSnapshot.docs.map(document => ({ ...document.data(), id: document.id }));
      dailyCalorieTarget = healthSettingsSnapshot.exists
        ? normalizeDailyCalorieTarget(healthSettingsSnapshot.data().dailyCalorieTarget)
        : null;
      dailyMacroTargets = healthSettingsSnapshot.exists
        ? normalizeDailyMacroTargets(healthSettingsSnapshot.data().dailyMacroTargets)
        : { protein: null, carbohydrates: null, fat: null };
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
      workoutUnsubscribe = workoutCollection.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        workouts = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
        workoutsFromCache = snapshot.metadata.fromCache;
        workoutHasPendingWrites = snapshot.metadata.hasPendingWrites;
        workoutSyncError = false;
        updateSyncStatus();
        renderWorkouts();
      }, error => {
        console.error("Workout sync failed:", error);
        workoutSyncError = true;
        updateSyncStatus();
      });
      workdayUnsubscribe = workdayCollection.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        workdays = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
        workdaysFromCache = snapshot.metadata.fromCache;
        workdayHasPendingWrites = snapshot.metadata.hasPendingWrites;
        workdaySyncError = false;
        updateSyncStatus();
        renderWorkdays();
      }, error => {
        console.error("Workday sync failed:", error);
        workdaySyncError = true;
        updateSyncStatus();
      });
      healthLogUnsubscribe = healthLogCollection.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        healthLogs = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
        healthLogsFromCache = snapshot.metadata.fromCache;
        healthLogHasPendingWrites = snapshot.metadata.hasPendingWrites;
        healthLogSyncError = false;
        updateSyncStatus();
        renderHealthTrackers();
        renderWorkouts();
      }, error => {
        console.error("Health log sync failed:", error);
        healthLogSyncError = true;
        updateSyncStatus();
      });
      healthSettingsUnsubscribe = healthSettingsCollection.doc("preferences").onSnapshot({ includeMetadataChanges: true }, snapshot => {
        dailyCalorieTarget = snapshot.exists
          ? normalizeDailyCalorieTarget(snapshot.data().dailyCalorieTarget)
          : null;
        dailyMacroTargets = snapshot.exists
          ? normalizeDailyMacroTargets(snapshot.data().dailyMacroTargets)
          : { protein: null, carbohydrates: null, fat: null };
        healthSettingsFromCache = snapshot.metadata.fromCache;
        healthSettingsHasPendingWrites = snapshot.metadata.hasPendingWrites;
        healthSettingsSyncError = false;
        updateSyncStatus();
        renderHealthTrackers();
      }, error => {
        console.error("Health settings sync failed:", error);
        healthSettingsSyncError = true;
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
          segment.setAttribute("stroke", palette[name] || palette.Others);
          segment.setAttribute("stroke-dasharray", `${length} ${circumference - length}`);
          segment.setAttribute("stroke-dashoffset", String(-offset));
          svg.appendChild(segment);
          offset += length;
        });
      }

      legend.innerHTML = categories.length
        ? categories.map(([name, value]) => `<div class="legend-row"><span class="legend-dot" style="background:${palette[name] || palette.Others}"></span><span class="legend-name">${escapeHtml(name)}</span><span class="legend-value">${formatMoney(value)}</span></div>`).join("")
        : "";
    }

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    }

    function transactionInputTime(item) {
      const createdTime = item && item.createdAt ? new Date(item.createdAt).getTime() : Number.NaN;
      if (Number.isFinite(createdTime)) return createdTime;
      const dateTime = item && item.date ? new Date(item.date).getTime() : Number.NaN;
      return Number.isFinite(dateTime) ? dateTime : 0;
    }

    function newestTransactionsFirst(a, b) {
      return transactionInputTime(b) - transactionInputTime(a);
    }

    function renderTransactionRows(records, emptyMessage) {
      if (!records.length) return `<div class="empty-state">${emptyMessage}</div>`;
      return records.map(item => {
        const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(item.date));
        const amount = `${item.type === "income" ? "+" : "−"}${formatMoney(item.amount)}`;
        return `<div class="transaction">
          <div class="transaction-icon" style="background:${palette[item.category] || palette.Others}" aria-hidden="true"></div>
          <div class="transaction-main"><div class="transaction-name">${escapeHtml(item.description)}</div><div class="transaction-meta">${escapeHtml(item.category)}${item.details ? ` · ${escapeHtml(item.details)}` : ""} · ${date}</div></div>
          <div class="transaction-amount ${item.type === "income" ? "income" : ""}">${amount}</div>
          <div class="transaction-actions">
            ${item.type === "expense" ? `<button class="edit-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.description)}">Edit</button>` : ""}
            <button class="remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.description)}">×</button>
          </div>
        </div>`;
      }).join("");
    }

    function renderExpenses() {
      const searchInput = document.getElementById("expense-search");
      const monthSelect = document.getElementById("expense-month");
      const sortSelect = document.getElementById("expense-sort");
      const query = searchInput ? searchInput.value.trim().toLowerCase() : "";
      const selectedMonth = monthSelect ? monthSelect.value : "all";
      const sortMode = sortSelect ? sortSelect.value : "newest";
      const allExpenses = transactions.filter(item => item.type === "expense");
      const availableMonths = [...new Set(allExpenses.map(item => localDateValue(new Date(item.date)).slice(0, 7)))]
        .sort((a, b) => b.localeCompare(a));
      if (monthSelect) {
        const validSelection = selectedMonth === "all" || availableMonths.includes(selectedMonth);
        monthSelect.innerHTML = '<option value="all">All months</option>' + availableMonths.map(month => {
          const [year, monthNumber] = month.split("-").map(Number);
          const label = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" })
            .format(new Date(year, monthNumber - 1, 1));
          return `<option value="${month}">${escapeHtml(label)}</option>`;
        }).join("");
        monthSelect.value = validSelection ? selectedMonth : "all";
      }
      const activeMonth = monthSelect ? monthSelect.value : "all";
      let expenses = allExpenses;
      if (query) {
        expenses = expenses.filter(item => [
          item.description,
          item.category,
          item.details
        ].some(value => String(value || "").toLowerCase().includes(query)));
      }
      if (activeMonth !== "all") {
        expenses = expenses.filter(item => localDateValue(new Date(item.date)).slice(0, 7) === activeMonth);
      }
      expenses = [...expenses].sort((a, b) => {
        if (sortMode === "oldest") return transactionInputTime(a) - transactionInputTime(b);
        if (sortMode === "amount-high") return Number(b.amount) - Number(a.amount);
        if (sortMode === "amount-low") return Number(a.amount) - Number(b.amount);
        if (sortMode === "name") return String(a.description || "").localeCompare(String(b.description || ""), undefined, { sensitivity: "base" });
        return newestTransactionsFirst(a, b);
      });
      const isFiltered = Boolean(query) || activeMonth !== "all";
      const visibleExpenses = isFiltered ? expenses : expenses.slice(0, 10);
      document.getElementById("expense-count").textContent = isFiltered
        ? `${expenses.length} matching expense${expenses.length === 1 ? "" : "s"}`
        : `Showing ${visibleExpenses.length} of ${expenses.length} expense${expenses.length === 1 ? "" : "s"}`;
      if (!expenses.length) {
        document.getElementById("expense-list").innerHTML = query
          ? '<div class="empty-state">No matching expenses found</div>'
          : activeMonth !== "all"
            ? '<div class="empty-state">No expenses recorded for this month</div>'
            : '<div class="empty-state">No expenses recorded yet</div>';
        return;
      }
      document.getElementById("expense-list").innerHTML = visibleExpenses.map(item => {
        if (inlineEditingExpenseId === item.id) {
          const dateValue = localDateValue(new Date(item.date));
          const categoryOptionsMarkup = categoryOptions.expense.map(category =>
            `<option value="${escapeHtml(category)}"${item.category === category ? " selected" : ""}>${escapeHtml(category)}</option>`
          ).join("");
          return `<form class="expense-edit-row" data-id="${escapeHtml(item.id)}">
            <div class="expense-edit-grid">
              <div class="field"><label>Name</label><input name="description" maxlength="40" value="${escapeHtml(item.description)}" required></div>
              <div class="field"><label>Amount</label><input name="amount" type="number" min="0.01" step="0.01" value="${escapeHtml(item.amount)}" required></div>
              <div class="field"><label>Category</label><select name="category">${categoryOptionsMarkup}</select></div>
              <div class="field"><label>Specify expense</label><input name="details" maxlength="40" value="${escapeHtml(item.details || "")}" ${item.category === "Others" ? "" : "disabled"}></div>
              <div class="field"><label>Date</label><input name="date" type="date" value="${dateValue}" max="${localDateValue(new Date())}" required></div>
            </div>
            <div class="expense-edit-actions">
              <button class="expense-save-button" type="submit">Save</button>
              <button class="expense-cancel-button" type="button" data-action="cancel">Cancel</button>
            </div>
          </form>`;
        }
        const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(item.date));
        const amount = `−${formatMoney(item.amount)}`;
        return `<div class="transaction">
          <div class="transaction-icon" style="background:${palette[item.category] || palette.Others}" aria-hidden="true"></div>
          <div class="transaction-main"><div class="transaction-name">${escapeHtml(item.description)}</div><div class="transaction-meta">${escapeHtml(item.category)}${item.details ? ` · ${escapeHtml(item.details)}` : ""} · ${date}</div></div>
          <div class="transaction-amount">${amount}</div>
          <div class="transaction-actions">
            <button class="edit-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.description)}">Edit</button>
            <button class="remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.description)}">×</button>
          </div>
        </div>`;
      }).join("");
    }

    function renderIncomeHistory() {
      const list = document.getElementById("income-list");
      const income = transactions
        .filter(item => item.type === "income")
        .sort(newestTransactionsFirst);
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
          <div class="transaction-icon" style="background:${palette[item.category] || palette.Others}" aria-hidden="true"></div>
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
            <div class="transaction-icon" style="background:${palette[item.category] || palette.Others}" aria-hidden="true"></div>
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

    function recordId() {
      return (globalThis.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    function formatTrackerDate(value) {
      const date = new Date(`${value}T12:00:00`);
      return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(date);
    }

    function renderHealthCalendar() {
      const year = healthCalendarMonth.getFullYear();
      const month = healthCalendarMonth.getMonth();
      const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(healthCalendarMonth);
      document.getElementById("health-calendar-month").textContent = monthLabel;
      const firstWeekday = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const today = localDateValue(new Date());
      const workoutsByDate = new Map();
      workouts.forEach(item => {
        const dayWorkouts = workoutsByDate.get(item.date) || [];
        dayWorkouts.push(item);
        workoutsByDate.set(item.date, dayWorkouts);
      });

      const calendar = document.getElementById("workout-calendar");
      const cells = Array.from({ length: firstWeekday }, () => '<span class="calendar-day-empty" role="presentation"></span>');
      for (let day = 1; day <= daysInMonth; day += 1) {
        const dateValue = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const dayWorkouts = workoutsByDate.get(dateValue) || [];
        const completed = dayWorkouts.filter(item => item.status === "completed");
        const planned = dayWorkouts.filter(item => item.status !== "completed");
        const isSelected = dateValue === selectedHealthDate;
        const labelParts = [formatTrackerDate(dateValue)];
        if (dayWorkouts.length) {
          dayWorkouts.forEach(item => {
            const name = item.exercise || "Workout";
            labelParts.push(`${item.status === "completed" ? "" : "Planned: "}${name}`);
          });
        } else {
          labelParts.push("no workouts");
        }
        const workoutNames = dayWorkouts.map(item => `<span class="health-calendar-workout${item.status === "completed" ? " is-completed" : " is-planned"}">${item.status === "completed" ? "" : "Planned: "}${escapeHtml(item.exercise || "Workout")}</span>`).join("");
        cells.push(`<button type="button" class="calendar-day health-calendar-day${dateValue === today ? " is-today" : ""}${isSelected ? " is-selected" : ""}${completed.length ? " has-completed" : ""}${planned.length ? " has-planned" : ""}" data-date="${dateValue}" role="gridcell" aria-label="${escapeHtml(labelParts.join(", "))}" aria-pressed="${isSelected}">
          <span class="calendar-day-number">${day}</span>
          ${workoutNames ? `<span class="calendar-day-shift">${workoutNames}</span>` : ""}
        </button>`);
      }
      calendar.innerHTML = cells.join("");
    }

    function renderCalorieWeek() {
      const selectedDateValue = document.getElementById("nutrition-date").value;
      if (!selectedDateValue) return;
      const selectedDate = new Date(`${selectedDateValue}T12:00:00`);
      const weekStart = new Date(selectedDate);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weekLabel = [];
      const valueFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
      for (let offset = 0; offset < 7; offset += 1) {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + offset);
        const dateValue = localDateValue(date);
        const record = healthLogs.find(item => item.date === dateValue);
        const hasCalories = record && record.calories !== undefined && record.calories !== null && record.calories !== ""
          && Number.isFinite(Number(record.calories));
        weekLabel.push({ date, dateValue, calories: hasCalories ? Number(record.calories) : null });
      }

      const endDate = new Date(weekStart);
      endDate.setDate(weekStart.getDate() + 6);
      document.getElementById("calorie-week-range").textContent =
        `${formatTrackerDate(localDateValue(weekStart))} – ${formatTrackerDate(localDateValue(endDate))}`;
      const maxCalories = Math.max(
        dailyCalorieTarget || 0,
        ...weekLabel.map(item => item.calories || 0),
        1
      );
      const scale = maxCalories * 1.1;
      const targetLine = dailyCalorieTarget
        ? Math.min(100, (dailyCalorieTarget / scale) * 100)
        : null;
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      document.getElementById("calorie-week-chart").innerHTML = weekLabel.map((item, index) => {
        const calories = item.calories;
        const barHeight = calories === null || calories === 0 ? 0 : Math.max(2, (calories / scale) * 100);
        const valueLabel = calories === null ? "—" : valueFormat.format(calories);
        const ariaLabel = `${formatTrackerDate(localDateValue(item.date))}: ${calories === null ? "no calorie intake logged" : `${valueFormat.format(calories)} calories`}`;
        return `<button type="button" class="calorie-week-day${item.dateValue === selectedDateValue ? " is-selected" : ""}" data-date="${item.dateValue}" aria-label="${escapeHtml(ariaLabel)}" aria-pressed="${item.dateValue === selectedDateValue}">
          <span class="calorie-week-value">${valueLabel}</span>
          <span class="calorie-week-bar-track">
            ${targetLine === null ? "" : `<span class="calorie-week-target-line" style="bottom:${targetLine}%"></span>`}
            <span class="calorie-week-bar" style="height:${barHeight}%"></span>
          </span>
          <span class="calorie-week-day-name">${dayNames[index]}</span>
          <span class="calorie-week-day-date">${item.date.getDate()}</span>
        </button>`;
      }).join("");
    }

    function renderHealthTrackers() {
      const nutritionDate = document.getElementById("nutrition-date").value;
      const nutritionRecord = healthLogs.find(item => item.date === nutritionDate);
      const calories = nutritionRecord && nutritionRecord.calories !== undefined && nutritionRecord.calories !== null
        && nutritionRecord.calories !== "" && Number.isFinite(Number(nutritionRecord.calories))
        ? Number(nutritionRecord.calories)
        : null;
      const calorieFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
      document.getElementById("nutrition-date-label").textContent =
        nutritionDate ? formatTrackerDate(nutritionDate) : "selected day";
      document.getElementById("nutrition-total").textContent =
        calories === null ? "No calories logged" : `${calorieFormat.format(calories)} kcal`;
      document.getElementById("calorie-target-value").textContent =
        dailyCalorieTarget === null ? "Not set" : `${calorieFormat.format(dailyCalorieTarget)} kcal`;
      const macroFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
      document.getElementById("protein-target-value").textContent =
        dailyMacroTargets.protein === null ? "Not set" : `${macroFormat.format(dailyMacroTargets.protein)} g`;
      document.getElementById("carbohydrate-target-value").textContent =
        dailyMacroTargets.carbohydrates === null ? "Not set" : `${macroFormat.format(dailyMacroTargets.carbohydrates)} g`;
      document.getElementById("fat-target-value").textContent =
        dailyMacroTargets.fat === null ? "Not set" : `${macroFormat.format(dailyMacroTargets.fat)} g`;
      const calorieTargetInput = document.getElementById("calorie-target-input");
      if (document.activeElement !== calorieTargetInput) {
        calorieTargetInput.value = dailyCalorieTarget === null ? "" : String(dailyCalorieTarget);
      }
      const macroTargetInputs = {
        protein: document.getElementById("protein-target-input"),
        carbohydrates: document.getElementById("carbohydrate-target-input"),
        fat: document.getElementById("fat-target-input")
      };
      Object.entries(macroTargetInputs).forEach(([macro, input]) => {
        if (document.activeElement !== input) {
          input.value = dailyMacroTargets[macro] === null ? "" : String(dailyMacroTargets[macro]);
        }
      });
      const progressTrack = document.querySelector(".calorie-progress-track");
      const progressBar = document.getElementById("calorie-progress-bar");
      const progressLabel = document.getElementById("calorie-progress-label");
      const progress = dailyCalorieTarget && calories !== null ? (calories / dailyCalorieTarget) * 100 : 0;
      progressBar.style.width = `${Math.min(progress, 100)}%`;
      progressTrack.setAttribute("aria-valuenow", String(Math.round(Math.min(progress, 100))));
      progressTrack.setAttribute("aria-valuetext", dailyCalorieTarget && calories !== null
        ? `${calorieFormat.format(calories)} of ${calorieFormat.format(dailyCalorieTarget)} kcal`
        : "Daily target progress unavailable");
      progressLabel.textContent = dailyCalorieTarget === null
        ? "Set a daily target to track your intake."
        : calories === null
          ? "No calories logged for this day yet."
          : `${calorieFormat.format(calories)} of ${calorieFormat.format(dailyCalorieTarget)} kcal · ${Math.round(progress)}% of target`;
      renderCalorieWeek();
      const caloriesInput = document.getElementById("nutrition-calories");
      if (document.activeElement !== caloriesInput) {
        caloriesInput.value = calories === null ? "" : String(calories);
      }
      const calorieRecords = healthLogs
        .filter(item => item.date && item.calories !== undefined && item.calories !== null
          && item.calories !== "" && Number.isFinite(Number(item.calories)))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const calorieLogList = document.getElementById("calorie-log-list");
      calorieLogList.innerHTML = calorieRecords.length
        ? calorieRecords.map(item => `<div class="health-log-row">
            <span>${escapeHtml(formatTrackerDate(item.date))}</span>
            <strong>${calorieFormat.format(Number(item.calories))} kcal</strong>
            <button type="button" class="health-log-remove-button" data-log-id="${escapeHtml(item.id || item.date)}" data-metric="calories" aria-label="Delete calorie log for ${escapeHtml(formatTrackerDate(item.date))}">×</button>
          </div>`).join("")
        : '<div class="health-log-empty">No calorie logs yet.</div>';

      const weightDate = document.getElementById("weight-date").value;
      const weightRecord = healthLogs.find(item => item.date === weightDate);
      const weightInput = document.getElementById("weight-value");
      if (document.activeElement !== weightInput) {
        weightInput.value = weightRecord && Number.isFinite(Number(weightRecord.weightKg))
          ? String(weightRecord.weightKg)
          : "";
      }

      const weightRecords = healthLogs
        .filter(item => item.date && item.weightKg !== undefined && item.weightKg !== null
          && item.weightKg !== "" && Number.isFinite(Number(item.weightKg)))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const latestWeight = weightRecords[0];
      const currentWeightValue = document.getElementById("current-weight-value");
      const currentWeightNote = document.getElementById("current-weight-note");
      const weightFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
      if (!latestWeight) {
        currentWeightValue.textContent = "— kg";
        currentWeightNote.textContent = "No weight entries yet";
      } else {
        currentWeightValue.textContent = `${weightFormat.format(Number(latestWeight.weightKg))} kg`;
        const previousWeight = weightRecords[1];
        if (previousWeight) {
          const change = Number(latestWeight.weightKg) - Number(previousWeight.weightKg);
          const formattedChange = `${change > 0 ? "+" : ""}${weightFormat.format(change)} kg`;
          currentWeightNote.textContent = `Last logged ${formatTrackerDate(latestWeight.date)} · ${formattedChange} since previous`;
        } else {
          currentWeightNote.textContent = `Last logged ${formatTrackerDate(latestWeight.date)}`;
        }
      }

      const history = document.getElementById("weight-history");
      history.innerHTML = weightRecords.length
        ? `<div class="health-weight-history-title">All weight logs</div>${weightRecords.map(item =>
          `<div class="health-log-row">
            <span>${escapeHtml(formatTrackerDate(item.date))}</span>
            <strong>${weightFormat.format(Number(item.weightKg))} kg</strong>
            <button type="button" class="health-log-remove-button" data-log-id="${escapeHtml(item.id || item.date)}" data-metric="weightKg" aria-label="Delete weight log for ${escapeHtml(formatTrackerDate(item.date))}">×</button>
          </div>`
        ).join("")}`
        : '<div class="health-weight-history-empty">No weight logs yet.</div>';
      const weightChart = document.getElementById("weight-history-chart");
      if (!weightRecords.length) {
        weightChart.innerHTML = '<div class="weight-chart-empty">Log your weight to start a history chart.</div>';
      } else {
        const chronologicalRecords = weightRecords.slice().reverse();
        const maxWeight = Math.max(1, ...chronologicalRecords.map(item => Number(item.weightKg)));
        const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
        weightChart.innerHTML = chronologicalRecords.map(item => {
          const weight = Number(item.weightKg);
          const date = new Date(`${item.date}T12:00:00`);
          const dateLabel = shortDateFormat.format(date);
          const valueLabel = `${weightFormat.format(weight)} kg`;
          const barHeight = Math.max(0, (weight / maxWeight) * 100);
          const ariaLabel = `${formatTrackerDate(item.date)}: ${valueLabel}. Select weight date.`;
          return `<button type="button" class="weight-chart-entry${item.date === weightDate ? " is-selected" : ""}" data-date="${escapeHtml(item.date)}" aria-label="${escapeHtml(ariaLabel)}" aria-pressed="${item.date === weightDate}">
            <span class="weight-chart-value">${weightFormat.format(weight)}</span>
            <span class="weight-chart-bar-track"><span class="weight-chart-bar-fill" style="height:${barHeight}%"></span></span>
            <span class="weight-chart-date">${escapeHtml(dateLabel)}</span>
          </button>`;
        }).join("");
      }
    }

    function updateWorkoutFields() {
      const type = document.getElementById("workout-exercise").value;
      const cardio = type === "cardio";
      const sports = type === "sports";
      const hybrid = type === "hybrid";
      const showReps = !cardio && !sports;
      const showLoad = type === "weightlift" || hybrid;
      const showDistance = cardio || hybrid;
      const nameField = document.getElementById("workout-exercise-name-field");
      const cardioField = document.getElementById("workout-cardio-activity-field");
      const exerciseName = document.getElementById("workout-exercise-name");
      const cardioActivity = document.getElementById("workout-cardio-activity");
      nameField.hidden = cardio;
      cardioField.hidden = !cardio;
      exerciseName.disabled = cardio;
      exerciseName.required = !cardio;
      cardioActivity.disabled = !cardio;
      cardioActivity.required = cardio;

      document.getElementById("workout-reps-fields").hidden = !showReps;
      ["workout-sets", "workout-reps"].forEach(id => {
        const input = document.getElementById(id);
        input.disabled = !showReps;
        input.required = showReps;
      });

      const loadField = document.getElementById("workout-weight-field");
      const loadInput = document.getElementById("workout-weight");
      loadField.hidden = !showLoad;
      loadInput.disabled = !showLoad;

      const distanceField = document.getElementById("workout-distance-field");
      const distanceInput = document.getElementById("workout-distance");
      distanceField.hidden = !showDistance;
      distanceInput.disabled = !showDistance;
      distanceInput.required = cardio;
    }

    function renderWorkouts() {
      const list = document.getElementById("workout-list");
      const completed = workouts.filter(item => item.status === "completed");
      const totalReps = completed.reduce((sum, item) => {
        if (item.sets === undefined || item.sets === null || item.reps === undefined || item.reps === null) return sum;
        const sets = Number(item.sets);
        const reps = Number(item.reps);
        return Number.isFinite(sets) && Number.isFinite(reps) ? sum + (sets * reps) : sum;
      }, 0);
      document.getElementById("workout-summary").textContent =
        `${completed.length} completed workout${completed.length === 1 ? "" : "s"} · ${totalReps} total reps`;
      document.getElementById("workout-date").value = selectedHealthDate;
      document.getElementById("workout-list-heading").textContent = `Workouts · ${formatTrackerDate(selectedHealthDate)}`;
      renderHealthCalendar();
      const selectedWorkouts = workouts.filter(item => item.date === selectedHealthDate);
      if (!selectedWorkouts.length) {
        list.innerHTML = '<div class="empty-state">No workouts logged for this day yet</div>';
        return;
      }
      const loadFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
      const distanceFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
      const workoutTypeLabels = {
        calisthenics: "Calisthenics",
        weightlift: "WeightLift",
        cardio: "Cardio",
        sports: "Sports",
        hybrid: "Hybrid",
        crossfit: "Hybrid"
      };
      list.innerHTML = [...selectedWorkouts]
        .map(item => {
          const hasReps = item.sets !== undefined && item.sets !== null && item.reps !== undefined && item.reps !== null
            && Number.isFinite(Number(item.sets)) && Number.isFinite(Number(item.reps));
          const reps = hasReps ? Number(item.sets) * Number(item.reps) : 0;
          const status = item.status === "completed" ? "Completed" : "Planned";
          const load = item.weightKg !== undefined && item.weightKg !== null && item.weightKg !== "" && Number.isFinite(Number(item.weightKg))
            ? `${loadFormat.format(Number(item.weightKg))} kg`
            : "";
          const distance = item.distanceKm !== undefined && item.distanceKm !== null && item.distanceKm !== "" && Number.isFinite(Number(item.distanceKm))
            ? `${distanceFormat.format(Number(item.distanceKm))} km`
            : "";
          const details = [];
          if (hasReps) {
            details.push(`${Number(item.sets)} sets × ${Number(item.reps)} reps`);
            details.push(`${reps} total reps`);
          }
          if (load) details.push(load);
          if (distance) details.push(distance);
          const typeLabel = workoutTypeLabels[item.exerciseType];
          return `<div class="tracker-row">
            <div class="tracker-row-main">
              <div class="tracker-row-title">${escapeHtml(item.exercise || "Workout")}${typeLabel ? ` <span class="tracker-status is-workout-type">${typeLabel}</span>` : ""} <span class="tracker-status ${item.status === "completed" ? "is-complete" : ""}">${status}</span></div>
              <div class="tracker-row-meta">${details.length ? details.map(escapeHtml).join(" · ") : "Activity logged"}</div>
            </div>
            ${item.status === "planned" ? `<button class="tracker-action-button" type="button" data-action="complete" data-id="${escapeHtml(item.id)}">Complete</button>` : ""}
            <button class="tracker-remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove workout ${escapeHtml(item.exercise || "")}">×</button>
          </div>`;
        }).join("");
    }

    function formatShiftTime(value) {
      if (!value || !/^\d{2}:\d{2}$/.test(value)) return "";
      const [hour, minute] = value.split(":").map(Number);
      return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
        .format(new Date(2000, 0, 1, hour, minute));
    }

    function formatCompactShiftTime(value) {
      return formatShiftTime(value)
        .replace(":00", "")
        .replace(/\s/g, "")
        .replace("AM", "a")
        .replace("PM", "p");
    }

    function renderWorkdayCutoff() {
      const year = calendarMonth.getFullYear();
      const month = calendarMonth.getMonth();
      const monthValue = `${year}-${String(month + 1).padStart(2, "0")}`;
      const lastDay = new Date(year, month + 1, 0).getDate();
      const monthName = new Intl.DateTimeFormat(undefined, { month: "long" }).format(calendarMonth);
      document.getElementById("second-cutoff-range").textContent = `Days 16–${lastDay}`;
      document.getElementById("whole-month-range").textContent = `Days 1–${lastDay}`;

      const cutoffRanges = {
        first: { start: 1, end: 15, label: "1st cutoff" },
        second: { start: 16, end: lastDay, label: "2nd cutoff" },
        month: { start: 1, end: lastDay, label: "Whole month" }
      };
      const cutoff = cutoffRanges[selectedWorkdayCutoff];
      const total = workdays.reduce((sum, item) => {
        if (String(item.date).slice(0, 7) !== monthValue) return sum;
        const day = Number(String(item.date).slice(8, 10));
        if (day < cutoff.start || day > cutoff.end) return sum;
        const dayValue = item.status === "worked" || item.status === "undertime"
          ? 1
          : item.status === "half-day" ? 0.5 : 0;
        return sum + dayValue;
      }, 0);
      document.getElementById("cutoff-period-label").textContent =
        `${cutoff.label} · ${monthName} ${cutoff.start}–${cutoff.end}`;
      document.getElementById("cutoff-day-count").textContent =
        Number.isInteger(total) ? String(total) : total.toFixed(1);
      document.getElementById("cutoff-day-unit").textContent = total === 1 ? "workday" : "workdays";
      document.querySelectorAll(".workday-cutoff-option").forEach(button => {
        const active = button.dataset.cutoff === selectedWorkdayCutoff;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
    }

    function renderWorkdayCalendar() {
      renderWorkdayCutoff();
      const monthLabel = document.getElementById("calendar-month-label");
      const calendar = document.getElementById("work-calendar");
      const year = calendarMonth.getFullYear();
      const month = calendarMonth.getMonth();
      const monthValue = `${year}-${String(month + 1).padStart(2, "0")}`;
      const monthWorkdays = workdays.filter(item => String(item.date).slice(0, 7) === monthValue);
      const count = status => monthWorkdays.filter(item => item.status === status).length;
      const workedCount = count("worked");
      const scheduledCount = count("scheduled");
      const scheduledHalfDayCount = count("scheduled-half-day");
      const missedCount = count("missed");
      const dayOffCount = count("day-off");
      const halfDayCount = count("half-day");
      const undertimeCount = count("undertime");
      document.getElementById("job-summary").textContent = monthWorkdays.length
        ? [
          scheduledCount ? `${scheduledCount} scheduled` : "",
          scheduledHalfDayCount ? `${scheduledHalfDayCount} scheduled half day` : "",
          workedCount ? `${workedCount} worked` : "",
          halfDayCount ? `${halfDayCount} HalfDay` : "",
          undertimeCount ? `${undertimeCount} Undertime` : "",
          missedCount ? `${missedCount} missed` : "",
          dayOffCount ? `${dayOffCount} day off` : ""
        ].filter(Boolean).join(" · ")
        : "No workdays this month";
      monthLabel.textContent = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" })
        .format(calendarMonth);

      const firstWeekday = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
      const today = localDateValue(new Date());
      const statusLabels = {
        scheduled: "Scheduled",
        "scheduled-half-day": "Scheduled Half Day",
        worked: "Worked",
        "half-day": "HalfDay",
        undertime: "Undertime",
        missed: "Missed",
        "day-off": "Day off"
      };
      const monthRecords = new Map();
      monthWorkdays.forEach(item => {
        if (!monthRecords.has(item.date)) monthRecords.set(item.date, []);
        monthRecords.get(item.date).push(item);
      });

      calendar.innerHTML = Array.from({ length: cellCount }, (_, index) => {
        const day = index - firstWeekday + 1;
        if (day < 1 || day > daysInMonth) return '<span class="calendar-day-empty" role="presentation"></span>';
        const dateValue = `${monthValue}-${String(day).padStart(2, "0")}`;
        const records = monthRecords.get(dateValue) || [];
        const record = records[0];
        const status = record && statusLabels[record.status] ? record.status : "scheduled";
        const shift = record && status !== "day-off"
          ? `${formatCompactShiftTime(record.startTime)}–${formatCompactShiftTime(record.endTime)}`
          : "";
        const dateLabel = formatTrackerDate(dateValue);
        const recordLabel = record
          ? `${statusLabels[status]}${shift ? `, ${formatShiftTime(record.startTime)} to ${formatShiftTime(record.endTime)}` : ""}${records.length > 1 ? `, ${records.length} workdays` : ""}`
          : "No workday recorded";
        return `<button type="button" role="gridcell" class="calendar-day${dateValue === today ? " is-today" : ""}${dateValue === selectedWorkDate ? " is-selected" : ""}${record ? ` has-record status-${status}` : ""}" data-date="${dateValue}" aria-label="${escapeHtml(`${dateLabel}, ${recordLabel}`)}" aria-pressed="${dateValue === selectedWorkDate}">
          <span class="calendar-day-number">${day}</span>
          ${record ? `<span class="calendar-day-mark"></span><span class="calendar-day-shift">${escapeHtml(status === "day-off" ? "Day off" : shift || statusLabels[status])}</span>${records.length > 1 ? `<span class="calendar-day-more">+${records.length - 1}</span>` : ""}` : ""}
        </button>`;
      }).join("");
    }

    function renderWorkdays() {
      const list = document.getElementById("job-list");
      renderWorkdayCalendar();
      const visibleWorkdays = workdays
        .filter(item => String(item.date) === selectedWorkDate)
        .sort((a, b) => String(a.startTime || "").localeCompare(String(b.startTime || "")));
      document.getElementById("job-list-heading").textContent =
        `Workday · ${formatTrackerDate(selectedWorkDate)}`;
      if (!visibleWorkdays.length) {
        list.innerHTML = '<div class="empty-state">No workday recorded for this date</div>';
        return;
      }
      const statusLabels = {
        scheduled: "Scheduled",
        "scheduled-half-day": "Scheduled Half Day",
        worked: "Worked",
        "half-day": "HalfDay",
        undertime: "Undertime",
        missed: "Missed",
        "day-off": "Day off"
      };
      list.innerHTML = visibleWorkdays
        .map(item => {
          const status = statusLabels[item.status] ? item.status : "scheduled";
          const statusTone = {
            worked: "is-complete",
            "scheduled-half-day": "is-scheduled-half-day",
            "half-day": "is-half-day",
            undertime: "is-undertime"
          }[status] || "";
          const shift = status === "day-off"
            ? "No shift"
            : `${formatShiftTime(item.startTime)}–${formatShiftTime(item.endTime)}`;
          return `<div class="tracker-row">
            <div class="tracker-row-main">
              <div class="tracker-row-title">${formatTrackerDate(item.date)} <span class="tracker-status ${statusTone}">${statusLabels[status]}</span></div>
              <div class="tracker-row-meta">${shift}</div>
            </div>
            <div class="tracker-row-actions">
              ${status === "scheduled" ? `<button class="tracker-action-button" type="button" data-action="worked" data-id="${escapeHtml(item.id)}">Worked</button><button class="tracker-action-button" type="button" data-action="missed" data-id="${escapeHtml(item.id)}">Missed</button>` : ""}
              ${status === "scheduled-half-day" ? `<button class="tracker-action-button" type="button" data-action="half-day" data-id="${escapeHtml(item.id)}">HalfDay</button><button class="tracker-action-button" type="button" data-action="missed" data-id="${escapeHtml(item.id)}">Missed</button>` : ""}
              <button class="tracker-action-button" type="button" data-action="edit" data-id="${escapeHtml(item.id)}">Edit</button>
              <button class="tracker-remove-button" type="button" data-id="${escapeHtml(item.id)}" aria-label="Remove workday for ${escapeHtml(item.date)}">×</button>
            </div>
          </div>`;
        }).join("");
    }

    function updateJobFields() {
      const status = document.getElementById("job-status").value;
      const preset = document.getElementById("job-shift-preset").value;
      const dayOff = status === "day-off";
      const customShift = preset === "custom";
      const startInput = document.getElementById("job-start");
      const endInput = document.getElementById("job-end");
      document.getElementById("job-shift-field").hidden = dayOff;
      document.getElementById("custom-shift-fields").hidden = dayOff || !customShift;
      startInput.required = !dayOff && customShift;
      endInput.required = !dayOff && customShift;
      if (!dayOff && !customShift) {
        const [startTime, endTime] = preset.split("|");
        startInput.value = startTime;
        endInput.value = endTime;
      }
    }

    function resetJobForm(keepSelectedDate) {
      const form = document.getElementById("job-form");
      form.reset();
      document.getElementById("job-record-id").value = "";
      const dateValue = keepSelectedDate && selectedWorkDate ? selectedWorkDate : localDateValue(new Date());
      document.getElementById("job-date").value = dateValue;
      selectedWorkDate = dateValue;
      const selectedDate = new Date(`${dateValue}T12:00:00`);
      calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      document.getElementById("job-status").value = "scheduled";
      document.getElementById("job-form-heading").textContent = "Plan a workday";
      document.getElementById("job-save-button").textContent = "Save workday";
      document.getElementById("cancel-job-edit").hidden = true;
      document.getElementById("job-end").setCustomValidity("");
      updateJobFields();
      renderWorkdays();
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
      renderExpenses();
      renderIncomeHistory();
      renderStatistics();
      renderProspectives();
      renderHealthTrackers();
      renderWorkouts();
      renderWorkdays();
    }

    document.querySelectorAll(".type-option").forEach(button => {
      button.addEventListener("click", () => {
        if (editingTransactionId && button.dataset.type !== "expense") {
          resetTransactionForm();
        }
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

    const sectionSelect = document.getElementById("section-select");
    const sectionStorageKey = "yal360-app-section-v1";
    try {
      const savedSection = localStorage.getItem(sectionStorageKey);
      if (["finance", "work", "health"].includes(savedSection)) {
        sectionSelect.value = savedSection;
      }
    } catch (error) {
      console.error("Could not read the saved app section:", error);
    }

    function selectAppSection(section) {
      document.getElementById("finance-workspace").hidden = section !== "finance";
      document.getElementById("workouts-panel").hidden = section !== "health";
      document.getElementById("job-panel").hidden = section !== "work";
      appContent.dataset.theme = section;
    }

    sectionSelect.addEventListener("change", () => {
      selectAppSection(sectionSelect.value);
      try {
        localStorage.setItem(sectionStorageKey, sectionSelect.value);
      } catch (error) {
        console.error("Could not save the selected app section:", error);
      }
    });
    selectAppSection(sectionSelect.value);

    document.getElementById("calorie-target-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const target = Number(new FormData(form).get("target"));
      reportWriteFailure(
        healthSettingsCollection.doc("preferences").set({
          dailyCalorieTarget: target,
          updatedAt: new Date().toISOString()
        }, { merge: true }),
        "Could not save the daily calorie target"
      );
    });

    document.getElementById("macro-target-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const targets = {
        protein: Number(data.get("protein")),
        carbohydrates: Number(data.get("carbohydrates")),
        fat: Number(data.get("fat"))
      };
      reportWriteFailure(
        healthSettingsCollection.doc("preferences").set({
          dailyMacroTargets: targets,
          updatedAt: new Date().toISOString()
        }, { merge: true }),
        "Could not save daily macro targets"
      );
    });

    document.getElementById("nutrition-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const date = String(data.get("date"));
      const calories = Number(data.get("calories"));
      reportWriteFailure(
        healthLogCollection.doc(date).set({ date, calories, updatedAt: new Date().toISOString() }, { merge: true }),
        "Could not save calories"
      );
    });

    document.getElementById("weight-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const date = String(data.get("date"));
      const weightKg = Number(data.get("weightKg"));
      reportWriteFailure(
        healthLogCollection.doc(date).set({ date, weightKg, updatedAt: new Date().toISOString() }, { merge: true }),
        "Could not save weight"
      );
    });

    document.getElementById("nutrition-date").addEventListener("change", renderHealthTrackers);
    document.getElementById("calorie-week-chart").addEventListener("click", event => {
      const day = event.target.closest("[data-date]");
      if (!day) return;
      document.getElementById("nutrition-date").value = day.dataset.date;
      renderHealthTrackers();
    });
    const removeHealthLog = event => {
      const button = event.target.closest(".health-log-remove-button");
      if (!button) return;
      deleteHealthLogMetric(button.dataset.logId, button.dataset.metric);
    };
    document.getElementById("calorie-log-list").addEventListener("click", removeHealthLog);
    document.getElementById("weight-history").addEventListener("click", removeHealthLog);
    document.getElementById("weight-date").addEventListener("change", renderHealthTrackers);
    document.getElementById("weight-history-chart").addEventListener("click", event => {
      const entry = event.target.closest("[data-date]");
      if (!entry) return;
      document.getElementById("weight-date").value = entry.dataset.date;
      renderHealthTrackers();
    });
    document.getElementById("health-calendar-previous").addEventListener("click", () => {
      healthCalendarMonth = new Date(healthCalendarMonth.getFullYear(), healthCalendarMonth.getMonth() - 1, 1);
      selectedHealthDate = localDateValue(healthCalendarMonth);
      renderWorkouts();
    });
    document.getElementById("health-calendar-next").addEventListener("click", () => {
      healthCalendarMonth = new Date(healthCalendarMonth.getFullYear(), healthCalendarMonth.getMonth() + 1, 1);
      selectedHealthDate = localDateValue(healthCalendarMonth);
      renderWorkouts();
    });
    document.getElementById("workout-calendar").addEventListener("click", event => {
      const day = event.target.closest("[data-date]");
      if (!day) return;
      selectedHealthDate = day.dataset.date;
      const selectedDate = new Date(`${selectedHealthDate}T12:00:00`);
      healthCalendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      renderWorkouts();
    });
    document.getElementById("workout-date").addEventListener("change", event => {
      const dateValue = event.currentTarget.value;
      if (!dateValue) return;
      selectedHealthDate = dateValue;
      const selectedDate = new Date(`${dateValue}T12:00:00`);
      healthCalendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      renderWorkouts();
    });

    document.querySelector("#finance-workspace .history-tabs").addEventListener("click", event => {
      const tab = event.target.closest('[role="tab"]');
      if (!tab) return;
      document.querySelectorAll("#finance-workspace .history-tab").forEach(item => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      document.querySelectorAll('#finance-workspace [role="tabpanel"]').forEach(panel => {
        panel.hidden = panel.id !== tab.getAttribute("aria-controls");
      });
    });

    document.getElementById("health-tabs").addEventListener("click", event => {
      const tab = event.target.closest(".health-tab");
      if (!tab) return;
      document.querySelectorAll("#health-tabs .health-tab").forEach(item => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      document.querySelectorAll("#workouts-panel .health-tab-panel").forEach(panel => {
        panel.hidden = panel.id !== tab.getAttribute("aria-controls");
      });
      document.getElementById("health-panel-heading").textContent = tab.dataset.heading;
      document.getElementById("health-panel-description").textContent = tab.dataset.description;
      document.getElementById("workout-summary").hidden = tab.id !== "health-workouts-tab";
    });

    statisticsPeriodInput.addEventListener("change", renderStatistics);
    statisticsStartInput.addEventListener("change", renderStatistics);
    statisticsEndInput.addEventListener("change", renderStatistics);

    document.getElementById("prospective-category").addEventListener("change", updateProspectiveOtherField);
    document.getElementById("job-status").addEventListener("change", updateJobFields);
    document.getElementById("job-shift-preset").addEventListener("change", updateJobFields);
    document.getElementById("workday-cutoff-options").addEventListener("click", event => {
      const button = event.target.closest("[data-cutoff]");
      if (!button) return;
      selectedWorkdayCutoff = button.dataset.cutoff;
      renderWorkdays();
    });
    document.getElementById("job-date").addEventListener("change", event => {
      const dateValue = event.currentTarget.value;
      if (!dateValue) return;
      selectedWorkDate = dateValue;
      const selectedDate = new Date(`${dateValue}T12:00:00`);
      calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      renderWorkdays();
    });
    document.getElementById("calendar-previous").addEventListener("click", () => {
      calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
      renderWorkdays();
    });
    document.getElementById("calendar-next").addEventListener("click", () => {
      calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
      renderWorkdays();
    });
    document.getElementById("work-calendar").addEventListener("click", event => {
      const day = event.target.closest("[data-date]");
      if (!day) return;
      selectedWorkDate = day.dataset.date;
      document.getElementById("job-date").value = selectedWorkDate;
      document.getElementById("job-record-id").value = "";
      document.getElementById("job-status").value = "scheduled";
      document.getElementById("job-form-heading").textContent = "Plan a workday";
      document.getElementById("job-save-button").textContent = "Save workday";
      document.getElementById("cancel-job-edit").hidden = true;
      updateJobFields();
      renderWorkdays();
    });

    document.getElementById("workout-exercise").addEventListener("change", updateWorkoutFields);
    document.getElementById("workout-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const exerciseType = String(data.get("exerciseType"));
      const loadKg = String(data.get("weightKg") || "").trim();
      const distanceKm = String(data.get("distanceKm") || "").trim();
      const workout = {
        id: recordId(),
        exerciseType,
        exercise: exerciseType === "cardio"
          ? String(data.get("cardioActivity"))
          : String(data.get("exercise")).trim(),
        date: String(data.get("date")),
        ...(!["cardio", "sports"].includes(exerciseType) ? {
          sets: Number(data.get("sets")),
          reps: Number(data.get("reps"))
        } : {}),
        ...(loadKg ? { weightKg: Number(loadKg) } : {}),
        ...(distanceKm ? { distanceKm: Number(distanceKm) } : {}),
        status: String(data.get("status"))
      };
      selectedHealthDate = workout.date;
      const selectedDate = new Date(`${selectedHealthDate}T12:00:00`);
      healthCalendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      reportWriteFailure(
        workoutCollection.doc(workout.id).set(workout),
        "Could not save the workout"
      );
      form.reset();
      document.getElementById("workout-date").value = selectedHealthDate;
      document.getElementById("workout-sets").value = "3";
      updateWorkoutFields();
      renderWorkouts();
    });

    document.getElementById("workout-list").addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      const workout = workouts.find(item => item.id === button.dataset.id);
      if (!workout) return;
      if (button.dataset.action === "complete") {
        reportWriteFailure(
          workoutCollection.doc(workout.id).set({ ...workout, status: "completed" }),
          "Could not update the workout"
        );
        return;
      }
      if (!button.classList.contains("tracker-remove-button")) return;
      reportWriteFailure(
        workoutCollection.doc(workout.id).delete(),
        "Could not remove the workout"
      );
    });

    document.getElementById("job-form").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      const status = document.getElementById("job-status").value;
      const preset = document.getElementById("job-shift-preset").value;
      const startInput = document.getElementById("job-start");
      const endInput = document.getElementById("job-end");
      const [presetStart, presetEnd] = preset === "custom" ? ["", ""] : preset.split("|");
      const startTime = status === "day-off" ? "" : preset === "custom" ? startInput.value : presetStart;
      const endTime = status === "day-off" ? "" : preset === "custom" ? endInput.value : presetEnd;
      const sameTime = status !== "day-off" && startTime && startTime === endTime;
      endInput.setCustomValidity(sameTime ? "Shift start and end times must be different." : "");
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const id = String(data.get("id") || "");
      const workday = {
        id: id || recordId(),
        date: String(data.get("date")),
        startTime,
        endTime,
        status
      };
      reportWriteFailure(
        workdayCollection.doc(workday.id).set(workday),
        "Could not save the workday"
      );
      resetJobForm(true);
    });

    document.getElementById("job-list").addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      const workday = workdays.find(item => item.id === button.dataset.id);
      if (!workday) return;
      if (button.dataset.action === "edit") {
        document.getElementById("job-record-id").value = workday.id;
        document.getElementById("job-date").value = workday.date;
        document.getElementById("job-start").value = workday.startTime || "";
        document.getElementById("job-end").value = workday.endTime || "";
        document.getElementById("job-status").value = workday.status || "scheduled";
        const presetValue = `${workday.startTime || ""}|${workday.endTime || ""}`;
        const presetSelect = document.getElementById("job-shift-preset");
        presetSelect.value = workday.status === "day-off"
          ? "06:00|15:00"
          : ["06:00|15:00", "08:00|17:00", "12:00|21:00"].includes(presetValue)
            ? presetValue
            : "custom";
        selectedWorkDate = workday.date;
        const selectedDate = new Date(`${workday.date}T12:00:00`);
        calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        document.getElementById("job-form-heading").textContent = "Edit workday";
        document.getElementById("job-save-button").textContent = "Update workday";
        document.getElementById("cancel-job-edit").hidden = false;
        updateJobFields();
        renderWorkdays();
        document.getElementById("job-date").focus();
        return;
      }
      const attendanceActions = { worked: "worked", "half-day": "half-day", missed: "missed" };
      if (attendanceActions[button.dataset.action]) {
        const status = attendanceActions[button.dataset.action];
        reportWriteFailure(
          workdayCollection.doc(workday.id).set({
            ...workday,
            status
          }),
          "Could not update the workday attendance"
        );
        return;
      }
      if (!button.classList.contains("tracker-remove-button")) return;
      reportWriteFailure(
        workdayCollection.doc(workday.id).delete(),
        "Could not remove the workday"
      );
    });

    document.getElementById("cancel-job-edit").addEventListener("click", resetJobForm);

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
          date: new Date().toISOString(),
          createdAt: new Date().toISOString()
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
      if (editingTransactionId) {
        const existing = transactions.find(item => item.id === editingTransactionId);
        if (!existing) {
          resetTransactionForm();
          return;
        }
        const updatedTransaction = {
          ...existing,
          description: String(data.get("description")).trim(),
          amount,
          category,
          details,
          type: "expense",
          date: transactionDate.toISOString(),
          updatedAt: new Date().toISOString()
        };
        try {
          reportWriteFailure(
            transactionCollection.doc(existing.id).set(updatedTransaction),
            "Could not update the expense"
          );
          resetTransactionForm();
        } catch (error) {
          console.error("Could not update expense:", error);
          window.alert(`Could not update the expense: ${error.message}`);
        }
        return;
      }
      const transaction = {
        id: (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        description: currentType === "income" ? category : String(data.get("description")).trim(),
        amount,
        category,
        details,
        type: currentType,
        date: transactionDate.toISOString(),
        createdAt: new Date().toISOString()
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

    function resetTransactionForm() {
      editingTransactionId = null;
      document.getElementById("transaction-form").reset();
      currentType = "expense";
      document.querySelectorAll(".type-option").forEach(option => {
        const active = option.dataset.type === "expense";
        option.classList.toggle("active", active);
        option.setAttribute("aria-pressed", String(active));
      });
      document.getElementById("description-field").hidden = false;
      document.getElementById("description").disabled = false;
      document.getElementById("description").required = true;
      document.getElementById("date-label").textContent = "Date";
      renderCategoryOptions();
      document.getElementById("transaction-date").value = localDateValue(new Date());
      document.getElementById("transaction-form-heading").textContent = "Add transaction";
      document.getElementById("transaction-save-button").textContent = "Add transaction";
      document.getElementById("cancel-transaction-edit").hidden = true;
    }

    document.getElementById("cancel-transaction-edit").addEventListener("click", resetTransactionForm);

    document.getElementById("expense-search").addEventListener("input", renderExpenses);
    document.getElementById("expense-month").addEventListener("change", renderExpenses);
    document.getElementById("expense-sort").addEventListener("change", renderExpenses);

    document.getElementById("expense-list").addEventListener("click", event => {
      const editButton = event.target.closest(".edit-button");
      if (editButton) {
        inlineEditingExpenseId = editButton.dataset.id;
        renderExpenses();
        const row = document.querySelector(".expense-edit-row");
        if (row) row.querySelector('[name="description"]').focus();
        return;
      }
      const cancelButton = event.target.closest('[data-action="cancel"]');
      if (cancelButton) {
        inlineEditingExpenseId = null;
        renderExpenses();
        return;
      }
      removeTransaction(event);
    });

    document.getElementById("expense-list").addEventListener("change", event => {
      if (event.target.name !== "category") return;
      const detailsInput = event.target.closest(".expense-edit-row").querySelector('[name="details"]');
      detailsInput.disabled = event.target.value !== "Others";
      if (detailsInput.disabled) detailsInput.value = "";
    });

    document.getElementById("expense-list").addEventListener("submit", event => {
      const form = event.target.closest(".expense-edit-row");
      if (!form) return;
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const expense = transactions.find(item => item.id === form.dataset.id);
      if (!expense) return;
      const amount = Number(data.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) return;
      const category = String(data.get("category"));
      const receivedDate = String(data.get("date"));
      const transactionDate = new Date(`${receivedDate}T12:00:00`);
      if (Number.isNaN(transactionDate.getTime())) return;
      const updatedExpense = {
        ...expense,
        description: String(data.get("description")).trim(),
        amount,
        category,
        details: category === "Others" ? String(data.get("details")).trim() : "",
        date: transactionDate.toISOString(),
        updatedAt: new Date().toISOString()
      };
      reportWriteFailure(
        transactionCollection.doc(expense.id).set(updatedExpense),
        "Could not update the expense"
      );
      inlineEditingExpenseId = null;
      renderExpenses();
    });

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
    updateWorkoutFields();
    updateJobFields();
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
        workoutsFromCache = true;
        workdaysFromCache = true;
        healthLogsFromCache = true;
        healthSettingsFromCache = true;
        transactionHasPendingWrites = false;
        prospectiveHasPendingWrites = false;
        workoutHasPendingWrites = false;
        workdayHasPendingWrites = false;
        healthLogHasPendingWrites = false;
        healthSettingsHasPendingWrites = false;
        transactionSyncError = false;
        prospectiveSyncError = false;
        workoutSyncError = false;
        workdaySyncError = false;
        healthLogSyncError = false;
        healthSettingsSyncError = false;
        if (!user) {
          transactions = [];
          prospectives = [];
          workouts = [];
          workdays = [];
          healthLogs = [];
          dailyCalorieTarget = null;
          dailyMacroTargets = { protein: null, carbohydrates: null, fat: null };
          transactionCollection = null;
          prospectiveCollection = null;
          workoutCollection = null;
          workdayCollection = null;
          healthLogCollection = null;
          healthSettingsCollection = null;
          appContent.hidden = true;
          authPanel.hidden = false;
          authMessage.textContent = "";
          return;
        }
        authPanel.hidden = false;
        appContent.hidden = true;
        authMessage.textContent = "Loading your data…";
        initializeUserData(user, version).catch(error => {
          if (version !== authLoadVersion) return;
          console.error("Could not load Firestore data:", error);
          authMessage.textContent = `Unable to load your finances: ${error.message}`;
        });
      });
    });
