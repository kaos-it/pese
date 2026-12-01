
/* =========================================================
   TEACHER JOURNAL - TAM DÜZƏLDİLMİŞ VERSİYA
   QAYIB GÖRÜNÜŞÜ + ÜMUMİ QAYIB HESABLAMASI
   ========================================================= */

let teacherSchoolData = [];
let activeGroupId = null;
let activeMode = "gundelik";
let activeSubjectIdx = 0;
let selectedMonth = typeof getCurrentMonthName === "function"
    ? getCurrentMonthName()
    : "Dekabr";

let pendingGroupId = null;
let editingGroupId = null;


/* =========================================================
   1. DAVAMIYYƏTİN TANINMASI
   ========================================================= */

// Qayıb işarələrinin hamısını tanıyır.
function isTeacherAbsence(status) {
    const value = String(status ?? "").trim().toLowerCase();

    return ["-", "q", "+q", "q+"].includes(value);
}


// Ekranda qayıb yalnız q kimi göstərilir.
function getTeacherAttendanceDisplay(status) {
    if (isTeacherAbsence(status)) {
        return "q";
    }

    const value = String(status ?? "").trim();

    if (value === "" || value === "·") {
        return "+";
    }

    return "+".includes(value) ? "+" : getTeacherDisplayCell(status);
}


/* =========================================================
   2. DÜZGÜN QAYIB HESABLAMASI
   ========================================================= */

function calculateTeacherAbsenceSummary(dates, attendance, noteText) {

    const safeDates = Array.isArray(dates) ? dates : [];
    const safeAttendance = Array.isArray(attendance) ? attendance : [];

    // Mövcud üzrlü qayıb tarixlərini müəyyən edən sistemi qoruyuruq.
    const previousResult = calculateNetAbsences(
        safeDates,
        safeAttendance,
        noteText
    );

    const excuseDatesList = previousResult.excuseDatesList || [];

    let totalAbsences = 0;
    let excusedAbsences = 0;

    safeDates.forEach((date, index) => {

        const status = safeAttendance[index];

        if (!isTeacherAbsence(status)) {
            return;
        }

        totalAbsences++;

        // Üzrlü tarixdirsə, ayrıca hesabla.
        if (isDateExcused(date, excuseDatesList)) {
            excusedAbsences++;
        }
    });

    // Ümumi qayıbdan üzrlü qayıbları çıxırıq.
    const netAbsences = Math.max(
        0,
        totalAbsences - excusedAbsences
    );

    return {
        totalAbsences,
        netAbsences,
        excusedAbsences,
        excuseDatesList
    };
}


/* =========================================================
   3. SƏHİFƏ YÜKLƏNMƏSİ
   ========================================================= */

document.addEventListener("DOMContentLoaded", async () => {

    try {

        if (typeof loadSchoolData === "function") {
            teacherSchoolData = await loadSchoolData();
        }

        renderTeacherGroups();

        const confirmBtn = document.getElementById("groupPinConfirmBtn");

        if (confirmBtn) {

            confirmBtn.addEventListener("click", async () => {

                const pin = document.getElementById("groupPinInput").value.trim();

                const group = teacherSchoolData.find(
                    g => g.id === pendingGroupId
                );

                if (!group) return;

                if (String(group.pin || "") === pin) {

                    closeGroupPinModal();
                    openTeacherGroup(group.id);

                } else {

                    alert("Yanlış ixtisas şifrəsi!");
                }
            });
        }

    } catch (err) {

        console.error("Səhifə yüklənmə xətası:", err);
    }
});


/* =========================================================
   4. QRUPLAR
   ========================================================= */

function renderTeacherGroups() {

    const container = document.getElementById("teacherGroupList");
    const sectionView = document.getElementById("teacherSectionView");
    const attendanceView = document.getElementById("teacherAttendanceView");

    if (!container) return;

    if (sectionView) sectionView.classList.add("hidden");
    if (attendanceView) attendanceView.classList.add("hidden");

    container.classList.remove("hidden");
    container.innerHTML = "";

    teacherSchoolData.forEach(g => {

        if (typeof ensureMonthsForGroup === "function") {
            ensureMonthsForGroup(g, selectedMonth);
        }

        const card = document.createElement("div");

        card.className =
            "bg-white p-5 rounded-2xl border border-purple-200 hover:border-purple-600 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3";

        card.innerHTML = `
            <div class="cursor-pointer flex-1">

                <span class="bg-purple-100 text-purple-800 text-xs px-3 py-1 rounded-full font-bold">
                    ${escapeHtml(g.groupNum)}
                </span>

                <h3 class="font-bold text-lg mt-2 text-purple-950">
                    ${escapeHtml(g.name)}
                </h3>

                ${g.usta ? `
                    <p class="text-xs text-slate-500 mt-1">
                        Usta: ${escapeHtml(g.usta)}
                    </p>
                ` : ""}

            </div>

            <div class="flex items-center gap-2 shrink-0">

                <button type="button"
                    class="edit-group-btn bg-white hover:bg-purple-50 text-purple-800 border border-purple-200 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                    Düzəliş et
                </button>

                <button type="button"
                    class="enter-group-btn bg-purple-700 hover:bg-purple-800 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
                    Giriş Et &rarr;
                </button>

            </div>
        `;

        card.querySelector(".cursor-pointer").addEventListener("click", () => {
            askGroupPin(g.id);
        });

        card.querySelector(".edit-group-btn").addEventListener("click", e => {
            e.stopPropagation();
            openEditGroupModal(g.id);
        });

        card.querySelector(".enter-group-btn").addEventListener("click", () => {
            askGroupPin(g.id);
        });

        container.appendChild(card);
    });
}


