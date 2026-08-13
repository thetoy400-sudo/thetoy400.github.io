/**
 * Cloudflare Pages Function - Daily Dispatches API Endpoint (Cloudflare D1)
 */

export async function onRequestGet(context) {
  const { env } = context;

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, mode: "local", message: "No Cloudflare D1 binding" }), {
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  try {
    const { results } = await env.DB.prepare(
      `SELECT * FROM daily_dispatches ORDER BY dispatch_date DESC, id ASC`
    ).all();

    // Group records by dispatch_date
    const grouped = {};
    results.forEach(row => {
      const d = row.dispatch_date;
      if (!grouped[d]) {
        grouped[d] = {
          id: row.id,
          date: d,
          savedAt: row.created_at,
          totalItems: 0,
          totalEggs: 0,
          totalCM: 0,
          totalHT: 0,
          totalPR: 0,
          totalAllTrays: 0,
          items: []
        };
      }

      const item = {
        id: row.id,
        date: row.dispatch_date,
        flock: String(row.flock_id),
        house: String(row.house_id),
        age: row.breeder_age,
        totalEggs: row.total_eggs,
        avgWeight: row.avg_weight,
        trayKey: row.tray_type,
        trayName: `ถาด ${row.tray_type}`,
        capacity: row.capacity,
        fullTrays: row.full_trays,
        remainder: row.remainder_eggs,
        totalTrays: row.total_trays
      };

      grouped[d].items.push(item);
      grouped[d].totalItems += 1;
      grouped[d].totalEggs += row.total_eggs;

      if (row.tray_type === 'CM') grouped[d].totalCM += row.total_trays;
      if (row.tray_type === 'HT') grouped[d].totalHT += row.total_trays;
      if (row.tray_type === 'PR') grouped[d].totalPR += row.total_trays;
      grouped[d].totalAllTrays += row.total_trays;
    });

    const historyArray = Object.values(grouped);

    return new Response(JSON.stringify({ success: true, mode: "d1", data: historyArray }), {
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, message: "No Cloudflare D1 database bound" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  try {
    const body = await request.json();
    const { date, items } = body;

    if (!date || !Array.isArray(items) || items.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "Invalid payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    // Delete existing records for this date first (to update/override)
    await env.DB.prepare(`DELETE FROM daily_dispatches WHERE dispatch_date = ?`).bind(date).run();

    // Insert new items
    const stmt = env.DB.prepare(`
      INSERT INTO daily_dispatches (
        dispatch_date, flock_id, house_id, breeder_age, total_eggs, avg_weight,
        tray_type, capacity, full_trays, remainder_eggs, total_trays
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const batchStatements = items.map(item => stmt.bind(
      date,
      parseInt(item.flock) || 1,
      parseInt(item.house) || 1,
      item.age,
      parseInt(item.totalEggs) || 0,
      parseFloat(item.avgWeight) || 0,
      item.trayKey,
      item.capacity,
      item.fullTrays,
      item.remainder,
      item.totalTrays
    ));

    await env.DB.batch(batchStatements);

    return new Response(JSON.stringify({ success: true, message: `Saved ${items.length} items to Cloudflare D1 database` }), {
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
}

export async function onRequestDelete(context) {
  const { env, request } = context;

  if (!env.DB) {
    return new Response(JSON.stringify({ success: false, message: "No D1 bound" }), { status: 500 });
  }

  try {
    const url = new URL(request.url);
    const dateParam = url.searchParams.get("date");
    const allParam = url.searchParams.get("all");

    if (allParam === "true") {
      await env.DB.prepare(`DELETE FROM daily_dispatches`).run();
      return new Response(JSON.stringify({ success: true, message: "All D1 records deleted" }));
    } else if (dateParam) {
      await env.DB.prepare(`DELETE FROM daily_dispatches WHERE dispatch_date = ?`).bind(dateParam).run();
      return new Response(JSON.stringify({ success: true, message: `Deleted D1 records for ${dateParam}` }));
    }

    return new Response(JSON.stringify({ success: false, error: "Missing date or all parameter" }), { status: 400 });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), { status: 500 });
  }
}
