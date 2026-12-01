/* =========================================================
   ADMIN JOURNAL - TEACHER JOURNAL İLƏ TAM EYNİLƏŞDİRİLMİŞ
   QAYIB GÖRÜNÜŞÜ + ÜMUMİ QAYIB HESABLAMASI
   ========================================================= */

let adminGroupsData = [];
let activeAdminGroupId = null;
let activeAdminMode = "gundelik";
let activeAdminMonth = typeof getCurrentMonthName === "function"
    ? getCurrentMonthName()
    : "Dekabr";
let activeAdminSubjectIdx = 0;

const ADMIN_ARCHIVE_MONTHS = ["Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];

document.addEventListener("DOMContentLoaded", async () => {
    const pinInput = document.getElementById("adminPinInput");
    if (pinInput) {
        pinInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") loginAdmin();
        });
    }

    if (sessionStorage.getItem("ldptm_admin_authed") === "true") {
        await showAdminDashboard();
    }
});

function escHtml(str) {
    if (typeof escapeHtml === "function") return escapeHtml(str);
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escJs(str) {
    return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}


/* =========================================================
   1. DAVAMIYYƏTİN TANINMASI (TEACHER SƏHİFƏSİ İLƏ EYNİ)
   ========================================================= */

// Qayıb işarələrinin hamısını tanıyır ("-", "q", "+q", "q+").
function isAdminAbsence(status) {
    if (typeof isTeacherAbsence === "function") {
        return isTeacherAbsence(status);
    }
    const value = String(status ?? "").trim().toLowerCase();
    return ["-", "q", "+q", "q+"].includes(value);
}

// Ekranda qayıb yalnız "q", iştirak isə "+" kimi göstərilir.
function getAdminAttendanceDisplay(status) {
    if (typeof getTeacherAttendanceDisplay === "function") {
        return getTeacherAttendanceDisplay(status);
    }
    if (isAdminAbsence(status)) {
        return "q";
    }
    const value = String(status ?? "").trim();
    if (value === "" || value === "·" || value.includes("+")) {
        return "+";
    }
    if (typeof getTeacherDisplayCell === "function") {
        const fallback = String(getTeacherDisplayCell(status) || "+").trim();
        return isAdminAbsence(fallback) ? "q" : "+";
    }
    return "+";
}


/* =========================================================
   2. DÜZGÜN QAYIB HESABLAMASI (TEACHER SƏHİFƏSİ İLƏ EYNİ)
   ========================================================= */

function calculateAdminAbsenceSummary(dates, attendance, noteText) {
    if (typeof calculateTeacherAbsenceSummary === "function") {
        return calculateTeacherAbsenceSummary(dates, attendance, noteText);
    }

    const safeDates = Array.isArray(dates) ? dates : [];
    const safeAttendance = Array.isArray(attendance) ? attendance : [];

    let excuseDatesList = [];
    if (typeof calculateNetAbsences === "function") {
        const previousResult = calculateNetAbsences(
            safeDates,
            safeAttendance,
            noteText
        );
        excuseDatesList = previousResult?.excuseDatesList || [];
    } else {
        const matches = String(noteText || "").match(/\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/g) || [];
        excuseDatesList = matches.map(s => s.trim());
    }

    let totalAbsences = 0;
    let excusedAbsences = 0;

    safeDates.forEach((date, index) => {
        const status = safeAttendance[index];
        if (!isAdminAbsence(status)) {
            return;
        }

        totalAbsences++;

        const excused = typeof isDateExcused === "function"
            ? isDateExcused(date, excuseDatesList)
            : excuseDatesList.includes(String(date || "").trim());

        if (excused) {
            excusedAbsences++;
        }
    });

    const netAbsences = Math.max(0, totalAbsences - excusedAbsences);

    return {
        totalAbsences,
        netAbsences,
        excusedAbsences,
        excuseDatesList
    };
}


/* =========================================================
   3. DATA OXUMA VƏ YADDA SAXLAMA
   ========================================================= */

async function fetchGroupsFromApiOrCache() {
    if (typeof loadSchoolData === "function") {
        try {
            const loaded = await loadSchoolData();
            if (Array.isArray(loaded)) return loaded;
        } catch (err) {
            console.warn("loadSchoolData xətası:", err);
        }
    }

    try {
        const res = await fetch("/api/groups");
        if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json)) {
                localStorage.setItem("ldptm_school_data_v2", JSON.stringify(json));
                return json;
            }
            if (json && Array.isArray(json.groups)) {
                localStorage.setItem("ldptm_school_data_v2", JSON.stringify(json.groups));
                return json.groups;
            }
        }
    } catch (err) {
        console.warn("API oxuma xətası:", err);
    }

    try {
        const raw = localStorage.getItem("ldptm_school_data_v2");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch (err) {
        console.warn("localStorage oxuma xətası:", err);
    }

    return [];
}

