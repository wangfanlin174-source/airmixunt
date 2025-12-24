const path = require("path");
const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");

const app = express();
const PORT = process.env.PORT || 5174;

const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
  : [];
const corsOptions = corsOrigins.length ? { origin: corsOrigins, credentials: true } : undefined;
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

const dbFile = process.env.DB_PATH || path.join(__dirname, "focusflow.db");
const db = new Database(dbFile);

const nowISO = () => new Date().toISOString();
const dateKey = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const ensureTables = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      pin TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      color TEXT,
      goal_per_week INTEGER DEFAULT 4,
      goal_mode TEXT DEFAULT 'weekly',
      goal_streak_target INTEGER DEFAULT 7,
      tags TEXT,
      reminder_time TEXT,
      pinned INTEGER DEFAULT 0,
      archived INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      habit_id TEXT NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      mood_level INTEGER DEFAULT 3,
      created_at TEXT NOT NULL,
      UNIQUE(habit_id, date),
      FOREIGN KEY (habit_id) REFERENCES habits (id) ON DELETE CASCADE
    );
  `);
};

ensureTables();

db.pragma("journal_mode = WAL");

const ensureColumns = () => {
  const cols = db.prepare("PRAGMA table_info(habits)").all().map((c) => c.name);
  if (!cols.includes("user_id")) {
    db.exec("ALTER TABLE habits ADD COLUMN user_id TEXT");
  }
  if (!cols.includes("goal_per_week")) {
    db.exec("ALTER TABLE habits ADD COLUMN goal_per_week INTEGER DEFAULT 4");
  }
  if (!cols.includes("goal_mode")) {
    db.exec("ALTER TABLE habits ADD COLUMN goal_mode TEXT DEFAULT 'weekly'");
  }
  if (!cols.includes("goal_streak_target")) {
    db.exec("ALTER TABLE habits ADD COLUMN goal_streak_target INTEGER DEFAULT 7");
  }
  if (!cols.includes("tags")) {
    db.exec("ALTER TABLE habits ADD COLUMN tags TEXT");
  }
  if (!cols.includes("reminder_time")) {
    db.exec("ALTER TABLE habits ADD COLUMN reminder_time TEXT");
  }
  if (!cols.includes("pinned")) {
    db.exec("ALTER TABLE habits ADD COLUMN pinned INTEGER DEFAULT 0");
  }

  const checkCols = db.prepare("PRAGMA table_info(checkins)").all().map((c) => c.name);
  if (!checkCols.includes("user_id")) {
    db.exec("ALTER TABLE checkins ADD COLUMN user_id TEXT");
  }
  if (!checkCols.includes("mood_level")) {
    db.exec("ALTER TABLE checkins ADD COLUMN mood_level INTEGER DEFAULT 3");
  }
};

ensureColumns();

const ensureDefaultUser = () => {
  const exist = db.prepare("SELECT id FROM users WHERE id = ?").get("default");
  if (!exist) {
    db.prepare("INSERT INTO users (id, name, pin, created_at) VALUES (?, ?, ?, ?)")
      .run("default", "默认用户", "0000", nowISO());
  }
  db.prepare("UPDATE habits SET user_id = ? WHERE user_id IS NULL OR user_id = ''").run("default");
  db.prepare("UPDATE checkins SET user_id = ? WHERE user_id IS NULL OR user_id = ''").run("default");
};

ensureDefaultUser();

const uid = () => {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `h_${Math.random().toString(16).slice(2)}_${Date.now()}`;
};

const normalizeGoal = (value) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 4;
  return Math.min(7, Math.max(1, n));
};

const normalizeGoalMode = (value) => {
  const v = String(value || "").toLowerCase();
  return v === "streak" ? "streak" : "weekly";
};

const normalizeGoalStreak = (value) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 7;
  return Math.min(365, Math.max(3, n));
};

const normalizeTags = (value) => {
  const arr = Array.isArray(value)
    ? value
    : String(value || "")
      .split(/[，,]/)
      .map((t) => t.trim())
      .filter(Boolean);
  const unique = Array.from(new Set(arr));
  return unique.slice(0, 6);
};

const serializeTags = (tags) => JSON.stringify(normalizeTags(tags));

const parseTags = (raw) => {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch (_) {
    return String(raw)
      .split(/[，,]/)
      .map((t) => t.trim())
      .filter(Boolean);
  }
};

const normalizeReminder = (value) => {
  const v = String(value || "").trim();
  if (!v) return "";
  const m = v.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return m ? v : "";
};

const normalizePinned = (value) => (value ? 1 : 0);

const hydrateHabit = (row) => ({
  ...row,
  tags: parseTags(row.tags)
});

const normalizeMood = (value) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 3;
  return Math.min(5, Math.max(1, n));
};

const getUserId = (req) => String(req.header("x-user-id") || "default").slice(0, 64);

app.post("/api/auth/login", (req, res) => {
  const { name, pin } = req.body || {};
  const clean = String(name || "").trim().slice(0, 30);
  const pass = String(pin || "").trim().slice(0, 12);
  if (!clean || !pass) return res.status(400).json({ error: "name_pin_required" });

  const existing = db.prepare("SELECT * FROM users WHERE name = ?").get(clean);
  if (existing) {
    if (existing.pin !== pass) return res.status(401).json({ error: "invalid_pin" });
    return res.json({ userId: existing.id, name: existing.name });
  }

  const id = uid();
  db.prepare("INSERT INTO users (id, name, pin, created_at) VALUES (?, ?, ?, ?)")
    .run(id, clean, pass, nowISO());
  res.json({ userId: id, name: clean });
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, time: nowISO() });
});

app.get("/api/habits", (req, res) => {
  const userId = getUserId(req);
  const rows = db.prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC").all(userId);
  res.json(rows.map(hydrateHabit));
});

app.post("/api/habits", (req, res) => {
  const userId = getUserId(req);
  const { name, color, goalPerWeek, goalMode, goalStreakTarget, tags, reminderTime, pinned } = req.body || {};
  const clean = String(name || "").trim();
  if (!clean) return res.status(400).json({ error: "name_required" });

  const id = uid();
  const createdAt = nowISO();
  const goal = normalizeGoal(goalPerWeek);
  const mode = normalizeGoalMode(goalMode);
  const streakTarget = normalizeGoalStreak(goalStreakTarget);
  const serializedTags = serializeTags(tags);
  const reminder = normalizeReminder(reminderTime);
  const pinnedValue = normalizePinned(pinned);
  db.prepare("INSERT INTO habits (id, user_id, name, color, goal_per_week, goal_mode, goal_streak_target, tags, reminder_time, pinned, archived, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, userId, clean.slice(0, 60), String(color || "").slice(0, 20), goal, mode, streakTarget, serializedTags, reminder, pinnedValue, 0, createdAt);

  const row = db.prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?").get(id, userId);
  res.json(hydrateHabit(row));
});

app.patch("/api/habits/:id", (req, res) => {
  const userId = getUserId(req);
  const id = req.params.id;
  const existing = db.prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) return res.status(404).json({ error: "not_found" });

  const nextName = req.body?.name != null ? String(req.body.name).trim().slice(0, 60) : existing.name;
  const nextColor = req.body?.color != null ? String(req.body.color).slice(0, 20) : existing.color;
  const nextGoal = req.body?.goalPerWeek != null ? normalizeGoal(req.body.goalPerWeek) : existing.goal_per_week;
  const nextMode = req.body?.goalMode != null ? normalizeGoalMode(req.body.goalMode) : existing.goal_mode;
  const nextStreakTarget = req.body?.goalStreakTarget != null ? normalizeGoalStreak(req.body.goalStreakTarget) : existing.goal_streak_target;
  const nextTags = req.body?.tags != null ? serializeTags(req.body.tags) : existing.tags;
  const nextReminder = req.body?.reminderTime != null ? normalizeReminder(req.body.reminderTime) : existing.reminder_time;
  const nextPinned = req.body?.pinned != null ? normalizePinned(req.body.pinned) : existing.pinned;
  const nextArchived = req.body?.archived != null ? (req.body.archived ? 1 : 0) : existing.archived;

  db.prepare("UPDATE habits SET name = ?, color = ?, goal_per_week = ?, goal_mode = ?, goal_streak_target = ?, tags = ?, reminder_time = ?, pinned = ?, archived = ? WHERE id = ? AND user_id = ?")
    .run(nextName, nextColor, nextGoal, nextMode, nextStreakTarget, nextTags, nextReminder, nextPinned, nextArchived, id, userId);

  const row = db.prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?").get(id, userId);
  res.json(hydrateHabit(row));
});

app.delete("/api/habits/:id", (req, res) => {
  const userId = getUserId(req);
  const id = req.params.id;
  const existing = db.prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) return res.status(404).json({ error: "not_found" });

  db.prepare("DELETE FROM checkins WHERE habit_id = ? AND user_id = ?").run(id, userId);
  db.prepare("DELETE FROM habits WHERE id = ? AND user_id = ?").run(id, userId);
  res.json({ ok: true });
});

app.get("/api/checkins", (req, res) => {
  const { habitId, from, to } = req.query;
  const userId = getUserId(req);
  let rows = [];

  if (habitId) {
    rows = db.prepare(
      "SELECT * FROM checkins WHERE user_id = ? AND habit_id = ? AND date >= ? AND date <= ? ORDER BY date DESC"
    ).all(userId, String(habitId), String(from || "1900-01-01"), String(to || dateKey()));
  } else {
    rows = db.prepare(
      "SELECT * FROM checkins WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date DESC"
    ).all(userId, String(from || "1900-01-01"), String(to || dateKey()));
  }

  res.json(rows);
});

app.post("/api/checkins", (req, res) => {
  const userId = getUserId(req);
  const { habitId, date, note, moodLevel } = req.body || {};
  if (!habitId) return res.status(400).json({ error: "habit_required" });

  const targetDate = String(date || dateKey()).slice(0, 10);
  const createdAt = nowISO();

  try {
    db.prepare("INSERT INTO checkins (user_id, habit_id, date, note, mood_level, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(userId, String(habitId), targetDate, String(note || "").slice(0, 200), normalizeMood(moodLevel), createdAt);
  } catch (err) {
    return res.status(409).json({ error: "already_checked_in" });
  }

  const row = db.prepare("SELECT * FROM checkins WHERE user_id = ? AND habit_id = ? AND date = ?")
    .get(userId, String(habitId), targetDate);
  res.json(row);
});

app.patch("/api/checkins", (req, res) => {
  const userId = getUserId(req);
  const { habitId, date, note, moodLevel } = req.body || {};
  if (!habitId || !date) return res.status(400).json({ error: "habit_and_date_required" });

  const targetDate = String(date).slice(0, 10);
  db.prepare("UPDATE checkins SET note = ?, mood_level = ? WHERE user_id = ? AND habit_id = ? AND date = ?")
    .run(String(note || "").slice(0, 200), normalizeMood(moodLevel), userId, String(habitId), targetDate);

  const row = db.prepare("SELECT * FROM checkins WHERE user_id = ? AND habit_id = ? AND date = ?")
    .get(userId, String(habitId), targetDate);
  if (!row) return res.status(404).json({ error: "not_found" });
  res.json(row);
});

app.delete("/api/checkins", (req, res) => {
  const { habitId, date } = req.query;
  const userId = getUserId(req);
  if (!habitId || !date) return res.status(400).json({ error: "habit_and_date_required" });

  db.prepare("DELETE FROM checkins WHERE user_id = ? AND habit_id = ? AND date = ?")
    .run(userId, String(habitId), String(date).slice(0, 10));

  res.json({ ok: true });
});

app.get("/api/backup", (req, res) => {
  const userId = getUserId(req);
  const habits = db.prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC").all(userId).map(hydrateHabit);
  const checkins = db.prepare("SELECT * FROM checkins WHERE user_id = ? ORDER BY date DESC").all(userId);
  res.json({ userId, habits, checkins });
});

app.post("/api/restore", (req, res) => {
  const userId = getUserId(req);
  const payload = req.body || {};
  const habits = Array.isArray(payload.habits) ? payload.habits : [];
  const checkins = Array.isArray(payload.checkins) ? payload.checkins : [];

  const insertHabit = db.prepare(`
    INSERT INTO habits (id, user_id, name, color, goal_per_week, goal_mode, goal_streak_target, tags, reminder_time, pinned, archived, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name,
      color=excluded.color,
      goal_per_week=excluded.goal_per_week,
      goal_mode=excluded.goal_mode,
      goal_streak_target=excluded.goal_streak_target,
      tags=excluded.tags,
      reminder_time=excluded.reminder_time,
      pinned=excluded.pinned,
      archived=excluded.archived
  `);

  const insertCheckin = db.prepare(`
    INSERT OR REPLACE INTO checkins (user_id, habit_id, date, note, mood_level, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    habits.forEach((h) => {
      const id = String(h.id || uid());
      const name = String(h.name || "").trim().slice(0, 60);
      if (!name) return;
      insertHabit.run(
        id,
        userId,
        name,
        String(h.color || "").slice(0, 20),
        normalizeGoal(h.goal_per_week || h.goalPerWeek),
        normalizeGoalMode(h.goal_mode || h.goalMode),
        normalizeGoalStreak(h.goal_streak_target || h.goalStreakTarget),
        serializeTags(h.tags),
        normalizeReminder(h.reminder_time || h.reminderTime),
        normalizePinned(h.pinned),
        h.archived ? 1 : 0,
        h.created_at || nowISO()
      );
    });

    checkins.forEach((c) => {
      if (!c.habit_id || !c.date) return;
      insertCheckin.run(
        userId,
        String(c.habit_id),
        String(c.date).slice(0, 10),
        String(c.note || "").slice(0, 200),
        normalizeMood(c.mood_level || c.moodLevel),
        c.created_at || nowISO()
      );
    });
  });

  tx();
  res.json({ ok: true, habits: habits.length, checkins: checkins.length });
});

app.listen(PORT, () => {
  console.log(`FocusFlow server running at http://localhost:${PORT}`);
});
