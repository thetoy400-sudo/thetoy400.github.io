-- Cloudflare D1 Database Schema for Hatchery Egg Tray Dispatch System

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

CREATE INDEX IF NOT EXISTS idx_dispatch_date ON daily_dispatches(dispatch_date);