async function saveGroupsToApiAndCache(groups) {
    const list = Array.isArray(groups) ? groups : [];
    if (typeof persistSchoolData === "function") {
        try {
            await persistSchoolData(list);
            return;
        } catch (err) {
            console.warn("persistSchoolData xətası:", err);
        }
    }

    try {
        localStorage.setItem("ldptm_school_data_v2", JSON.stringify(list));
    } catch (err) {
        console.warn("localStorage yazma xətası:", err);
    }

    try {
        await fetch("/api/groups", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ groups: list })
        });
    } catch (err) {
        console.warn("API yazma xətası:", err);
    }
}


/* =========================================================
   4. ADMIN GİRİŞ / ÇIXIŞ VƏ DASHBOARD
   ========================================================= */

async function loginAdmin() {
    const input = document.getElementById("adminPinInput");
    const msg = document.getElementById("adminAuthMsg");
    const pin = (input?.value || "").trim();

    if (!pin) {
        if (msg) {
            msg.innerText = "Zəhmət olmasa PIN daxil edin.";
            msg.classList.remove("hidden");
        }
        return;
    }

    try {
        const res = await fetch("/api/auth/admin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pin })
        });
        const data = await res.json();

        if (res.ok && data && data.ok) {
            sessionStorage.setItem("ldptm_admin_authed", "true");
            if (msg) msg.classList.add("hidden");
            await showAdminDashboard();
        } else if (msg) {
            msg.innerText = (data && data.message) || "Yanlış şifrə!";
            msg.classList.remove("hidden");
        }
    } catch (err) {
        if (msg) {
            msg.innerText = "Serverlə əlaqə xətası baş verdi.";
            msg.classList.remove("hidden");
        }
    }
}

function logoutAdmin() {
    sessionStorage.removeItem("ldptm_admin_authed");
    activeAdminGroupId = null;
    document.getElementById("adminJournalView")?.classList.add("hidden");
    document.getElementById("adminGroupsView")?.classList.remove("hidden");
    document.getElementById("adminDashboard")?.classList.add("hidden");
    document.getElementById("adminLoginBox")?.classList.remove("hidden");
}

async function showAdminDashboard() {
    document.getElementById("adminLoginBox")?.classList.add("hidden");
    document.getElementById("adminDashboard")?.classList.remove("hidden");

    adminGroupsData = await fetchGroupsFromApiOrCache();

    renderOver20Banner();
    renderAdminGroups();
}

function collectAdminOver20Alerts(groups) {
    if (typeof collectOver20Alerts === "function") {
        return collectOver20Alerts(groups);
    }

    const alerts = [];
    (Array.isArray(groups) ? groups : []).forEach(group => {
        const subjects = Array.isArray(group.subjects) ? group.subjects : [];
        subjects.forEach(sub => {
            const dates = Array.isArray(sub.dates) ? sub.dates : [];
            const students = Array.isArray(sub.students) ? sub.students : [];
            const warningLimit20 = typeof getWarningLimit20 === "function"
                ? getWarningLimit20(sub.totalHours)
                : Math.round((Number(sub.totalHours) || 0) * 0.20);

            students.forEach(st => {
                const noteText = typeof getStudentNoteText === "function"
                    ? getStudentNoteText(group, st.name, st.excuseNote || "")
                    : (st.excuseNote || "");
                const summary = calculateAdminAbsenceSummary(
                    dates,
                    (st.attendance || []).slice(0, dates.length),
                    noteText
                );
                if (summary.netAbsences > warningLimit20) {
                    alerts.push({
                        studentName: st.name,
                        groupLabel: group.groupNum || group.name || "",
                        subjectName: sub.name || "Fənn",
                        netAbsences: summary.netAbsences,
                        warningLimit20
                    });
                }
            });
        });
    });
    return alerts;
}