function askGroupPin(groupId) {

    const savedPin = sessionStorage.getItem("ldptm_teacher_pin");

    const group = teacherSchoolData.find(g => g.id === groupId);

    if (group && savedPin && String(group.pin || "") === savedPin) {
        openTeacherGroup(groupId);
        return;
    }

    pendingGroupId = groupId;

    document.getElementById("groupPinTitle").innerText =
        group ? `${group.groupNum} - Şifrə` : "Qrup Şifrəsi";

    document.getElementById("groupPinInput").value = "";

    document.getElementById("groupPinModal").classList.remove("hidden");

    document.getElementById("groupPinInput").focus();
}


function closeGroupPinModal() {
    pendingGroupId = null;
    document.getElementById("groupPinModal").classList.add("hidden");
}


function backToTeacherGroups() {
    activeGroupId = null;
    renderTeacherGroups();
}


function openTeacherGroup(groupId) {

    activeGroupId = groupId;

    const g = teacherSchoolData.find(item => item.id === groupId);

    if (!g) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(g, selectedMonth);
    }

    document.getElementById("teacherGroupList").classList.add("hidden");
    document.getElementById("teacherAttendanceView").classList.add("hidden");
    document.getElementById("teacherSectionView").classList.remove("hidden");

    document.getElementById("teacherSectionTitle").innerText =
        `${g.name} (${g.groupNum})`;

    document.getElementById("teacherSectionSub").innerText =
        g.usta ? `Usta: ${g.usta}` : "";
}


function backToTeacherSections() {

    document.getElementById("teacherAttendanceView").classList.add("hidden");
    document.getElementById("teacherSectionView").classList.remove("hidden");

    const alertDiv = document.getElementById("teacherAlertContainer");

    if (alertDiv) alertDiv.innerHTML = "";
}


/* =========================================================
   5. DAVAMIYYƏT MODU
   ========================================================= */

function openTeacherMode(mode) {

    activeMode = mode;

    const g = teacherSchoolData.find(item => item.id === activeGroupId);

    if (!g) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(g, selectedMonth);
    }

    document.getElementById("teacherSectionView").classList.add("hidden");
    document.getElementById("teacherAttendanceView").classList.remove("hidden");

    const alertDiv = document.getElementById("teacherAlertContainer");

    if (alertDiv) alertDiv.innerHTML = "";

    if (mode === "gundelik") {

        document.getElementById("teacherDetailTitle").innerText =
            `${g.name} - Gündəlik Davamiyyət`;

        document.getElementById("teacherSubViewSelector").innerHTML = "";

        document.getElementById("addDateBtn").classList.remove("hidden");

        document.getElementById("teacherMonthButtons").style.display = "flex";

        const defaultM = g.months[selectedMonth]
            ? selectedMonth
            : (g.months["Oktyabr"] ? "Oktyabr" : "Sentyabr");

        selectTeacherMonth(defaultM);

    } else {

        document.getElementById("teacherDetailTitle").innerText =
            `${g.name} - Fənlər Üzrə Jurnal`;

        document.getElementById("addDateBtn").classList.add("hidden");

        document.getElementById("teacherMonthButtons").style.display = "none";

        renderTeacherSubjectTable();
    }
}


/* =========================================================
   6. AYLAR
   ========================================================= */

function selectTeacherMonth(mName) {

    selectedMonth = mName;

    const g = teacherSchoolData.find(item => item.id === activeGroupId);

    if (!g) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(g, mName);
    }

    const monthContainer = document.getElementById("teacherMonthButtons");

    monthContainer.innerHTML = `
        <span class="text-xs font-bold text-slate-600 self-center mr-2">
            Ay:
        </span>
    `;

    Object.keys(g.months).forEach(name => {

        const active = name === mName;

        const btn = document.createElement("button");

        btn.type = "button";

        btn.className = `px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
            active
                ? "bg-purple-700 text-white"
                : "bg-purple-50 text-purple-800"
        }`;

        btn.innerText = name;

        btn.addEventListener("click", () => selectTeacherMonth(name));

        monthContainer.appendChild(btn);
    });

    renderTeacherMonthTable(g, mName);
}


