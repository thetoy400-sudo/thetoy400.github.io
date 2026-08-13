/**
 * Cloudflare Pages Function - Auto Database Initializer
 */
export async function onRequest(context) {
  const { env } = context;

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, error: "Cloudflare D1 Database binding 'DB' not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  try {
    await env.DB.exec(`
      CREATE TABLE IF NOT EXISTS daily_dispatches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dispatch_date TEXT NOT NULL,
        flock_id INTEGER NOT NULL,
        house_id INTEGER NOT NULL,
        breeder_age TEXT NOT NULL,
        total_eggs INTEGER NOT NULL,
        avg_weight REAL DEFAULT 0,
        tray_type TEXT NOT NULL,
        capacity INTEGER NOT NULL,
        full_trays INTEGER NOT NULL,
        remainder_eggs INTEGER NOT NULL,
        total_trays INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    return new Response(JSON.stringify({ success: true, message: "Cloudflare D1 database initialized" }), {
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
}