function renderOver20Banner() {
    const banner = document.getElementById("adminOver20Banner");
    if (!banner) return;

    const alerts = collectAdminOver20Alerts(adminGroupsData);
    if (alerts.length === 0) {
        banner.className = "p-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50 text-emerald-900 text-xs sm:text-sm font-bold";
        banner.innerText = "Hazırda heç bir ixtisas və fənn üzrə 20% qayib həddini keçən tələbə yoxdur.";
    } else {
        banner.className = "p-4 rounded-2xl border-2 border-red-300 bg-red-50 text-red-900 text-xs sm:text-sm font-bold";
        const preview = alerts
            .slice(0, 5)
            .map(a => `${a.studentName} (${a.groupLabel} — ${a.subjectName}: ${a.netAbsences}/${a.warningLimit20})`)
            .join(" • ");
        banner.innerText = `Xəbərdarlıq! 20% həddini keçən ${alerts.length} hal var: ${preview}`;
    }
}


/* =========================================================
   5. QRUPLAR SİYAHISI
   ========================================================= */

function renderAdminGroups() {
    const listEl = document.getElementById("adminGroupsList");
    if (!listEl) return;

    listEl.innerHTML = "";
    if (!Array.isArray(adminGroupsData) || adminGroupsData.length === 0) {
        listEl.innerHTML = `<div class="bg-white px-6 py-5 rounded-2xl border border-purple-200 text-sm text-slate-500">Hazırda bazada qrup yoxdur.</div>`;
        return;
    }

    adminGroupsData.forEach((g, index) => {
        if (typeof ensureMonthsForGroup === "function") {
            ensureMonthsForGroup(g, activeAdminMonth);
        }

        const groupKey = g.id !== undefined && g.id !== null ? g.id : index;
        const card = document.createElement("div");
        card.className = "bg-white px-6 py-5 rounded-2xl border border-purple-200 hover:border-purple-400 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-sm transition";
        card.innerHTML = `
            <div>
                <span class="inline-block text-xs font-bold bg-purple-100 text-purple-800 px-3 py-1 rounded-full">${escHtml(g.groupNum || "-")}</span>
                <h3 class="font-extrabold text-lg sm:text-xl text-purple-900 mt-2">${escHtml(g.name || "Adsız qrup")}</h3>
                ${g.usta ? `<p class="text-xs text-slate-500 mt-1">Usta: ${escHtml(g.usta)}</p>` : ""}
            </div>
            <button type="button" onclick="openAdminJournalView('${escJs(String(groupKey))}')" class="text-purple-700 hover:text-purple-950 font-bold text-sm cursor-pointer shrink-0">Jurnala Bax &rarr;</button>
        `;
        listEl.appendChild(card);
    });
}

function findAdminGroup(groupKey) {
    return adminGroupsData.find((g, idx) => {
        const key = g.id !== undefined && g.id !== null ? String(g.id) : String(idx);
        return key === String(groupKey);
    });
}

function openAdminJournalView(groupKey) {
    const group = findAdminGroup(groupKey);
    if (!group) return;

    activeAdminGroupId = groupKey;
    activeAdminMode = "gundelik";
    activeAdminSubjectIdx = 0;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(group, activeAdminMonth);
    }

    const currentMonth = typeof getCurrentMonthName === "function" ? getCurrentMonthName() : "Dekabr";
    activeAdminMonth = group.months?.[currentMonth]
        ? currentMonth
        : (ADMIN_ARCHIVE_MONTHS.includes(currentMonth) ? currentMonth : "Dekabr");

    document.getElementById("adminGroupsView")?.classList.add("hidden");
    document.getElementById("adminJournalView")?.classList.remove("hidden");

    const titleEl = document.getElementById("adminJournalTitle");
    if (titleEl) {
        titleEl.innerText = `${group.name || ""} (${group.groupNum || ""})`;
    }

    switchAdminJournalMode("gundelik");
}

function closeAdminJournalView() {
    activeAdminGroupId = null;
    document.getElementById("adminJournalView")?.classList.add("hidden");
    document.getElementById("adminGroupsView")?.classList.remove("hidden");
    renderOver20Banner();
    renderAdminGroups();
}

