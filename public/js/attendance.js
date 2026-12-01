const MONTH_NAMES_AZ = [
    "Yanvar", "Fevral", "Mart", "Aprel", "May", "İyun",
    "İyul", "Avqust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"
];
const STORAGE_KEY_LDPTM = "ldptm_school_data_v2";

function getCurrentMonthName() {
    const d = new Date();
    return MONTH_NAMES_AZ[d.getMonth()];
}

function getMonthNameFromDateInput(dateStr) {
    const clean = String(dateStr || "").trim();
    const match = clean.match(/\b\d{1,2}[./-](\d{1,2})(?:[./-]\d{2,4})?\b/);
    if (!match) return null;
    const monthNum = parseInt(match[1], 10);
    if (monthNum >= 1 && monthNum <= 12) {
        return MONTH_NAMES_AZ[monthNum - 1];
    }
    return null;
}

function normalizeDateLabel(dateStr) {
    const clean = String(dateStr || "").trim();
    const match = clean.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
    if (!match) return clean;
    const day = String(parseInt(match[1], 10)).padStart(2, "0");
    const month = String(parseInt(match[2], 10)).padStart(2, "0");
    return `${day}.${month}`;
}

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function buildStudentTemplateList(sourceStudents, dateCount) {
    const baseList = Array.isArray(sourceStudents) ? sourceStudents : [];
    const safeDateCount = Math.max(1, Number(dateCount) || 1);

    return baseList.map((st, idx) => ({
        id: st.id || idx + 1,
        name: st.name,
        excuseNote: st.excuseNote || "",
        expulsionNote: st.expulsionNote || "",
        attendance: Array(safeDateCount).fill("+")
    }));
}

function createEmptySubjectStudents(dateCount = 1, sourceStudents = []) {
    return buildStudentTemplateList(sourceStudents, dateCount);
}

function makeSubject(name, totalHours, teacher, dates = [], students = []) {
    const safeDates = Array.isArray(dates) ? [...dates] : [];
    return {
        name,
        totalHours,
        limit: Math.round((Number(totalHours) || 0) * 0.25),
        teacher,
        dates: safeDates,
        students: createEmptySubjectStudents(safeDates.length, students)
    };
}

function getLimit25(totalHours) {
    return Math.round((Number(totalHours) || 0) * 0.25);
}

function getWarningLimit20(totalHours) {
    return Math.round((Number(totalHours) || 0) * 0.20);
}

function getGroupBaseRoster(group) {
    if (group && group.months && typeof group.months === "object") {
        for (const mData of Object.values(group.months)) {
            if (mData && Array.isArray(mData.students) && mData.students.length > 0) {
                return mData.students;
            }
        }
    }
    if (group && Array.isArray(group.subjects)) {
        for (const sub of group.subjects) {
            if (sub && Array.isArray(sub.students) && sub.students.length > 0) {
                return sub.students;
            }
        }
    }
    return [];
}

function ensureMonthsForGroup(group, targetMonthName = null) {
    if (!group) return;
    if (!group.months || typeof group.months !== "object") {
        group.months = {};
    }

    const baseRoster = getGroupBaseRoster(group);
    const monthsToEnsure = [];

    if (targetMonthName && !monthsToEnsure.includes(targetMonthName)) {
        monthsToEnsure.push(targetMonthName);
    }

    monthsToEnsure.forEach(mName => {
        if (!group.months[mName]) {
            group.months[mName] = {
                dates: [],
                students: buildStudentTemplateList(baseRoster, 1)
            };
        } else {
            if (!Array.isArray(group.months[mName].dates)) {
                group.months[mName].dates = [];
            }
            const dLen = Math.max(1, group.months[mName].dates.length);
            const currentSt = group.months[mName].students;
            if (!Array.isArray(currentSt)) {
                group.months[mName].students = buildStudentTemplateList(baseRoster, dLen);
            } else {
                group.months[mName].students = currentSt.map((st, idx) => {
                    const att = Array.isArray(st.attendance) ? [...st.attendance] : [];
                    while (att.length < dLen) att.push("+");
                    return {
                        id: st.id || idx + 1,
                        name: st.name,
                        excuseNote: st.excuseNote || "",
                        expulsionNote: st.expulsionNote || "",
                        attendance: att.slice(0, dLen).map(v => (!v || String(v).trim() === "" || String(v).trim() === "·") ? "+" : v)
                    };
                });
            }
        }
    });
}