/* =========================================================
   7. GÜNDƏLİK DAVAMIYYƏT CƏDVƏLİ
   ========================================================= */

function renderTeacherMonthTable(group, monthName) {

    const table = document.getElementById("teacherJournalTable");

    const mData = group.months[monthName] || {
        dates: [],
        students: []
    };

    let html = `
        <thead>
            <tr class="purple-header text-white text-xs uppercase text-center">

                <th class="p-3 border border-purple-900 w-12">№</th>

                <th class="p-3 border border-purple-900 text-left min-w-[200px]">
                    Soyadı, adı, atasının adı
                </th>
    `;

    mData.dates.forEach(d => {
        html += `
            <th class="p-2 border border-purple-900 w-12">
                ${escapeHtml(d)}
            </th>
        `;
    });

    html += `
                <th class="p-3 border border-purple-900 w-24">
                    CƏMİ QAYIB
                </th>

            </tr>
        </thead>
        <tbody>
    `;

    mData.students.forEach((student, idx) => {

        if (!Array.isArray(student.attendance)) {
            student.attendance = [];
        }

        while (student.attendance.length < mData.dates.length) {
            student.attendance.push("+");
        }

        const att = student.attendance.slice(0, mData.dates.length);

        const noteText = getStudentNoteText(
            group,
            student.name,
            student.excuseNote || ""
        );

        const expulsionText = getStudentExpulsionText(
            group,
            student.name,
            student.expulsionNote || ""
        );

        const isExpelled = expulsionText.trim() !== "";

        // ƏSAS DÜZƏLİŞ: Qayıblar artıq düzgün sayılır.
        const {
            netAbsences,
            excusedAbsences,
            excuseDatesList
        } = calculateTeacherAbsenceSummary(
            mData.dates,
            att,
            noteText
        );

        const isOver = netAbsences > 10;

        html += `
            <tr class="${
                isExpelled
                    ? "bg-slate-100 text-slate-500"
                    : (isOver ? "excel-red-alert" : "hover:bg-slate-50")
            } text-center">

                <td class="p-2 border border-slate-200 font-bold">
                    ${idx + 1}
                </td>

                <td class="p-2 border border-slate-200 text-left font-semibold">
                    ${escapeHtml(student.name)}

                    ${isExpelled ? `
                        <span class="ml-1 px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">
                            XARİC
                        </span>
                    ` : ""}
                </td>
        `;

        att.forEach((status, dIdx) => {

            const isAbsence = isTeacherAbsence(status);

            const isExcused = isDateExcused(
                mData.dates[dIdx],
                excuseDatesList
            );

            const displayVal = getTeacherAttendanceDisplay(status);

            html += `
                <td class="p-1 border border-slate-200 ${
                    isAbsence
                        ? "bg-red-50"
                        : (isExcused ? "bg-purple-50" : "")
                }">

                    <input
                        type="text"
                        maxlength="2"
                        class="attendance-input ${
                            isAbsence
                                ? "text-red-700 font-bold bg-red-50"
                                : "text-green-700 font-bold"
                        }"
                        value="${escapeHtml(displayVal)}"
                        onchange="updateMonthAttendance(${group.id}, '${monthName}', ${idx}, ${dIdx}, this.value)"
                    >

                </td>
            `;
        });

        html += `
                <td class="p-2 border border-slate-200 font-bold">
                    ${netAbsences}

                    ${excusedAbsences > 0 ? `
                        <span class="block text-[10px] text-purple-700 font-normal">
                            (-${excusedAbsences} üzrlü)
                        </span>
                    ` : ""}
                </td>

            </tr>
        `;
    });

    html += `</tbody>`;

    table.innerHTML = html;
}


/* =========================================================
   8. GÜNDƏLİK DAVAMIYYƏTİ YENİLƏ
   ========================================================= */

async function updateMonthAttendance(
    groupId,
    monthName,
    studentIdx,
    dateIdx,
    value
) {

    const group = teacherSchoolData.find(g => g.id == groupId);

    if (!group) return;

    const cleaned = String(value || "").trim().toLowerCase();

    if (isTeacherAbsence(cleaned)) {

        // Bazada qayıb "-" formatında saxlanılır.
        group.months[monthName].students[studentIdx].attendance[dateIdx] = "-";

    } else if (
        cleaned === "" ||
        cleaned === "·" ||
        cleaned === "+"
    ) {

        group.months[monthName].students[studentIdx].attendance[dateIdx] = "+";

    } else {

        group.months[monthName].students[studentIdx].attendance[dateIdx] =
            value.trim();
    }

    await persistSchoolData(teacherSchoolData);

    renderTeacherMonthTable(group, monthName);
}


/* =========================================================
   9. FƏNLƏR ÜZRƏ JURNAL
   ========================================================= */

