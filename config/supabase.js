const { createClient } = require("@supabase/supabase-js");

let supabaseClient = null;

function getSupabase() {
    if (supabaseClient) return supabaseClient;

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;

    if (!url || !key) {
        console.warn("SUPABASE_URL və ya SUPABASE_KEY tapılmadı. Lokal JSON fallback işləyəcək.");
        return null;
    }

    supabaseClient = createClient(url, key, {
        auth: { persistSession: false }
    });

    console.log("Supabase bağlantısı hazırlandı.");
    return supabaseClient;
}

module.exports = { getSupabase };