function normalizeName(str) {
    return String(str || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function extractDatesFromNote(noteStr) {
    if (!noteStr || typeof noteStr !== "string") return [];
    const matches = noteStr.match(/\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/g);
    if (!matches) return [];
    return Array.from(new Set(matches.map(d => normalizeDateLabel(d.trim()))));
}

function isDateExcused(dateLabel, excuseDatesList) {
    const cleanLabel = normalizeDateLabel(String(dateLabel || "").trim());
    if (!cleanLabel) return false;
    if (excuseDatesList.includes(cleanLabel)) return true;
    const baseDayMatch = cleanLabel.match(/^\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?/);
    if (baseDayMatch && excuseDatesList.includes(normalizeDateLabel(baseDayMatch[0]))) {
        return true;
    }
    return false;
}

function isAbsenceMark(val) {
    if (!val) return false;
    const clean = String(val).trim().toLowerCase();
    return clean === "-" || clean === "q" || clean.startsWith("-");
}

function getTeacherDisplayCell(status) {
    const clean = String(status || "").trim();
    if (!clean || clean === "·") return "+";
    if (clean === "+") return "+";
    if (clean === "-" || clean.toLowerCase() === "q") return "-";
    return clean;
}

function getStudentNoteText(group, studentName, fallbackNote = "") {
    if (fallbackNote && fallbackNote.trim() !== "") return fallbackNote.trim();
    const target = normalizeName(studentName);
    if (group && group.subjects) {
        for (const sub of group.subjects) {
            if (!sub || !Array.isArray(sub.students)) continue;
            const found = sub.students.find(st => normalizeName(st.name) === target);
            if (found && found.excuseNote && found.excuseNote.trim() !== "") {
                return found.excuseNote.trim();
            }
        }
    }
    if (group && group.months) {
        for (const mData of Object.values(group.months)) {
            if (!mData || !Array.isArray(mData.students)) continue;
            const found = mData.students.find(st => normalizeName(st.name) === target);
            if (found && found.excuseNote && found.excuseNote.trim() !== "") {
                return found.excuseNote.trim();
            }
        }
    }
    return "";
}

function getStudentExpulsionText(group, studentName, fallbackNote = "") {
    if (fallbackNote && fallbackNote.trim() !== "") return fallbackNote.trim();
    const target = normalizeName(studentName);
    if (group && group.subjects) {
        for (const sub of group.subjects) {
            if (!sub || !Array.isArray(sub.students)) continue;
            const found = sub.students.find(st => normalizeName(st.name) === target);
            if (found && found.expulsionNote && found.expulsionNote.trim() !== "") {
                return found.expulsionNote.trim();
            }
        }
    }
    if (group && group.months) {
        for (const mData of Object.values(group.months)) {
            if (!mData || !Array.isArray(mData.students)) continue;
            const found = mData.students.find(st => normalizeName(st.name) === target);
            if (found && found.expulsionNote && found.expulsionNote.trim() !== "") {
                return found.expulsionNote.trim();
            }
        }
    }
    return "";
}

function calculateNetAbsences(datesArr, attendanceArr, noteText) {
    const excuseDatesList = extractDatesFromNote(noteText);
    let rawAbsences = 0;
    let excusedAbsences = 0;

    for (let i = 0; i < datesArr.length; i++) {
        const dateLabel = String(datesArr[i] || "").trim();
        const status = attendanceArr[i] || "";
        if (isAbsenceMark(status)) {
            rawAbsences++;
            if (isDateExcused(dateLabel, excuseDatesList)) {
                excusedAbsences++;
            }
        }
    }

    const netAbsences = Math.max(0, rawAbsences - excusedAbsences);
    return { rawAbsences, excusedAbsences, netAbsences, excuseDatesList };
}

function collectOver20Alerts(schoolData) {
    const alerts = [];
    (schoolData || []).forEach(group => {
        if (!group || !Array.isArray(group.subjects)) return;
        const groupLabel = `${group.name}${group.groupNum ? ` (${group.groupNum})` : ""}`;

        group.subjects.forEach(sub => {
            if (!sub || !Array.isArray(sub.students)) return;
            const dates = Array.isArray(sub.dates) ? sub.dates : [];
            const warningLimit20 = getWarningLimit20(sub.totalHours);

            sub.students.forEach(student => {
                const currentAttendances = Array.isArray(student.attendance)
                    ? student.attendance.slice(0, dates.length)
                    : [];
                const noteText = getStudentNoteText(group, student.name, student.excuseNote || "");
                const { netAbsences } = calculateNetAbsences(dates, currentAttendances, noteText);

                if (netAbsences > warningLimit20) {
                    alerts.push({
                        studentName: student.name,
                        groupLabel,
                        subjectName: sub.name,
                        netAbsences,
                        warningLimit20
                    });
                }
            });
        });
    });
    return alerts;
}

function syncStudentNoteAcrossGroup(group, studentName, newNoteStr) {
    const cleanTargetName = normalizeName(studentName);
    if (group.subjects) {
        group.subjects.forEach(sub => {
            if (!Array.isArray(sub.students)) return;
            sub.students.forEach(st => {
                if (normalizeName(st.name) === cleanTargetName) {
                    st.excuseNote = newNoteStr;
                }
            });
        });
    }
    if (group.months) {
        Object.values(group.months).forEach(mData => {
            if (!mData || !Array.isArray(mData.students)) return;
            mData.students.forEach(st => {
                if (normalizeName(st.name) === cleanTargetName) {
                    st.excuseNote = newNoteStr;
                }
            });
        });
    }
}

function syncStudentExpulsionAcrossGroup(group, studentName, newExpulsionStr) {
    const cleanTargetName = normalizeName(studentName);
    if (group.subjects) {
        group.subjects.forEach(sub => {
            if (!Array.isArray(sub.students)) return;
            sub.students.forEach(st => {
                if (normalizeName(st.name) === cleanTargetName) {
                    st.expulsionNote = newExpulsionStr;
                }
            });
        });
    }
    if (group.months) {
        Object.values(group.months).forEach(mData => {
            if (!mData || !Array.isArray(mData.students)) return;
            mData.students.forEach(st => {
                if (normalizeName(st.name) === cleanTargetName) {
                    st.expulsionNote = newExpulsionStr;
                }
            });
        });
    }
}

function rebuildStudentRosterForDates(studentNames, datesArr, existingStudents) {
    const existingList = Array.isArray(existingStudents) ? existingStudents : [];
    const usedIndices = new Set();

    return studentNames.map((rawName, idx) => {
        const cleanUpperName = rawName.trim().toUpperCase();
        const normTarget = normalizeName(cleanUpperName);

        let matched = existingList.find((st, eIdx) => !usedIndices.has(eIdx) && normalizeName(st.name) === normTarget);
        if (!matched && existingList[idx] && !usedIndices.has(idx)) {
            matched = existingList[idx];
        }
        if (matched) {
            const mIdx = existingList.indexOf(matched);
            if (mIdx !== -1) usedIndices.add(mIdx);
        }

        const att = Array.isArray(matched && matched.attendance) ? [...matched.attendance] : [];
        while (att.length < datesArr.length) att.push("+");

        return {
            id: (matched && matched.id) || idx + 1,
            name: cleanUpperName,
            excuseNote: (matched && matched.excuseNote) || "",
            expulsionNote: (matched && matched.expulsionNote) || "",
            attendance: att.slice(0, datesArr.length).map(v => (!v || String(v).trim() === "" || String(v).trim() === "·") ? "+" : v)
        };
    });
}

async function loadSchoolData() {
    try {
        const res = await fetch("/api/groups");
        if (res.ok) {
            const data = await res.json();
            if (data.ok && Array.isArray(data.groups)) {
                localStorage.setItem(STORAGE_KEY_LDPTM, JSON.stringify(data.groups));
                return data.groups;
            }
        }
    } catch (e) {
        console.warn("API-dən oxuma mümkün olmadı, localStorage istifadə edilir:", e);
    }

    try {
        const raw = localStorage.getItem(STORAGE_KEY_LDPTM);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed;
            }
        }
    } catch (e) {
        console.warn("localStorage oxuma xətası:", e);
    }

    return [];
}

async function persistSchoolData(groups) {
    const list = Array.isArray(groups) ? groups : [];
    try {
        localStorage.setItem(STORAGE_KEY_LDPTM, JSON.stringify(list));
    } catch (e) {
        console.warn("localStorage yazma xətası:", e);
    }

    try {
        await fetch("/api/groups", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ groups: list })
        });
    } catch (e) {
        console.warn("API-yə yazma xətası:", e);
    }
}

function exportSchoolDataJSON(groups) {
    const dataStr = JSON.stringify(groups || [], null, 2);
    const blob = new Blob([dataStr], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ldptm_davamiyyet_${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}