function renderTeacherSubjectTable() {

    const g = teacherSchoolData.find(item => item.id === activeGroupId);

    const table = document.getElementById("teacherJournalTable");

    if (!g || !g.subjects || g.subjects.length === 0) {

        table.innerHTML = `
            <tr>
                <td class="p-4 text-center">
                    Fənn mövcud deyil.
                </td>
            </tr>
        `;

        return;
    }

    if (activeSubjectIdx >= g.subjects.length) {
        activeSubjectIdx = 0;
    }

    const sub = g.subjects[activeSubjectIdx];

    const limit25 = getLimit25(sub.totalHours);
    const warningLimit20 = getWarningLimit20(sub.totalHours);

    document.getElementById("teacherSubViewSelector").innerHTML = `

        <select
            onchange="changeTeacherSubject(parseInt(this.value, 10))"
            class="w-full md:w-80 p-2.5 border-2 border-purple-200 rounded-xl font-bold text-purple-900 bg-purple-50 text-xs sm:text-sm mb-3"
        >

            ${g.subjects.map((s, i) => `
                <option value="${i}" ${i === activeSubjectIdx ? "selected" : ""}>
                    ${escapeHtml(s.name)}
                    (${escapeHtml(s.teacher)} | 25%: ${getLimit25(s.totalHours)})
                </option>
            `).join("")}

        </select>

        <button
            type="button"
            onclick="addNewSubjectDate()"
            class="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl font-bold text-xs cursor-pointer"
        >
            + ${escapeHtml(sub.name)} üçün Tarix Əlavə Et
        </button>
    `;

    let over20Count = 0;

    sub.students.forEach(st => {

        if (!Array.isArray(st.attendance)) {
            st.attendance = [];
        }

        while (st.attendance.length < sub.dates.length) {
            st.attendance.push("+");
        }

        const noteText = getStudentNoteText(
            g,
            st.name,
            st.excuseNote || ""
        );

        const summary = calculateTeacherAbsenceSummary(
            sub.dates,
            st.attendance.slice(0, sub.dates.length),
            noteText
        );

        if (summary.netAbsences > warningLimit20) {
            over20Count++;
        }
    });

    document.getElementById("teacherAlertContainer").innerHTML = `

        <div class="p-3.5 rounded-2xl font-bold text-xs sm:text-sm ${
            over20Count > 0
                ? "bg-red-100 border-2 border-red-400 text-red-800"
                : "bg-green-100 border-2 border-green-300 text-green-800"
        }">

            ${
                over20Count > 0

                ? `Xəbərdarlıq! 20% həddini (${warningLimit20} saat) keçən ${over20Count} tələbə var. (Ümumi limit: ${limit25} saat / 25%)`

                : `Bu fənn üzrə 20% həddini (${warningLimit20} saat) keçən tələbə yoxdur. (Ümumi limit: ${limit25} saat / 25%)`
            }

        </div>
    `;

    let html = `

        <thead>
            <tr class="purple-header text-white text-xs uppercase text-center">

                <th class="p-3 border border-purple-900 w-12">№</th>

                <th class="p-3 border border-purple-900 text-left min-w-[200px]">
                    Soyadı, adı, atasının adı
                </th>
    `;

    sub.dates.forEach(d => {

        html += `
            <th class="p-2 border border-purple-900 w-12">
                ${escapeHtml(d)}
            </th>
        `;
    });

    html += `
                <th class="p-3 border border-purple-900 w-24">
                    CƏMİ QAYIB<br>(LİMİT: ${limit25})
                </th>

            </tr>
        </thead>
        <tbody>
    `;

    sub.students.forEach((student, sIdx) => {

        const att = student.attendance.slice(0, sub.dates.length);

        const noteText = getStudentNoteText(
            g,
            student.name,
            student.excuseNote || ""
        );

        const expulsionText = getStudentExpulsionText(
            g,
            student.name,
            student.expulsionNote || ""
        );

        const isExpelled = expulsionText.trim() !== "";

        // ƏSAS DÜZƏLİŞ: Fənn üzrə qayıblar da düzgün hesablanır.
        const {
            netAbsences,
            excusedAbsences,
            excuseDatesList
        } = calculateTeacherAbsenceSummary(
            sub.dates,
            att,
            noteText
        );

        const isOver20 = netAbsences > warningLimit20;

        html += `
            <tr class="${
                isExpelled
                    ? "bg-slate-100 text-slate-500"
                    : (isOver20 ? "excel-red-alert" : "hover:bg-slate-50")
            } text-center">

                <td class="p-2 border border-slate-200 font-bold">
                    ${sIdx + 1}
                </td>

                <td class="p-2 border border-slate-200 text-left font-semibold">

                    ${escapeHtml(student.name)}

                    ${isExpelled ? `
                        <span class="ml-1 px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">
                            XARİC
                        </span>
                    ` : ""}

                    ${!isExpelled && isOver20 ? "(20%+)" : ""}

                </td>
        `;

        att.forEach((status, dIdx) => {

            const isAbsence = isTeacherAbsence(status);

            const isExcused = isDateExcused(
                sub.dates[dIdx],
                excuseDatesList
            );

            const displayVal = getTeacherAttendanceDisplay(status);

            html += `
                <td class="p-1 border border-slate-200 ${
                    isAbsence
                        ? "bg-red-50"
                        : (isExcused ? "bg-purple-50" : "")
                }">

                    <input
                        type="text"
                        maxlength="2"
                        class="attendance-input ${
                            isAbsence
                                ? "text-red-700 font-bold bg-red-50"
                                : "text-green-700 font-bold"
                        }"
                        value="${escapeHtml(displayVal)}"
                        onchange="updateSubjectAtt(${activeGroupId}, ${activeSubjectIdx}, ${sIdx}, ${dIdx}, this.value)"
                    >

                </td>
            `;
        });

        html += `
                <td class="p-2 border border-slate-200 font-bold">

                    ${netAbsences}

                    ${excusedAbsences > 0 ? `
                        <span class="block text-[10px] text-purple-700 font-normal">
                            (-${excusedAbsences} üzrlü)
                        </span>
                    ` : ""}

                </td>

            </tr>
        `;
    });

    html += `</tbody>`;

    table.innerHTML = html;
}


