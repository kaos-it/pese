require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const { getSupabase } = require("./config/supabase");

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PIN = process.env.ADMIN_PIN || "1234";
const LOCAL_DB_FILE = path.join(__dirname, "config", "local-groups.json");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

function readLocalGroups() {
    try {
        if (!fs.existsSync(LOCAL_DB_FILE)) return [];
        const raw = fs.readFileSync(LOCAL_DB_FILE, "utf8");
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
        console.error("Lokal fayldan oxuma xətası:", err.message);
        return [];
    }
}

function writeLocalGroups(groups) {
    try {
        fs.mkdirSync(path.dirname(LOCAL_DB_FILE), { recursive: true });
        fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(groups, null, 2), "utf8");
    } catch (err) {
        console.error("Lokal fayla yazma xətası:", err.message);
    }
}

function normalizeRowToGroup(row) {
    if (row && row.data && typeof row.data === "object") {
        return {
            ...row.data,
            id: Number(row.data.id || row.id),
            pin: row.data.pin ?? row.pin,
            name: row.data.name ?? row.name,
            groupNum: row.data.groupNum ?? row.group_num,
            course: row.data.course ?? row.course ?? "1-ci kurs",
            eduType: row.data.eduType ?? row.edu_type ?? "YTP",
            sinifRehberi: row.data.sinifRehberi ?? row.sinif_rehberi ?? "",
            usta: row.data.usta ?? row.usta ?? ""
        };
    }
    return row;
}

async function getAllGroups() {
    const supabase = getSupabase();
    if (!supabase) {
        return readLocalGroups();
    }

    const { data, error } = await supabase
        .from("groups")
        .select("*")
        .order("id", { ascending: true });

    if (error) {
        console.error("Supabase oxuma xətası:", error.message);
        return readLocalGroups();
    }

    const list = (data || []).map(normalizeRowToGroup);
    writeLocalGroups(list);
    return list;
}

async function saveAllGroups(groups) {
    const safeList = Array.isArray(groups) ? groups : [];
    writeLocalGroups(safeList);

    const supabase = getSupabase();
    if (!supabase) return;

    const rows = safeList.map(group => ({
        id: Number(group.id),
        pin: String(group.pin || ""),
        name: String(group.name || ""),
        group_num: String(group.groupNum || ""),
        course: String(group.course || "1-ci kurs"),
        edu_type: String(group.eduType || "YTP"),
        sinif_rehberi: String(group.sinifRehberi || ""),
        usta: String(group.usta || ""),
        data: group,
        updated_at: new Date().toISOString()
    }));

    const { data: existingRows, error: fetchErr } = await supabase
        .from("groups")
        .select("id");

    if (fetchErr) {
        throw new Error(fetchErr.message);
    }

    const incomingIds = new Set(rows.map(r => Number(r.id)));
    const idsToDelete = (existingRows || [])
        .map(r => Number(r.id))
        .filter(id => !incomingIds.has(id));

    if (idsToDelete.length > 0) {
        const { error: delErr } = await supabase
            .from("groups")
            .delete()
            .in("id", idsToDelete);

        if (delErr) {
            throw new Error(delErr.message);
        }
    }

    if (rows.length > 0) {
        const { error: upsertErr } = await supabase
            .from("groups")
            .upsert(rows, { onConflict: "id" });

        if (upsertErr) {
            throw new Error(upsertErr.message);
        }
    }
}

// Səhifə marşrutları
app.get("/", (req, res) => {
    res.render("index", { title: "LDPTM - Giriş" });
});

app.get("/admin", (req, res) => {
    res.render("admin", { title: "LDPTM - İnzibati Heyət" });
});

app.get("/teacher", (req, res) => {
    res.render("teacher", { title: "LDPTM - Müəllim və Ustalar" });
});

// Yoxlama marşrutu
app.get("/api/health", async (req, res) => {
    const supabase = getSupabase();
    if (!supabase) {
        return res.json({
            ok: true,
            supabase: false,
            storage: "local-json"
        });
    }

    const { error } = await supabase.from("groups").select("id").limit(1);
    if (error) {
        return res.status(500).json({
            ok: false,
            supabase: false,
            message: error.message
        });
    }

    return res.json({
        ok: true,
        supabase: true,
        storage: "supabase-postgres"
    });
});

// API marşrutları
app.post("/api/auth/admin", (req, res) => {
    const { pin } = req.body || {};
    if (String(pin || "").trim() === String(ADMIN_PIN)) {
        return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, message: "Yanlış şifrə!" });
});

app.post("/api/auth/group", async (req, res) => {
    try {
        const { groupId, pin } = req.body || {};
        const groups = await getAllGroups();
        const group = groups.find(g => Number(g.id) === Number(groupId));
        if (group && String(group.pin || "") === String(pin || "").trim()) {
            return res.json({ ok: true });
        }
        return res.status(401).json({ ok: false, message: "Yanlış ixtisas şifrəsi!" });
    } catch (err) {
        return res.status(500).json({ ok: false, message: "Server xətası." });
    }
});

app.get("/api/groups", async (req, res) => {
    try {
        const groups = await getAllGroups();
        res.json({ ok: true, groups });
    } catch (err) {
        res.status(500).json({ ok: false, message: "Məlumatlar oxunarkən xəta baş verdi." });
    }
});

app.put("/api/groups", async (req, res) => {
    try {
        const { groups } = req.body || {};
        if (!Array.isArray(groups)) {
            return res.status(400).json({ ok: false, message: "Qrup massivi düzgün deyil." });
        }
        await saveAllGroups(groups);
        res.json({ ok: true, groups });
    } catch (err) {
        console.error("PUT /api/groups xətası:", err.message);
        res.status(500).json({ ok: false, message: "Məlumatlar yadda saxlanılarkən xəta baş verdi." });
    }
});

const server = app.listen(PORT, HOST, () => {
    const baseUrl = process.env.APP_URL || `http://localhost:${PORT}`;
    console.log(`Server işləyir (${HOST}:${PORT}) -> ${baseUrl}`);
});

server.on("error", (err) => {
    console.error("Server başlatma xətası:", err.message);
    process.exit(1);
});

function shutdown(signal) {
    console.log(`${signal} alındı, server bağlanır...`);
    server.close(() => {
        process.exit(0);
    });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));