function switchAdminJournalMode(mode) {
    activeAdminMode = mode;
    const gBtn = document.getElementById("adminModeGundelikBtn");
    const fBtn = document.getElementById("adminModeFenlerBtn");
    const archiveBar = document.getElementById("adminArchiveBar");
    const subSelector = document.getElementById("adminSubjectSelectorWrap");

    if (mode === "gundelik") {
        gBtn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-purple-700 text-white cursor-pointer";
        fBtn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-purple-50 text-purple-800 hover:bg-purple-100 cursor-pointer";
        archiveBar?.classList.remove("hidden");
        subSelector?.classList.add("hidden");
        renderAdminMonthButtons();
        renderAdminDailyTable();
    } else {
        fBtn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-purple-700 text-white cursor-pointer";
        gBtn.className = "px-4 py-2 rounded-xl text-xs font-bold bg-purple-50 text-purple-800 hover:bg-purple-100 cursor-pointer";
        archiveBar?.classList.add("hidden");
        subSelector?.classList.remove("hidden");
        renderAdminSubjectTable();
    }
}


/* =========================================================
   6. AYLAR
   ========================================================= */

function renderAdminMonthButtons() {
    const group = findAdminGroup(activeAdminGroupId);
    const container = document.getElementById("adminMonthButtons");
    if (!group || !container) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(group, activeAdminMonth);
    }

    const extraMonths = Object.keys(group.months || {}).filter(m => !ADMIN_ARCHIVE_MONTHS.includes(m));
    const monthsList = [...ADMIN_ARCHIVE_MONTHS, ...extraMonths];

    container.innerHTML = "";
    monthsList.forEach(mName => {
        const isActive = mName === activeAdminMonth;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
            isActive ? "bg-purple-700 text-white" : "bg-purple-50 text-purple-800 hover:bg-purple-100"
        }`;
        btn.innerText = mName;
        btn.addEventListener("click", () => {
            activeAdminMonth = mName;
            renderAdminMonthButtons();
            renderAdminDailyTable();
        });
        container.appendChild(btn);
    });
}


/* =========================================================
   7. GÜNDƏLİK DAVAMIYYƏT CƏDVƏLİ
   ========================================================= */

function renderAdminDailyTable() {
    const group = findAdminGroup(activeAdminGroupId);
    const table = document.getElementById("adminJournalTable");
    if (!group || !table) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(group, activeAdminMonth);
    }

    const mData = group.months?.[activeAdminMonth] || { dates: [], students: [] };
    const dates = Array.isArray(mData.dates) ? mData.dates : [];
    const students = Array.isArray(mData.students) ? mData.students : [];

    let html = `<thead><tr class="purple-header text-white text-xs uppercase text-center">
        <th class="p-3 border border-purple-900 w-12">№</th>
        <th class="p-3 border border-purple-900 text-left min-w-[220px]">Soyadı, adı, atasının adı</th>
        <th class="p-3 border border-purple-900 min-w-[170px]">Üzrlü qeyd</th>
        <th class="p-3 border border-purple-900 min-w-[170px]">Xaric olunma</th>`;

    dates.forEach(d => {
        html += `<th class="p-3 border border-purple-900 w-16">${escHtml(d)}</th>`;
    });
    html += `<th class="p-3 border border-purple-900 w-24">CƏMİ QAYIB</th></tr></thead><tbody>`;

    students.forEach((student, idx) => {
        if (!Array.isArray(student.attendance)) {
            student.attendance = [];
        }
        while (student.attendance.length < dates.length) {
            student.attendance.push("+");
        }
        const att = student.attendance.slice(0, dates.length);

        const excuseVal = typeof getStudentNoteText === "function"
            ? getStudentNoteText(group, student.name, student.excuseNote || "")
            : (student.excuseNote || "");
        const expelVal = typeof getStudentExpulsionText === "function"
            ? getStudentExpulsionText(group, student.name, student.expulsionNote || "")
            : (student.expulsionNote || "");
        const isExpelled = expelVal.trim() !== "";

        const {
            netAbsences,
            excusedAbsences,
            excuseDatesList
        } = calculateAdminAbsenceSummary(dates, att, excuseVal);

        const isOver = netAbsences > 10;

        html += `<tr class="${isExpelled ? "bg-slate-100 text-slate-500" : (isOver ? "excel-red-alert" : "hover:bg-slate-50")} text-center">
            <td class="p-2.5 border border-slate-200 font-bold">${idx + 1}</td>
            <td class="p-2.5 border border-slate-200 text-left font-semibold text-slate-800">${escHtml(student.name)}${isExpelled ? ` <span class="ml-1 px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">XARİC</span>` : ""}</td>
            <td class="p-2 border border-slate-200">
                <input type="text" value="${escHtml(excuseVal)}" placeholder="Məs: 16.09" class="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-purple-400" onchange="handleAdminNoteChange('${escJs(String(activeAdminGroupId))}', '${escJs(student.name)}', this.value)">
            </td>
            <td class="p-2 border border-slate-200">
                <input type="text" value="${escHtml(expelVal)}" placeholder="Xaric tarixi / qeyd" class="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-purple-400" onchange="handleAdminExpelChange('${escJs(String(activeAdminGroupId))}', '${escJs(student.name)}', this.value)">
            </td>`;

        att.forEach((status, dIdx) => {
            const isAbsence = isAdminAbsence(status);
            const isExcused = typeof isDateExcused === "function"
                ? isDateExcused(dates[dIdx], excuseDatesList)
                : excuseDatesList.includes(String(dates[dIdx] || "").trim());
            const displayVal = getAdminAttendanceDisplay(status);

            html += `<td class="p-2.5 border border-slate-200 font-bold ${isAbsence ? "text-red-700 bg-red-50" : (isExcused ? "text-purple-700 bg-purple-50" : "text-green-700")}">${escHtml(displayVal)}</td>`;
        });

        html += `<td class="p-2.5 border border-slate-200 font-bold text-slate-900">${netAbsences}${excusedAbsences > 0 ? `<span class="block text-[10px] text-purple-700 font-normal">(-${excusedAbsences} üzrlü)</span>` : ""}</td></tr>`;
    });

    html += `</tbody>`;
    table.innerHTML = html;
}


/* =========================================================
   8. FƏNLƏR ÜZRƏ JURNAL CƏDVƏLİ
   ========================================================= */

function renderAdminSubjectTable() {
    const group = findAdminGroup(activeAdminGroupId);
    const table = document.getElementById("adminJournalTable");
    const selectorWrap = document.getElementById("adminSubjectSelectorWrap");
    if (!group || !table || !selectorWrap) return;

    const subjects = Array.isArray(group.subjects) ? group.subjects : [];
    if (subjects.length === 0) {
        selectorWrap.innerHTML = "";
        table.innerHTML = `<tbody><tr><td class="p-4 text-center text-slate-500">Fənn mövcud deyil.</td></tr></tbody>`;
        return;
    }

    if (activeAdminSubjectIdx >= subjects.length) activeAdminSubjectIdx = 0;
    const sub = subjects[activeAdminSubjectIdx];
    const dates = Array.isArray(sub.dates) ? sub.dates : [];
    const students = Array.isArray(sub.students) ? sub.students : [];
    const limit25 = typeof getLimit25 === "function" ? getLimit25(sub.totalHours) : Math.round((Number(sub.totalHours) || 0) * 0.25);
    const warning20 = typeof getWarningLimit20 === "function" ? getWarningLimit20(sub.totalHours) : Math.round((Number(sub.totalHours) || 0) * 0.20);

    selectorWrap.innerHTML = `
        <select onchange="changeAdminSubject(parseInt(this.value, 10))" class="w-full md:w-96 p-2.5 border-2 border-purple-200 rounded-xl font-bold text-purple-900 bg-purple-50 text-xs sm:text-sm">
            ${subjects.map((s, idx) => `<option value="${idx}" ${idx === activeAdminSubjectIdx ? "selected" : ""}>${escHtml(s.name)} (${escHtml(s.teacher || "Müəllim")} | 25%: ${typeof getLimit25 === "function" ? getLimit25(s.totalHours) : Math.round((Number(s.totalHours) || 0) * 0.25)})</option>`).join("")}
        </select>
    `;

    let html = `<thead><tr class="purple-header text-white text-xs uppercase text-center">
        <th class="p-3 border border-purple-900 w-12">№</th>
        <th class="p-3 border border-purple-900 text-left min-w-[220px]">Soyadı, adı, atasının adı</th>
        <th class="p-3 border border-purple-900 min-w-[170px]">Üzrlü qeyd</th>
        <th class="p-3 border border-purple-900 min-w-[170px]">Xaric olunma</th>`;

    dates.forEach(d => {
        html += `<th class="p-3 border border-purple-900 w-16">${escHtml(d)}</th>`;
    });
    html += `<th class="p-3 border border-purple-900 w-24">CƏMİ QAYIB<br>(LİMİT: ${limit25})</th></tr></thead><tbody>`;

    students.forEach((student, idx) => {
        if (!Array.isArray(student.attendance)) {
            student.attendance = [];
        }
        while (student.attendance.length < dates.length) {
            student.attendance.push("+");
        }
        const att = student.attendance.slice(0, dates.length);

        const excuseVal = typeof getStudentNoteText === "function"
            ? getStudentNoteText(group, student.name, student.excuseNote || "")
            : (student.excuseNote || "");
        const expelVal = typeof getStudentExpulsionText === "function"
            ? getStudentExpulsionText(group, student.name, student.expulsionNote || "")
            : (student.expulsionNote || "");
        const isExpelled = expelVal.trim() !== "";

        const {
            netAbsences,
            excusedAbsences,
            excuseDatesList
        } = calculateAdminAbsenceSummary(dates, att, excuseVal);

        const isOver20 = netAbsences > warning20;

        html += `<tr class="${isExpelled ? "bg-slate-100 text-slate-500" : (isOver20 ? "excel-red-alert" : "hover:bg-slate-50")} text-center">
            <td class="p-2.5 border border-slate-200 font-bold">${idx + 1}</td>
            <td class="p-2.5 border border-slate-200 text-left font-semibold text-slate-800">${escHtml(student.name)}${isExpelled ? ` <span class="ml-1 px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">XARİC</span>` : ""}${!isExpelled && isOver20 ? " (20%+)" : ""}</td>
            <td class="p-2 border border-slate-200">
                <input type="text" value="${escHtml(excuseVal)}" placeholder="Məs: 16.09" class="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-purple-400" onchange="handleAdminNoteChange('${escJs(String(activeAdminGroupId))}', '${escJs(student.name)}', this.value)">
            </td>
            <td class="p-2 border border-slate-200">
                <input type="text" value="${escHtml(expelVal)}" placeholder="Xaric tarixi / qeyd" class="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-purple-400" onchange="handleAdminExpelChange('${escJs(String(activeAdminGroupId))}', '${escJs(student.name)}', this.value)">
            </td>`;

        att.forEach((status, dIdx) => {
            const isAbsence = isAdminAbsence(status);
            const isExcused = typeof isDateExcused === "function"
                ? isDateExcused(dates[dIdx], excuseDatesList)
                : excuseDatesList.includes(String(dates[dIdx] || "").trim());
            const displayVal = getAdminAttendanceDisplay(status);

            html += `<td class="p-2.5 border border-slate-200 font-bold ${isAbsence ? "text-red-700 bg-red-50" : (isExcused ? "text-purple-700 bg-purple-50" : "text-green-700")}">${escHtml(displayVal)}</td>`;
        });

        html += `<td class="p-2.5 border border-slate-200 font-bold text-slate-900">${netAbsences}${excusedAbsences > 0 ? `<span class="block text-[10px] text-purple-700 font-normal">(-${excusedAbsences} üzrlü)</span>` : ""}</td></tr>`;
    });

    html += `</tbody>`;
    table.innerHTML = html;
}

function changeAdminSubject(idx) {
    activeAdminSubjectIdx = idx;
    renderAdminSubjectTable();
}


/* =========================================================
   9. ÜZRLÜ QEYD, XARİC OLUNMA VƏ JSON EXPORT / IMPORT
   ========================================================= */

async function handleAdminNoteChange(groupKey, studentName, newVal) {
    const group = findAdminGroup(groupKey);
    if (!group) return;

    if (typeof syncStudentNoteAcrossGroup === "function") {
        syncStudentNoteAcrossGroup(group, studentName, String(newVal || "").trim());
    }
    await saveGroupsToApiAndCache(adminGroupsData);
    renderOver20Banner();
    if (activeAdminMode === "gundelik") renderAdminDailyTable();
    else renderAdminSubjectTable();
}

async function handleAdminExpelChange(groupKey, studentName, newVal) {
    const group = findAdminGroup(groupKey);
    if (!group) return;

    if (typeof syncStudentExpulsionAcrossGroup === "function") {
        syncStudentExpulsionAcrossGroup(group, studentName, String(newVal || "").trim());
    }
    await saveGroupsToApiAndCache(adminGroupsData);
    renderOver20Banner();
    if (activeAdminMode === "gundelik") renderAdminDailyTable();
    else renderAdminSubjectTable();
}

function exportAdminJson() {
    const blob = new Blob([JSON.stringify(adminGroupsData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ldptm-groups-backup.json";
    a.click();
    URL.revokeObjectURL(url);
}

async function importAdminJson(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
        alert("JSON formatı düzgün deyil!");
        return;
    }
    adminGroupsData = parsed;
    await saveGroupsToApiAndCache(adminGroupsData);
    renderOver20Banner();
    renderAdminGroups();
    alert("Baza uğurla bərpa edildi!");
}