function changeTeacherSubject(idx) {
    activeSubjectIdx = idx;
    renderTeacherSubjectTable();
}


/* =========================================================
   10. FƏNN DAVAMIYYƏTİNİ YENİLƏ
   ========================================================= */

async function updateSubjectAtt(
    groupId,
    subIdx,
    studentIdx,
    dateIdx,
    value
) {

    const group = teacherSchoolData.find(g => g.id == groupId);

    if (!group) return;

    const cleaned = String(value || "").trim().toLowerCase();

    if (isTeacherAbsence(cleaned)) {

        group.subjects[subIdx].students[studentIdx].attendance[dateIdx] = "-";

    } else if (
        cleaned === "" ||
        cleaned === "·" ||
        cleaned === "+"
    ) {

        group.subjects[subIdx].students[studentIdx].attendance[dateIdx] = "+";

    } else {

        group.subjects[subIdx].students[studentIdx].attendance[dateIdx] =
            value.trim();
    }

    await persistSchoolData(teacherSchoolData);

    renderTeacherSubjectTable();
}


/* =========================================================
   11. FƏNNƏ TARİX ƏLAVƏ ET
   ========================================================= */

async function addNewSubjectDate() {

    const group = teacherSchoolData.find(g => g.id === activeGroupId);

    if (!group || !group.subjects[activeSubjectIdx]) return;

    const sub = group.subjects[activeSubjectIdx];

    const raw = prompt(
        `"${sub.name}" fənni üçün yeni tarix daxil edin (Məs: 05.11):`
    );

    if (!raw) return;

    const formatted = normalizeDateLabel(raw.trim());

    if (!sub.dates.includes(formatted)) {

        sub.dates.push(formatted);

        sub.students.forEach(s => {
            s.attendance.push("+");
        });
    }

    await persistSchoolData(teacherSchoolData);

    renderTeacherSubjectTable();
}


/* =========================================================
   12. GÜNDƏLİK JURNALA TARİX ƏLAVƏ ET
   ========================================================= */

async function addNewDate() {

    const rawDate = prompt(
        `"${selectedMonth}" ayı üçün yeni tarix daxil edin (Məs: 01.12):`
    );

    if (!rawDate) return;

    const cleanInput = rawDate.trim();

    const formattedDate = normalizeDateLabel(cleanInput);

    const detectedMonth = getMonthNameFromDateInput(cleanInput);

    const targetMonth = detectedMonth || selectedMonth;

    const group = teacherSchoolData.find(g => g.id === activeGroupId);

    if (!group) return;

    if (typeof ensureMonthsForGroup === "function") {
        ensureMonthsForGroup(group, targetMonth);
    }

    const monthObj = group.months[targetMonth];

    const isInitialPlaceholder =
        monthObj.dates.length === 1 &&
        (
            (targetMonth === "Dekabr" && monthObj.dates[0] === "01.12") ||
            (targetMonth === "Noyabr" && monthObj.dates[0] === "01.11") ||
            (targetMonth === "Oktyabr" && monthObj.dates[0] === "01.10")
        );

    if (isInitialPlaceholder) {

        monthObj.dates = [formattedDate];

        monthObj.students.forEach(s => {
            s.attendance = ["+"];
        });

    } else if (!monthObj.dates.includes(formattedDate)) {

        monthObj.dates.push(formattedDate);

        monthObj.students.forEach(s => {
            s.attendance.push("+");
        });
    }

    selectedMonth = targetMonth;

    await persistSchoolData(teacherSchoolData);

    selectTeacherMonth(targetMonth);
}


/* =========================================================
   13. QRUP TƏLƏBƏLƏRİ VƏ FƏNN MƏLUMATLARI
   ========================================================= */

function getCurrentGroupStudentsText(group) {

    const baseRoster = typeof getGroupBaseRoster === "function"
        ? getGroupBaseRoster(group)
        : [];

    return (baseRoster || [])
        .map(st => st.name)
        .filter(Boolean)
        .join("\n");
}


function getCurrentGroupSubjectsText(group) {

    const subs = Array.isArray(group?.subjects)
        ? group.subjects
        : [];

    return subs.map(s => {

        const hours = s.totalHours ??
            (s.limit ? Math.round(Number(s.limit) / 0.25) : 72);

        return `${s.name || "Fənn"}, ${s.teacher || "Müəllim"}, ${hours}`;

    }).join("\n");
}


/* =========================================================
   14. QRUP DÜZƏLİŞ MODALI
   ========================================================= */

function openEditGroupModal(groupId) {

    const group = teacherSchoolData.find(
        g => Number(g.id) === Number(groupId)
    );

    if (!group) return;

    editingGroupId = group.id;

    let modal = document.getElementById("editGroupModal");

    if (!modal) {

        document.body.insertAdjacentHTML("beforeend", `

            <div id="editGroupModal"
                class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">

                <div class="bg-white p-6 sm:p-7 rounded-3xl max-w-xl w-full shadow-2xl border border-purple-100 max-h-[90vh] overflow-y-auto">

                    <h3 class="font-black text-purple-950 text-xl mb-5 text-center">
                        Qrup, Şagirdlər və Fənlərdə Düzəliş
                    </h3>

                    <div class="space-y-4 text-xs sm:text-sm font-bold text-slate-800">

                        <div>
                            <label for="egGroupNum" class="block mb-1">
                                Qrup Nömrəsi:
                            </label>
                            <input id="egGroupNum" type="text"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="egName" class="block mb-1">
                                Qrupun Adı:
                            </label>
                            <input id="egName" type="text"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="egPin" class="block mb-1">
                                Giriş Şifrəsi (PIN):
                            </label>
                            <input id="egPin" type="text"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="egStudents" class="block mb-1">
                                Şagird / Tələbə Adları (Hər sətirdə bir ad):
                            </label>
                            <textarea id="egStudents" rows="5"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700"></textarea>
                        </div>

                        <div>
                            <label for="egSubjects" class="block mb-1">
                                Fənlər (Fənn adı, Müəllim adı, Ümumi saat):
                            </label>
                            <textarea id="egSubjects" rows="5"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700"></textarea>
                        </div>

                    </div>

                    <div class="flex gap-3 mt-6">

                        <button type="button"
                            onclick="saveEditGroupSubmit()"
                            class="flex-1 bg-purple-700 text-white font-bold py-3 rounded-xl text-sm">
                            Yadda saxla
                        </button>

                        <button type="button"
                            onclick="closeEditGroupModal()"
                            class="flex-1 bg-slate-100 text-slate-700 font-bold py-3 rounded-xl text-sm">
                            Ləğv et
                        </button>

                    </div>

                </div>
            </div>
        `);

        modal = document.getElementById("editGroupModal");
    }

    document.getElementById("egGroupNum").value = group.groupNum || "";
    document.getElementById("egName").value = group.name || "";
    document.getElementById("egPin").value = group.pin || "";

    document.getElementById("egStudents").value =
        getCurrentGroupStudentsText(group);

    document.getElementById("egSubjects").value =
        getCurrentGroupSubjectsText(group);

    modal.classList.remove("hidden");
}


function closeEditGroupModal() {

    editingGroupId = null;

    const modal = document.getElementById("editGroupModal");

    if (modal) modal.classList.add("hidden");
}


/* =========================================================
   15. QRUP DÜZƏLİŞİNİ YADDA SAXLA
   ========================================================= */

async function saveEditGroupSubmit() {

    try {

        if (editingGroupId === null) return;

        const group = teacherSchoolData.find(
            g => Number(g.id) === Number(editingGroupId)
        );

        if (!group) return;

        const groupNum = document.getElementById("egGroupNum").value.trim();
        const name = document.getElementById("egName").value.trim();
        const pin = document.getElementById("egPin").value.trim();

        const studentsRaw = document.getElementById("egStudents").value.trim();
        const subjectsRaw = document.getElementById("egSubjects").value.trim();

        if (!groupNum || !name || !pin) {
            return alert("Qrup nömrəsi, adı və giriş şifrəsi boş ola bilməz!");
        }

        const studentNames = studentsRaw
            ? studentsRaw.split("\n").map(s => s.trim()).filter(Boolean)
            : [];

        const baseExistingStudents =
            typeof getGroupBaseRoster === "function"
                ? getGroupBaseRoster(group)
                : [];

        const rebuiltBaseStudents =
            typeof rebuildStudentRosterForDates === "function"
                ? rebuildStudentRosterForDates(
                    studentNames,
                    ["+"],
                    baseExistingStudents
                )
                : studentNames.map((sName, idx) => ({
                    id: idx + 1,
                    name: sName.toUpperCase(),
                    excuseNote: "",
                    expulsionNote: "",
                    attendance: ["+"]
                }));

        group.groupNum = groupNum;
        group.name = name;
        group.pin = pin;

        const courseMatch = name.match(/\b\d+\s*-\s*ci\s*kurs\b/i);

        if (courseMatch) {
            group.course = courseMatch[0];
        }

        if (group.months && typeof group.months === "object") {

            Object.keys(group.months).forEach(mName => {

                const mData = group.months[mName] || {
                    dates: [],
                    students: []
                };

                const datesArr = Array.isArray(mData.dates)
                    ? mData.dates
                    : [];

                mData.students =
                    typeof rebuildStudentRosterForDates === "function"
                        ? rebuildStudentRosterForDates(
                            studentNames,
                            datesArr,
                            mData.students
                        )
                        : studentNames.map((sName, idx) => ({
                            id: idx + 1,
                            name: sName.toUpperCase(),
                            excuseNote: "",
                            expulsionNote: "",
                            attendance: Array(datesArr.length).fill("+")
                        }));

                group.months[mName] = mData;
            });
        }

        const existingSubjects = Array.isArray(group.subjects)
            ? group.subjects
            : [];

        const subjectLines = subjectsRaw
            ? subjectsRaw.split("\n").map(s => s.trim()).filter(Boolean)
            : [];

        group.subjects = subjectLines.map((line, sIdx) => {

            const parts = line.split(",").map(p => p.trim());

            const subName = parts[0] || "Fənn";
            const teacherName = parts[1] || "Müəllim";
            const hours = parseInt(parts[2], 10) || 72;

            const prevSub = existingSubjects[sIdx] ||
                existingSubjects.find(
                    s => normalizeName(s.name) === normalizeName(subName)
                );

            const datesArr =
                Array.isArray(prevSub?.dates) && prevSub.dates.length > 0
                    ? [...prevSub.dates]
                    : ["15.09"];

            const studentsForSub =
                typeof rebuildStudentRosterForDates === "function"
                    ? rebuildStudentRosterForDates(
                        studentNames,
                        datesArr,
                        prevSub?.students || rebuiltBaseStudents
                    )
                    : studentNames.map((sName, idx) => ({
                        id: idx + 1,
                        name: sName.toUpperCase(),
                        excuseNote: "",
                        expulsionNote: "",
                        attendance: Array(datesArr.length).fill("+")
                    }));

            return {
                name: subName,
                teacher: teacherName,
                totalHours: hours,
                limit: Math.round(hours * 0.25),
                dates: datesArr,
                students: studentsForSub
            };
        });

        if (typeof ensureMonthsForGroup === "function") {
            ensureMonthsForGroup(group, selectedMonth);
        }

        await persistSchoolData(teacherSchoolData);

        closeEditGroupModal();
        renderTeacherGroups();

        alert("Qrup məlumatları yadda saxlanıldı!");

    } catch (err) {

        console.error("Qrup düzəliş xətası:", err);

        alert("Düzəliş yadda saxlanılarkən xəta baş verdi: " + err.message);
    }
}


/* =========================================================
   16. YENİ QRUP MODALI
   ========================================================= */

function openNewGroupModal() {

    let modal = document.getElementById("newGroupModal");

    if (!modal) {

        document.body.insertAdjacentHTML("beforeend", `

            <div id="newGroupModal"
                class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">

                <div class="bg-white p-6 sm:p-7 rounded-3xl max-w-xl w-full shadow-2xl border border-purple-100 max-h-[90vh] overflow-y-auto">

                    <h3 class="font-black text-purple-950 text-xl mb-5 text-center">
                        Yeni Qrup / İxtisas Yaratmaq
                    </h3>

                    <div class="space-y-4 text-xs sm:text-sm font-bold text-slate-800">

                        <div>
                            <label for="ngPin" class="block mb-1">
                                1. Müəllim Giriş Şifrəsi (PIN):
                            </label>
                            <input id="ngPin" type="text" placeholder="Məsələn: 1234"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="ngGroupNum" class="block mb-1">
                                2. Qrup Nömrəsi:
                            </label>
                            <input id="ngGroupNum" type="text" placeholder="Məsələn: Qrup № 040101"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="ngEduType" class="block mb-1">
                                3. Təhsil Növü:
                            </label>
                            <select id="ngEduType"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-800 bg-white">
                                <option value="YTP">YTP</option>
                                <option value="İlkin və Texniki Peşə">
                                    İlkin və Texniki Peşə
                                </option>
                            </select>
                        </div>

                        <div>
                            <label for="ngName" class="block mb-1">
                                4. Qrupun Adı (İxtisas, illik, kurs):
                            </label>
                            <input id="ngName" type="text"
                                placeholder="Məsələn: İT Sistemləri 4 illik - 1-ci kurs"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700">
                        </div>

                        <div>
                            <label for="ngStudents" class="block mb-1">
                                5. Tələbələrin Siyahısı (Hər sətirdə bir tələbə):
                            </label>
                            <textarea id="ngStudents" rows="4"
                                placeholder="Əliyev Həsən&#10;Məmmədova Aytən"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700"></textarea>
                        </div>

                        <div>
                            <label for="ngSubjects" class="block mb-1">
                                6. Fənlər, Müəllimlər və Saatlar:
                            </label>

                            <p class="text-[11px] font-normal text-slate-500 mb-1.5">
                                Hər sətirdə: Fənn adı, Müəllim adı, Ümumi saat
                            </p>

                            <textarea id="ngSubjects" rows="4"
                                placeholder="Riyaziyyat, Nərmin, 150&#10;Azərbaycan dili, Sevda, 114&#10;İnformatika, Ammar, 72"
                                class="w-full p-2.5 border-2 border-purple-200 rounded-xl font-normal text-slate-700"></textarea>
                        </div>

                    </div>

                    <div class="flex gap-3 mt-6">

                        <button type="button"
                            onclick="createNewGroupSubmit()"
                            class="flex-1 bg-purple-700 hover:bg-purple-800 text-white font-bold py-3 rounded-xl text-sm">
                            Yarat
                        </button>

                        <button type="button"
                            onclick="closeNewGroupModal()"
                            class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl text-sm">
                            Ləğv et
                        </button>

                    </div>

                </div>
            </div>
        `);

        modal = document.getElementById("newGroupModal");
    }

    modal.classList.remove("hidden");
}


function closeNewGroupModal() {

    const modal = document.getElementById("newGroupModal");

    if (modal) modal.classList.add("hidden");
}


/* =========================================================
   17. YENİ QRUP YARAT
   ========================================================= */

async function createNewGroupSubmit() {

    try {

        const pin = document.getElementById("ngPin").value.trim();

        const groupNum = document.getElementById("ngGroupNum").value.trim();

        const eduType = (
            document.getElementById("ngEduType")?.value || "YTP"
        ).trim();

        const name = document.getElementById("ngName").value.trim();

        const studentsRaw = document.getElementById("ngStudents").value.trim();

        const subjectsRaw = document.getElementById("ngSubjects").value.trim();

        if (!pin || !groupNum || !name || !studentsRaw || !subjectsRaw) {
            return alert("Zəhmət olmasa bütün əsas xanaları doldurun!");
        }

        const studentNames = studentsRaw
            .split("\n")
            .map(s => s.trim())
            .filter(Boolean);

        const studentObjects = studentNames.map((sName, idx) => ({
            id: idx + 1,
            name: sName.toUpperCase(),
            excuseNote: "",
            expulsionNote: "",
            attendance: ["+"]
        }));

        const subjectsObjects = subjectsRaw
            .split("\n")
            .map(s => s.trim())
            .filter(Boolean)
            .map(line => {

                const parts = line.split(",").map(p => p.trim());

                const subName = parts[0] || "Fənn";
                const teacherName = parts[1] || "Müəllim";
                const hours = parseInt(parts[2], 10) || 72;

                if (typeof makeSubject === "function") {

                    const sub = makeSubject(
                        subName,
                        hours,
                        teacherName,
                        ["15.09"],
                        studentObjects
                    );

                    sub.students = JSON.parse(JSON.stringify(studentObjects));

                    return sub;
                }

                return {
                    name: subName,
                    teacher: teacherName,
                    totalHours: hours,
                    limit: Math.round(hours * 0.25),
                    dates: ["15.09"],
                    students: JSON.parse(JSON.stringify(studentObjects))
                };
            });

        const newId = teacherSchoolData.length > 0
            ? Math.max(...teacherSchoolData.map(g => Number(g.id) || 0)) + 1
            : 1;

        const courseMatch = name.match(/\b\d+\s*-\s*ci\s*kurs\b/i);

        const courseValue = courseMatch
            ? courseMatch[0]
            : "1-ci kurs";

        const newGroup = {

            id: newId,
            pin,
            name,
            groupNum,
            course: courseValue,
            eduType,
            sinifRehberi: "",
            usta: "",
            subjects: subjectsObjects,

            months: {

                "Sentyabr": {
                    dates: ["15.09"],
                    students: JSON.parse(JSON.stringify(studentObjects))
                },

                "Oktyabr": {
                    dates: ["01.10"],
                    students: JSON.parse(JSON.stringify(studentObjects))
                },

                "Noyabr": {
                    dates: ["01.11"],
                    students: JSON.parse(JSON.stringify(studentObjects))
                }

            }
        };

        if (typeof ensureMonthsForGroup === "function") {
            ensureMonthsForGroup(newGroup, selectedMonth);
        }

        teacherSchoolData.push(newGroup);

        await persistSchoolData(teacherSchoolData);

        closeNewGroupModal();

        renderTeacherGroups();

        alert("Yeni qrup uğurla yaradıldı!");

    } catch (err) {

        console.error("Qrup yaratma xətası:", err);

        alert("Qrup yaradılarkən xəta baş verdi: " + err.message);
    }
}
