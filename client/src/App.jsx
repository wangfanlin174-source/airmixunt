import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import "./styles.css";
import Topbar from "./components/Topbar";
import SettingsPanel from "./components/SettingsPanel";
import HabitForm from "./components/HabitForm";
import ConfirmDialog from "./components/ConfirmDialog";
import { useDailySummary } from "./hooks/useDailySummary";
import { useConfirm } from "./hooks/useConfirm";

const COLORS = ["#2CB67D", "#F5A524", "#06B6D4"];
const GOALS = [1, 2, 3, 4, 5, 6, 7];
const STREAK_TARGETS = [3, 7, 14, 21, 30, 60, 100];
const MOOD_LEVELS = [1, 2, 3, 4, 5];
const HABIT_TEMPLATES = [
  { name: "晨间拉伸", color: "#2CB67D", tags: ["健康", "运动"] },
  { name: "专注 25 分钟", color: "#06B6D4", tags: ["专注", "效率"] },
  { name: "阅读 20 分钟", color: "#F5A524", tags: ["学习", "阅读"] },
  { name: "晚上复盘", color: "#06B6D4", tags: ["计划", "反思"] },
  { name: "早睡打卡", color: "#2CB67D", tags: ["睡眠", "健康"] }
];

const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const formatShortDate = (dateStr) => {
  const [year, month, day] = String(dateStr || "").split("-");
  if (!year || !month || !day) return dateStr || "";
  return `${Number(month)}月${Number(day)}日`;
};

const lastNDays = (n) => {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(dateKey(addDays(now, -i)));
  }
  return out;
};

const buildCheckinMap = (list) => {
  const map = new Map();
  list.forEach((item) => {
    if (!map.has(item.habit_id)) map.set(item.habit_id, new Set());
    map.get(item.habit_id).add(item.date);
  });
  return map;
};

const streakFor = (datesSet) => {
  if (!datesSet) return 0;
  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    const key = dateKey(addDays(new Date(), -i));
    if (datesSet.has(key)) streak += 1;
    else break;
  }
  return streak;
};

const daysSince = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (24 * 3600 * 1000));
};

const countInRange = (datesSet, range) => {
  if (!datesSet) return 0;
  return range.reduce((sum, d) => sum + (datesSet.has(d) ? 1 : 0), 0);
};

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

const normalizeTags = (value) => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return String(value || "")
    .split(/[，,]/)
    .map((t) => t.trim())
    .filter(Boolean);
};

const uniqueTags = (habits) => {
  const set = new Set();
  habits.forEach((h) => normalizeTags(h.tags).forEach((t) => set.add(t)));
  return Array.from(set);
};

const tagClass = (tag) => {
  const t = String(tag || "");
  if (/(健康|运动|跑步|健身|睡眠)/.test(t)) return "tag tag-health";
  if (/(学习|读书|英语|编程|考试)/.test(t)) return "tag tag-study";
  if (/(工作|专注|效率|计划)/.test(t)) return "tag tag-work";
  if (/(社交|情绪|心情)/.test(t)) return "tag tag-mind";
  return "tag tag-default";
};

const moodLabel = (level) => {
  if (level <= 1) return "很低";
  if (level === 2) return "偏低";
  if (level === 3) return "一般";
  if (level === 4) return "不错";
  return "很棒";
};

const initReminderEnabled = () => localStorage.getItem("ff_reminder") === "1";
const initUiDensity = () => localStorage.getItem("ff_density") || "comfortable";
const initEffectsEnabled = () => localStorage.getItem("ff_effects") !== "0";

export default function App() {
  const [habits, setHabits] = useState([]);
  const [checkins, setCheckins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [goal, setGoal] = useState(4);
  const [goalMode, setGoalMode] = useState("weekly");
  const [goalStreak, setGoalStreak] = useState(7);
  const [tagInput, setTagInput] = useState("");
  const [reminderTime, setReminderTime] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [moodDrafts, setMoodDrafts] = useState({});
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [sortBy, setSortBy] = useState("pinned");
  const [tagFilter, setTagFilter] = useState("all");
  const [expanded, setExpanded] = useState({});
  const [backfill, setBackfill] = useState({});
  const [notifEnabled, setNotifEnabled] = useState(initReminderEnabled());
  const [uiDensity, setUiDensity] = useState(initUiDensity());
  const [effectsEnabled, setEffectsEnabled] = useState(initEffectsEnabled());
  const [showSettings, setShowSettings] = useState(false);
  const settingsVisible = true;
  const [toast, setToast] = useState(null);
  const { dailyMood, setDailyMood, dailyEnergy, setDailyEnergy, dailyNote, setDailyNote } = useDailySummary();
  const [authName, setAuthName] = useState("");
  const [authPin, setAuthPin] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [userId, setUserIdState] = useState(api.getUserId());
  const { confirmState, requestConfirm, resolveConfirm } = useConfirm();

  const fileRef = useRef(null);
  const reminderRef = useRef({});
  const toastTimer = useRef(null);

  const showToast = (message, tone = "info") => {
    setToast({ message, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  };

  const setErrorMsg = (message) => {
    setError(message);
    showToast(message, "error");
  };

  const scrollToSection = (selector) => {
    const target = document.querySelector(selector);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (confirmState) document.body.classList.add("modal-open");
    else document.body.classList.remove("modal-open");
    return () => document.body.classList.remove("modal-open");
  }, [confirmState]);

  useEffect(() => {
    if (!effectsEnabled) return undefined;
    const selectors =
      ".settings-card, .quick-card, .quick-stat, .metric-card, .trend, .achievements, .notes, .note-card, .recommend-item, .badge-card, .filters, .action-card";
    const targets = Array.from(document.querySelectorAll(selectors));
    if (!targets.length) return undefined;
    const cleanup = [];
    const rectMap = new WeakMap();
    let activeTarget = null;
    let frame = null;

    const updateRect = (target) => {
      rectMap.set(target, target.getBoundingClientRect());
    };
    const onWindowChange = () => {
      if (activeTarget) updateRect(activeTarget);
    };
    const updateSpot = (event) => {
      if (!activeTarget) return;
      const target = activeTarget;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (activeTarget !== target) {
          frame = null;
          return;
        }
        let rect = rectMap.get(target);
        if (!rect) {
          rect = target.getBoundingClientRect();
          rectMap.set(target, rect);
        }
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        target.style.setProperty("--spot-x", `${x.toFixed(2)}%`);
        target.style.setProperty("--spot-y", `${y.toFixed(2)}%`);
        frame = null;
      });
    };

    targets.forEach((target) => {
      const onEnter = (event) => {
        activeTarget = target;
        updateRect(target);
        updateSpot(event);
      };
      const onLeave = () => {
        if (activeTarget === target) activeTarget = null;
        if (frame) cancelAnimationFrame(frame);
        frame = null;
        rectMap.delete(target);
        target.style.removeProperty("--spot-x");
        target.style.removeProperty("--spot-y");
      };

      target.addEventListener("pointerenter", onEnter);
      target.addEventListener("pointerleave", onLeave);
      cleanup.push(() => {
        target.removeEventListener("pointerenter", onEnter);
        target.removeEventListener("pointerleave", onLeave);
      });
    });

    window.addEventListener("pointermove", updateSpot, { passive: true });
    window.addEventListener("resize", onWindowChange);
    window.addEventListener("scroll", onWindowChange, { passive: true });
    cleanup.push(() => {
      window.removeEventListener("pointermove", updateSpot);
      window.removeEventListener("resize", onWindowChange);
      window.removeEventListener("scroll", onWindowChange);
      if (frame) cancelAnimationFrame(frame);
    });

    return () => cleanup.forEach((fn) => fn());
  }, [effectsEnabled]);

  useEffect(() => {
    document.body.classList.toggle("density-compact", uiDensity === "compact");
    localStorage.setItem("ff_density", uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    document.body.classList.toggle("effects-off", !effectsEnabled);
    localStorage.setItem("ff_effects", effectsEnabled ? "1" : "0");
  }, [effectsEnabled]);

  const days7 = useMemo(() => lastNDays(7), []);
  const days30 = useMemo(() => lastNDays(30), []);
  const checkinMap = useMemo(() => buildCheckinMap(checkins), [checkins]);
  const lastCheckinMap = useMemo(() => {
    const map = new Map();
    checkins.forEach((item) => {
      const prev = map.get(item.habit_id);
      if (!prev || item.date > prev) map.set(item.habit_id, item.date);
    });
    return map;
  }, [checkins]);
  const habitMap = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const to = dateKey(new Date());
      const from = dateKey(addDays(new Date(), -120));
      const [h, c] = await Promise.all([api.fetchHabits(), api.fetchCheckins(from, to)]);
      const normalized = h.map((item) => ({
        ...item,
        tags: normalizeTags(item.tags)
      }));
      setHabits(normalized);
      setCheckins(c);
    } catch (err) {
      setErrorMsg("加载失败，请检查后端服务是否启动。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.setUserId(userId);
    loadAll();
  }, [userId]);

  const handleLogin = async () => {
    setAuthMsg("");
    const clean = authName.trim();
    const pin = authPin.trim();
    if (!clean || !pin) {
      setAuthMsg("请输入同步码和 PIN。");
      return;
    }
    try {
      const res = await api.login({ name: clean, pin });
      setUserIdState(res.userId);
      setAuthMsg(`已连接：${res.name}`);
      setAuthName("");
      setAuthPin("");
      showToast("同步空间已连接", "success");
    } catch (err) {
      setAuthMsg("登录失败：请检查同步码或 PIN。");
      showToast("登录失败：请检查同步码或 PIN。", "error");
    }
  };

  const handleLogout = () => {
    setUserIdState("default");
    setAuthMsg("已切换到默认空间");
  };

  const requestNotification = async () => {
    if (!("Notification" in window)) {
      setAuthMsg("当前浏览器不支持通知权限。");
      return false;
    }
    if (Notification.permission === "granted") return true;
    const permission = await Notification.requestPermission();
    return permission === "granted";
  };

  const toggleNotification = async () => {
    const next = !notifEnabled;
    if (next) {
      const ok = await requestNotification();
      if (!ok) return;
    }
    setNotifEnabled(next);
    localStorage.setItem("ff_reminder", next ? "1" : "0");
  };

  const handleTemplatePick = (template) => {
    setName(template.name);
    if (template.color) setColor(template.color);
    if (template.tags?.length) setTagInput(template.tags.join(","));
    if (template.goalMode) setGoalMode(template.goalMode);
    if (template.goal) setGoal(template.goal);
    if (template.goalStreak) setGoalStreak(template.goalStreak);
  };

  useEffect(() => {
    if (!notifEnabled) return undefined;
    const timer = setInterval(() => {
      const now = new Date();
      const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const today = dateKey(now);
      habits.forEach((habit) => {
        if (!habit.reminder_time) return;
        if (habit.archived) return;
        if (habit.reminder_time !== hhmm) return;
        const done = checkinMap.get(habit.id)?.has(today);
        if (done) return;
        const key = `${habit.id}_${today}`;
        if (reminderRef.current[key]) return;
        reminderRef.current[key] = true;
        if (Notification.permission === "granted") {
          new Notification("FocusFlow 提醒", {
            body: `该打卡啦：${habit.name}`,
            silent: true
          });
        }
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [notifEnabled, habits, checkinMap]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    try {
      const created = await api.createHabit({
        name: clean,
        color,
        goalPerWeek: goal,
        goalMode,
        goalStreakTarget: goalStreak,
        tags: normalizeTags(tagInput),
        reminderTime
      });
      setHabits((prev) => [{ ...created, tags: normalizeTags(created.tags) }, ...prev]);
      setName("");
      setGoal(4);
      setGoalMode("weekly");
      setGoalStreak(7);
      setTagInput("");
      setReminderTime("");
      showToast("已创建习惯", "success");
    } catch (err) {
      setErrorMsg("创建失败。");
    }
  };

  const toggleToday = async (habitId) => {
    const today = dateKey(new Date());
    const dates = checkinMap.get(habitId);
    const has = dates?.has(today);
    const note = String(noteDrafts[habitId] || "").trim().slice(0, 200);
    const moodLevel = moodDrafts[habitId] || 3;
    try {
      if (has) {
        const ok = await requestConfirm({
          title: "取消今日打卡？",
          message: "已完成打卡，是否取消今天的打卡记录？",
          confirmText: "取消打卡",
          tone: "warning"
        });
        if (!ok) return;
        await api.deleteCheckin(habitId, today);
        setCheckins((prev) => prev.filter((c) => !(c.habit_id === habitId && c.date === today)));
        showToast("已取消今日打卡", "success");
      } else {
        const ok = await requestConfirm({
          title: "确认打卡？",
          message: "确认完成今天的打卡吗？",
          confirmText: "确认打卡",
          tone: "success"
        });
        if (!ok) return;
        const created = await api.createCheckin({ habitId, date: today, note, moodLevel });
        setCheckins((prev) => [created, ...prev]);
        showToast("今日打卡完成", "success");
      }
    } catch (err) {
      setErrorMsg("打卡失败。");
    }
  };

  const saveNote = async (habitId) => {
    const today = dateKey(new Date());
    const text = String(noteDrafts[habitId] || "").trim().slice(0, 200);
    const moodLevel = moodDrafts[habitId] || 3;
    try {
      const has = checkinMap.get(habitId)?.has(today);
      if (!has) {
        const created = await api.createCheckin({ habitId, date: today, note: text, moodLevel });
        setCheckins((prev) => [created, ...prev]);
        showToast("备注已保存，并完成今日打卡", "success");
        return;
      }
      const updated = await api.updateCheckin({ habitId, date: today, note: text, moodLevel });
      setCheckins((prev) => prev.map((c) => {
        if (c.habit_id === habitId && c.date === today) return updated;
        return c;
      }));
      showToast("备注已保存", "success");
    } catch (err) {
      setErrorMsg("保存备注失败。");
    }
  };

  const handleBackfill = async (habitId) => {
    const payload = backfill[habitId] || {};
    const date = payload.date;
    if (!date) {
      setErrorMsg("请选择补签日期。");
      return;
    }
    const today = dateKey(new Date());
    if (date > today) {
      setErrorMsg("补签日期不能晚于今天。");
      return;
    }
    try {
      const created = await api.createCheckin({
        habitId,
        date,
        note: String(payload.note || "").trim().slice(0, 200),
        moodLevel: payload.mood || 3
      });
      setCheckins((prev) => [created, ...prev]);
      setBackfill((prev) => ({
        ...prev,
        [habitId]: { date: "", note: "", mood: 3 }
      }));
      showToast("补签成功", "success");
    } catch (err) {
      setErrorMsg("补签失败，可能已存在记录。");
    }
  };

  const toggleArchive = async (habit) => {
    try {
      const updated = await api.updateHabit(habit.id, { archived: habit.archived ? 0 : 1 });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const togglePin = async (habit) => {
    try {
      const updated = await api.updateHabit(habit.id, { pinned: habit.pinned ? 0 : 1 });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const updateGoal = async (habit, nextGoal) => {
    try {
      const updated = await api.updateHabit(habit.id, { goalPerWeek: nextGoal });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const updateGoalMode = async (habit, mode) => {
    try {
      const updated = await api.updateHabit(habit.id, { goalMode: mode });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const updateGoalStreak = async (habit, target) => {
    try {
      const updated = await api.updateHabit(habit.id, { goalStreakTarget: target });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const updateReminder = async (habit, value) => {
    try {
      const updated = await api.updateHabit(habit.id, { reminderTime: value });
      setHabits((prev) => prev.map((h) => (h.id === updated.id ? { ...updated, tags: normalizeTags(updated.tags) } : h)));
    } catch (err) {
      setErrorMsg("更新失败。");
    }
  };

  const removeHabit = async (habit) => {
    const ok = await requestConfirm({
      title: "删除习惯？",
      message: `确定删除「${habit.name}」吗？将同时移除所有打卡记录。`,
      confirmText: "删除",
      tone: "danger"
    });
    if (!ok) return;
    try {
      await api.deleteHabit(habit.id);
      setHabits((prev) => prev.filter((h) => h.id !== habit.id));
      setCheckins((prev) => prev.filter((c) => c.habit_id !== habit.id));
    } catch (err) {
      setErrorMsg("删除失败。");
    }
  };

  const exportBackup = async () => {
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `FocusFlow_Backup_${dateKey(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("已导出备份", "success");
    } catch (err) {
      setErrorMsg("导出失败。");
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      await api.restoreBackup(payload);
      await loadAll();
      showToast("导入完成", "success");
    } catch (err) {
      setErrorMsg("导入失败，请确认文件格式。");
    } finally {
      e.target.value = "";
    }
  };

  const visibleHabits = useMemo(
    () => habits.filter((h) => (showArchived ? true : !h.archived)),
    [habits, showArchived]
  );
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const weekCounts = useMemo(() => {
    const map = new Map();
    habits.forEach((habit) => {
      const dates = checkinMap.get(habit.id);
      map.set(habit.id, countInRange(dates, days7));
    });
    return map;
  }, [habits, checkinMap, days7]);

  const monthCounts = useMemo(() => {
    const map = new Map();
    habits.forEach((habit) => {
      const dates = checkinMap.get(habit.id);
      map.set(habit.id, countInRange(dates, days30));
    });
    return map;
  }, [habits, checkinMap, days30]);

  const bestStreak = useMemo(() => {
    return habits.reduce((max, h) => Math.max(max, streakFor(checkinMap.get(h.id))), 0);
  }, [habits, checkinMap]);

  const { weekDone, weekGoal, weekRate, monthDone, monthGoal, monthRate } = useMemo(() => {
    const weekDoneValue = activeHabits.reduce((sum, h) => sum + (weekCounts.get(h.id) || 0), 0);
    const weekGoalValue = activeHabits.reduce((sum, h) => sum + (h.goal_per_week || 4), 0);
    const monthDoneValue = activeHabits.reduce((sum, h) => sum + (monthCounts.get(h.id) || 0), 0);
    const monthGoalValue = activeHabits.reduce((sum, h) => sum + (h.goal_per_week || 4) * 4, 0);
    return {
      weekDone: weekDoneValue,
      weekGoal: weekGoalValue,
      weekRate: weekGoalValue ? Math.round((weekDoneValue / weekGoalValue) * 100) : 0,
      monthDone: monthDoneValue,
      monthGoal: monthGoalValue,
      monthRate: monthGoalValue ? Math.round((monthDoneValue / monthGoalValue) * 100) : 0
    };
  }, [activeHabits, weekCounts, monthCounts]);

  const trend = useMemo(() => {
    const map = new Map();
    checkins.forEach((c) => {
      map.set(c.date, (map.get(c.date) || 0) + 1);
    });
    return days30.map((d) => ({ date: d, count: map.get(d) || 0 }));
  }, [checkins, days30]);

  const trendTicks = useMemo(() => {
    if (!days30.length) return [];
    const indices = [0, 6, 13, 20, days30.length - 1];
    const unique = Array.from(new Set(indices.filter((i) => i >= 0 && i < days30.length)));
    return unique.map((i) => days30[i]);
  }, [days30]);

  const trendStats = useMemo(() => {
    const counts = trend.map((t) => t.count);
    const total = counts.reduce((sum, n) => sum + n, 0);
    const avg = counts.length ? (total / counts.length) : 0;
    const max = Math.max(0, ...counts);
    const min = Math.min(...counts);
    return { avg: Math.round(avg * 10) / 10, max, min };
  }, [trend]);

  const maxTrend = useMemo(() => Math.max(1, ...trend.map((t) => t.count)), [trend]);
  const todayKey = dateKey(new Date());
  const todayCheckins = useMemo(
    () => checkins.filter((c) => c.date === todayKey).length,
    [checkins, todayKey]
  );
  const todayTodoHabits = useMemo(() => {
    return activeHabits
      .filter((h) => !(checkinMap.get(h.id)?.has(todayKey)));
  }, [activeHabits, checkinMap, todayKey]);

  const avgMood30 = useMemo(() => {
    const list = checkins.filter((c) => days30.includes(c.date));
    if (!list.length) return 0;
    const total = list.reduce((sum, c) => sum + (Number(c.mood_level) || 3), 0);
    return Math.round((total / list.length) * 10) / 10;
  }, [checkins, days30]);

  const noteList = useMemo(() => {
    const list = checkins
      .filter((c) => c.note && String(c.note).trim())
      .map((c) => {
        const habit = habitMap.get(c.habit_id);
        return {
          id: `${c.habit_id}_${c.date}`,
          date: c.date,
          habitName: habit?.name || "（已删除习惯）",
          note: String(c.note || "").trim(),
          mood: c.mood_level || 3
        };
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    const dailySummary = String(dailyNote || "").trim();
    if (dailySummary) {
      list.unshift({
        id: `daily_${todayKey}`,
        date: todayKey,
        habitName: "今日速记",
        note: `心情 ${dailyMood}｜能量 ${dailyEnergy} · ${dailySummary}`,
        mood: dailyMood
      });
    }

    const q = deferredQuery.trim().toLowerCase();
    if (!q) return list.slice(0, 12);

    return list
      .filter((item) =>
        item.note.toLowerCase().includes(q) ||
        item.habitName.toLowerCase().includes(q) ||
        item.date.includes(q)
      )
      .slice(0, 12);
  }, [checkins, habitMap, deferredQuery, todayKey, dailyMood, dailyEnergy, dailyNote]);

  const achievements = useMemo(() => ([
    { id: "streak7", title: "7 连胜徽章", desc: "连续打卡 7 天", unlocked: bestStreak >= 7 },
    { id: "streak30", title: "30 连胜徽章", desc: "连续打卡 30 天", unlocked: bestStreak >= 30 },
    { id: "checkin100", title: "100 次打卡", desc: "累计打卡 100 次", unlocked: checkins.length >= 100 }
  ]), [bestStreak, checkins.length]);

  const tagsOptions = useMemo(() => uniqueTags(habits), [habits]);

  const filteredHabits = useMemo(() => {
    if (tagFilter === "all") return visibleHabits;
    return visibleHabits.filter((h) => normalizeTags(h.tags).includes(tagFilter));
  }, [visibleHabits, tagFilter]);

  const sortedHabits = useMemo(() => {
    const list = filteredHabits.slice();
    const sorters = {
      pinned: (a, b) => (b.pinned || 0) - (a.pinned || 0) || (a.created_at < b.created_at ? 1 : -1),
      streak: (a, b) => streakFor(checkinMap.get(b.id)) - streakFor(checkinMap.get(a.id)),
      completion: (a, b) => (weekCounts.get(b.id) || 0) - (weekCounts.get(a.id) || 0),
      created_desc: (a, b) => (a.created_at < b.created_at ? 1 : -1),
      created_asc: (a, b) => (a.created_at > b.created_at ? 1 : -1)
    };
    list.sort(sorters[sortBy] || sorters.pinned);
    return list;
  }, [filteredHabits, sortBy, checkinMap, weekCounts]);

  const lastWeekRange = useMemo(() => {
    const now = new Date();
    const start = addDays(now, -13);
    const arr = [];
    for (let i = 0; i < 7; i += 1) arr.push(dateKey(addDays(start, i)));
    return arr;
  }, []);

  const { lastWeekDone, lastWeekGoal, lastWeekRate, weekCompare } = useMemo(() => {
    const lastWeekDoneValue = activeHabits.reduce(
      (sum, h) => sum + countInRange(checkinMap.get(h.id), lastWeekRange),
      0
    );
    const lastWeekGoalValue = activeHabits.reduce((sum, h) => sum + (h.goal_per_week || 4), 0);
    const lastWeekRateValue = lastWeekGoalValue ? Math.round((lastWeekDoneValue / lastWeekGoalValue) * 100) : 0;
    return {
      lastWeekDone: lastWeekDoneValue,
      lastWeekGoal: lastWeekGoalValue,
      lastWeekRate: lastWeekRateValue,
      weekCompare: weekRate - lastWeekRateValue
    };
  }, [activeHabits, checkinMap, lastWeekRange, weekRate]);

  const topGains = useMemo(() => {
    return activeHabits
      .map((h) => {
        const current = weekCounts.get(h.id) || 0;
        const last = countInRange(checkinMap.get(h.id), lastWeekRange);
        return { name: h.name, delta: current - last };
      })
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3);
  }, [activeHabits, weekCounts, checkinMap, lastWeekRange]);

  const recommendations = useMemo(() => {
    const list = activeHabits.map((h) => {
      const dates = checkinMap.get(h.id);
      const streak = streakFor(dates);
      const weekCount = weekCounts.get(h.id) || 0;
      const goalValue = h.goal_per_week || 4;
      const mode = h.goal_mode || "weekly";
      const target = h.goal_streak_target || 7;
      const ratio = mode === "weekly"
        ? (goalValue ? weekCount / goalValue : 0)
        : (target ? streak / target : 0);
      return { habit: h, ratio, streak, weekCount };
    });
    return list.sort((a, b) => a.ratio - b.ratio).slice(0, 2);
  }, [activeHabits, checkinMap, weekCounts]);

  const attentionHabits = useMemo(() => {
    const list = activeHabits.map((h) => {
      const dates = checkinMap.get(h.id);
      const streak = streakFor(dates);
      const weekCount = weekCounts.get(h.id) || 0;
      const goalValue = h.goal_per_week || 4;
      const mode = h.goal_mode || "weekly";
      const target = h.goal_streak_target || 7;
      const ratio = mode === "weekly"
        ? (goalValue ? weekCount / goalValue : 0)
        : (target ? streak / target : 0);
      const lastDate = lastCheckinMap.get(h.id) || "";
      const gap = daysSince(lastDate);
      const risk = (gap != null && gap >= 2) || ratio < 0.5;
      return { habit: h, ratio, gap, weekCount, goalValue, mode, streak, target, risk };
    });
    return list
      .filter((item) => item.risk)
      .sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0) || a.ratio - b.ratio)
      .slice(0, 4);
  }, [activeHabits, checkinMap, weekCounts, lastCheckinMap]);

  const shareWeekly = () => {
    const canvas = document.createElement("canvas");
    const width = 960;
    const height = 620;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textBaseline = "top";

    const start = days7[0];
    const end = days7[days7.length - 1];
    const rate = clamp(weekRate, 0, 100);
    const textPrimary = "#1d1d1f";
    const textMuted = "#6e6e73";

    const roundRect = (x, y, w, h, r) => {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    };

    const drawCard = (x, y, w, h) => {
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.1)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      roundRect(x, y, w, h, 22);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 1;
      roundRect(x, y, w, h, 22);
      ctx.stroke();
      ctx.restore();
    };

    const drawStat = (x, y, w, h, label, value) => {
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      roundRect(x, y, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = textMuted;
      ctx.font = "500 13px 'SF Pro Text', 'PingFang SC', sans-serif";
      ctx.fillText(label, x + 12, y + 10);
      ctx.fillStyle = textPrimary;
      ctx.font = "600 20px 'SF Pro Display', 'PingFang SC', sans-serif";
      ctx.fillText(value, x + 12, y + 34);
    };

    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#f5f5f7");
    bg.addColorStop(1, "#eef0f3");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glowLeft = ctx.createRadialGradient(160, 120, 0, 160, 120, 320);
    glowLeft.addColorStop(0, "rgba(10, 132, 255, 0.12)");
    glowLeft.addColorStop(1, "rgba(10, 132, 255, 0)");
    ctx.fillStyle = glowLeft;
    ctx.fillRect(0, 0, width, height);

    const glowRight = ctx.createRadialGradient(800, 120, 0, 800, 120, 320);
    glowRight.addColorStop(0, "rgba(90, 200, 250, 0.12)");
    glowRight.addColorStop(1, "rgba(90, 200, 250, 0)");
    ctx.fillStyle = glowRight;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = textPrimary;
    ctx.font = "700 32px 'SF Pro Display', 'PingFang SC', sans-serif";
    ctx.fillText("FocusFlow 周报", 48, 32);

    ctx.font = "400 16px 'SF Pro Text', 'PingFang SC', sans-serif";
    ctx.fillStyle = textMuted;
    ctx.fillText(`${start} ~ ${end}`, 48, 72);

    const pillText = `完成率 ${rate}%`;
    ctx.font = "600 14px 'SF Pro Text', 'PingFang SC', sans-serif";
    const pillPadding = 16;
    const pillWidth = ctx.measureText(pillText).width + pillPadding * 2;
    const pillHeight = 32;
    const pillX = width - 48 - pillWidth;
    const pillY = 36;
    const pillGradient = ctx.createLinearGradient(pillX, pillY, pillX + pillWidth, pillY + pillHeight);
    pillGradient.addColorStop(0, "#0a84ff");
    pillGradient.addColorStop(1, "#5ac8fa");
    ctx.fillStyle = pillGradient;
    roundRect(pillX, pillY, pillWidth, pillHeight, 16);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(pillText, pillX + pillPadding, pillY + 8);

    const cardX = 48;
    const cardY = 110;
    const cardW = width - 96;
    const cardH = 260;
    drawCard(cardX, cardY, cardW, cardH);

    ctx.fillStyle = textPrimary;
    ctx.font = "600 18px 'SF Pro Display', 'PingFang SC', sans-serif";
    ctx.fillText("本周概览", cardX + 20, cardY + 18);

    const barX = cardX + 20;
    const barY = cardY + 60;
    const barW = cardW - 40;
    const barH = 14;
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    roundRect(barX, barY, barW, barH, 8);
    ctx.fill();
    const progressW = Math.max(6, Math.round(barW * (rate / 100)));
    const progressGradient = ctx.createLinearGradient(barX, barY, barX + progressW, barY);
    progressGradient.addColorStop(0, "#0a84ff");
    progressGradient.addColorStop(1, "#5ac8fa");
    ctx.fillStyle = progressGradient;
    roundRect(barX, barY, progressW, barH, 8);
    ctx.fill();

    ctx.fillStyle = textMuted;
    ctx.font = "400 13px 'SF Pro Text', 'PingFang SC', sans-serif";
    ctx.fillText(`本周 ${weekDone}/${weekGoal} 次 · 上周 ${lastWeekRate}%`, barX, barY + 22);

    const statGap = 16;
    const statW = (cardW - 40 - statGap) / 2;
    const statH = 64;
    const statY = cardY + 110;
    drawStat(barX, statY, statW, statH, "本周完成率", `${rate}%`);
    drawStat(barX + statW + statGap, statY, statW, statH, "本周打卡", `${weekDone} 次`);
    drawStat(barX, statY + statH + 12, statW, statH, "最佳连胜", `${bestStreak} 天`);
    drawStat(barX + statW + statGap, statY + statH + 12, statW, statH, "心情均值", `${avgMood30}`);

    const subGap = 18;
    const subW = (cardW - subGap) / 2;
    const subH = 180;
    const subY = cardY + cardH + 18;
    drawCard(cardX, subY, subW, subH);
    drawCard(cardX + subW + subGap, subY, subW, subH);

    ctx.fillStyle = textPrimary;
    ctx.font = "600 16px 'SF Pro Display', 'PingFang SC', sans-serif";
    ctx.fillText("进步最快", cardX + 20, subY + 16);
    ctx.fillText("下周建议", cardX + subW + subGap + 20, subY + 16);

    ctx.font = "400 14px 'SF Pro Text', 'PingFang SC', sans-serif";
    ctx.fillStyle = textMuted;
    const gains = topGains.length ? topGains : [{ name: "暂无显著提升", delta: 0 }];
    gains.slice(0, 3).forEach((item, i) => {
      const deltaText = item.delta > 0 ? `+${item.delta}` : `${item.delta}`;
      ctx.fillText(`${i + 1}. ${item.name} ${deltaText}`, cardX + 20, subY + 48 + i * 26);
    });

    const recs = recommendations.length ? recommendations : [];
    if (!recs.length) {
      ctx.fillText("保持当前节奏即可", cardX + subW + subGap + 20, subY + 48);
    } else {
      recs.slice(0, 2).forEach((item, i) => {
        const percent = Math.round(item.ratio * 100);
        ctx.fillText(
          `${i + 1}. ${item.habit.name} · 完成率 ${percent}%`,
          cardX + subW + subGap + 20,
          subY + 48 + i * 26
        );
      });
    }

    ctx.fillStyle = textMuted;
    ctx.font = "400 12px 'SF Pro Text', 'PingFang SC', sans-serif";
    ctx.fillText("生成于 FocusFlow", cardX, height - 28);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `FocusFlow_Weekly_${end}.png`;
    a.click();
  };

  return (
    <div className="app">
      <Topbar
        showArchived={showArchived}
        showSettings={showSettings}
        onToggleArchived={() => setShowArchived((v) => !v)}
        onToggleSettings={() => setShowSettings((v) => !v)}
        onRefresh={loadAll}
      />

      <main>
        {toast && (
          <div className={`toast ${toast.tone}`}>{toast.message}</div>
        )}
        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title}
          message={confirmState?.message}
          confirmText={confirmState?.confirmText}
          cancelText={confirmState?.cancelText}
          tone={confirmState?.tone}
          onConfirm={() => resolveConfirm(true)}
          onCancel={() => resolveConfirm(false)}
        />

        {settingsVisible && (
          <div
            className={`settings-shell ${showSettings ? "open" : ""}`}
            aria-hidden={!showSettings}
          >
            <SettingsPanel
              userId={userId}
              authName={authName}
              authPin={authPin}
              onAuthNameChange={setAuthName}
              onAuthPinChange={setAuthPin}
              onLogin={handleLogin}
              onLogout={handleLogout}
              authMsg={authMsg}
              notifEnabled={notifEnabled}
              onToggleNotification={toggleNotification}
              uiDensity={uiDensity}
              onUiDensityChange={setUiDensity}
              effectsEnabled={effectsEnabled}
              onToggleEffects={() => setEffectsEnabled((prev) => !prev)}
              onExport={exportBackup}
              onImport={handleImport}
              fileRef={fileRef}
            />
          </div>
        )}

        <section className="hero-grid">
          <div className="hero-left">
            <HabitForm
              name={name}
              onNameChange={setName}
              colors={COLORS}
              color={color}
              onColorChange={setColor}
              templates={HABIT_TEMPLATES}
              onTemplatePick={handleTemplatePick}
              goalMode={goalMode}
              onGoalModeChange={setGoalMode}
              goal={goal}
              onGoalChange={setGoal}
              goalStreak={goalStreak}
              onGoalStreakChange={setGoalStreak}
              goals={GOALS}
              streakTargets={STREAK_TARGETS}
              tagInput={tagInput}
              onTagChange={setTagInput}
              reminderTime={reminderTime}
              onReminderChange={setReminderTime}
              onSubmit={handleCreate}
              habitsCount={habits.length}
              todayCheckins={todayCheckins}
            />

            <section className="panel quick-overview">
              <div className="panel-head">
                <div>
                  <h2>今日概览</h2>
                  <p>快速把握今天的状态与待办。</p>
                </div>
              </div>

              <div className="quick-grid">
                <div className="quick-card">
                  <div className="quick-head">
                    <h3>今日情绪 / 能量速记</h3>
                    <span className="muted">{todayKey}</span>
                  </div>
                  <div className="quick-sliders">
                    <div className="slider-row">
                      <label>心情 {dailyMood}</label>
                      <input
                        type="range"
                        min="1"
                        max="5"
                        value={dailyMood}
                        onChange={(e) => setDailyMood(Number(e.target.value))}
                      />
                    </div>
                    <div className="slider-row">
                      <label>能量 {dailyEnergy}</label>
                      <input
                        type="range"
                        min="1"
                        max="5"
                        value={dailyEnergy}
                        onChange={(e) => setDailyEnergy(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <textarea
                    value={dailyNote}
                    onChange={(e) => setDailyNote(e.target.value)}
                    placeholder="一句话总结今天的状态…"
                    aria-label="今日状态速记"
                    maxLength={200}
                    rows={3}
                  />
                  <div className="muted">已自动加入今日记录摘要</div>
                </div>

                <div className="quick-card">
                  <div className="quick-head">
                    <h3>今日推荐</h3>
                    <span className="muted">基于近 7 天完成率</span>
                  </div>
                  {recommendations.length === 0 ? (
                    <div className="empty-hint">
                      <strong>暂无推荐</strong>
                      <span className="muted">先创建一个习惯，系统会给出建议。</span>
                      <button
                        className="ghost"
                        type="button"
                        onClick={() => scrollToSection(".habit-form")}
                      >
                        去创建
                      </button>
                    </div>
                  ) : (
                    <div className="recommend-list dashed-frame">
                      {recommendations.map((rec) => (
                        <div className="recommend-item" key={rec.habit.id}>
                          <div>
                            <strong>{rec.habit.name}</strong>
                            <div className="muted">
                              完成率 {Math.round(rec.ratio * 100)}% · 本周 {rec.weekCount} 次
                            </div>
                          </div>
                          <button className="ghost" onClick={() => toggleToday(rec.habit.id)}>去打卡</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="quick-stats">
                <div className="quick-stat">
                  <span className="stat-label">本周总目标</span>
                  <strong>{weekGoal} 次</strong>
                </div>
                <div className="quick-stat">
                  <span className="stat-label">本周已完成</span>
                  <strong>{weekDone} 次</strong>
                </div>
                <div className="quick-stat">
                  <span className="stat-label">本周剩余</span>
                  <strong>{Math.max(0, weekGoal - weekDone)} 次</strong>
                </div>
                <div className="quick-stat">
                  <span className="stat-label">今日待打卡</span>
                  <strong>{todayTodoHabits.length} 个</strong>
                </div>
              </div>
            </section>
          </div>

          <div className="hero-right">
            <section className="panel analytics">
              <div className="panel-head">
                <div>
                  <h2>周/月统计面板</h2>
                  <p>完成率、最佳连胜与热度趋势。</p>
                </div>
                <button className="ghost share-btn" type="button" onClick={shareWeekly}>生成周报</button>
              </div>

              <div className="metrics">
                <div className="metric-card">
                  <span className="stat-label">本周完成率</span>
                  <strong>{weekRate}%</strong>
                  <div className="progress"><span style={{ width: `${clamp(weekRate, 0, 100)}%` }} /></div>
                  <span className="muted">{weekDone}/{weekGoal} 次 · 上周 {lastWeekRate}%（{weekCompare >= 0 ? "+" : ""}{weekCompare}%）</span>
                </div>
                <div className="metric-card">
                  <span className="stat-label">本月完成率</span>
                  <strong>{monthRate}%</strong>
                  <div className="progress"><span style={{ width: `${clamp(monthRate, 0, 100)}%` }} /></div>
                  <span className="muted">{monthDone}/{monthGoal} 次</span>
                </div>
                <div className="metric-card">
                  <span className="stat-label">最佳连胜</span>
                  <strong>{bestStreak} 天</strong>
                  <span className="muted">近 30 天心情均值：{avgMood30}</span>
                </div>
              </div>

              <div className="trend">
                <div className="trend-head">
                  <h3>热度趋势（近 30 天）</h3>
                  <span className="muted">平均 {trendStats.avg} / 最高 {trendStats.max} / 最低 {trendStats.min}</span>
                </div>
                <div className="trend-axis">
                  {trendTicks.map((d) => (
                    <span key={d}>{formatShortDate(d)}</span>
                  ))}
                </div>
                <div className="trend-bars">
                  {trend.map((t) => (
                    <span
                      key={t.date}
                      className="bar"
                      style={{ height: `${(t.count / maxTrend) * 100}%` }}
                      title={`${t.date}：${t.count} 次`}
                    />
                  ))}
                </div>
              </div>

              <div className="achievements">
                <h3>成就徽章</h3>
                <div className="badge-row">
                  {achievements.map((a) => (
                    <div key={a.id} className={`badge-card ${a.unlocked ? "on" : ""}`}>
                      <span>{a.unlocked ? "🏅" : "🔒"}</span>
                      <div>
                        <strong>{a.title}</strong>
                        <p>{a.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="notes">
                <div className="notes-head">
                  <h3>备注回顾</h3>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索备注/习惯/日期…"
                    aria-label="搜索备注"
                  />
                </div>
                <div className={`notes-list ${noteList.length ? "dashed-frame" : ""}`}>
                  {noteList.length === 0 ? (
                    <div className="empty-hint empty-hint-row">
                      <div className="empty-content">
                        <strong>暂无备注</strong>
                        <span className="muted">给今天打卡写一句话，记录你的状态。</span>
                      </div>
                      <button
                        className="ghost"
                        type="button"
                        onClick={() => scrollToSection(".list-header")}
                      >
                        去打卡
                      </button>
                    </div>
                  ) : (
                    noteList.map((n) => (
                      <div className="note-card" key={n.id}>
                        <div className="note-title">
                          <strong>{n.habitName}</strong>
                          <span>{n.date} · 心情 {n.mood}</span>
                        </div>
                        <p>{n.note}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="panel action-panel">
              <div className="panel-head">
                <div>
                  <h2>行动中心</h2>
                  <p>把待办与需要关注的习惯集中到这里。</p>
                </div>
              </div>

              <div className="action-grid">
                <div className="action-card">
                  <div className="action-head">
                    <h3>今日待打卡</h3>
                    <span className="muted">{todayTodoHabits.length} 项</span>
                  </div>
                  {todayTodoHabits.length === 0 ? (
                    <div className="empty-hint">
                      <strong>今日已完成</strong>
                      <span className="muted">保持节奏，明天继续。</span>
                    </div>
                  ) : (
                    <div className="action-list dashed-frame">
                      {todayTodoHabits.slice(0, 4).map((habit) => {
                        const tags = normalizeTags(habit.tags);
                        const tag = tags[0];
                        const goalModeValue = habit.goal_mode || "weekly";
                        const goalValue = habit.goal_per_week || 4;
                        const weekCount = weekCounts.get(habit.id) || 0;
                        const streak = streakFor(checkinMap.get(habit.id));
                        const streakTarget = habit.goal_streak_target || 7;
                        const goalText = goalModeValue === "weekly"
                          ? `本周 ${weekCount}/${goalValue}`
                          : `连胜 ${streak}/${streakTarget}`;
                        return (
                          <div className="action-item" key={habit.id}>
                            <div>
                              <strong>{habit.name}</strong>
                              <div className="action-meta">
                                {tag && <span className={tagClass(tag)}>{tag}</span>}
                                <span>{goalText}</span>
                              </div>
                            </div>
                            <button className="ghost" onClick={() => toggleToday(habit.id)}>打卡</button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="action-card">
                  <div className="action-head">
                    <h3>需要关注</h3>
                    <span className="muted">中断/低完成率</span>
                  </div>
                  {attentionHabits.length === 0 ? (
                    <div className="empty-hint">
                      <strong>状态良好</strong>
                      <span className="muted">暂无需要关注的习惯。</span>
                    </div>
                  ) : (
                    <div className="action-list dashed-frame">
                      {attentionHabits.map((item) => {
                        const tags = normalizeTags(item.habit.tags);
                        const tag = tags[0];
                        const gapText = item.gap != null && item.gap >= 2 ? `已中断 ${item.gap} 天` : "待关注";
                        const goalText = item.mode === "weekly"
                          ? `本周 ${item.weekCount}/${item.goalValue}`
                          : `连胜 ${item.streak}/${item.target}`;
                        const ratioText = `完成率 ${Math.round(item.ratio * 100)}%`;
                        const doneToday = checkinMap.get(item.habit.id)?.has(todayKey);
                        return (
                          <div className="action-item" key={item.habit.id}>
                            <div>
                              <strong>{item.habit.name}</strong>
                              <div className="action-meta">
                                {tag && <span className={tagClass(tag)}>{tag}</span>}
                                <span>{gapText}</span>
                                <span>{ratioText}</span>
                                <span>{goalText}</span>
                              </div>
                            </div>
                            <button
                              className="ghost"
                              onClick={() => toggleToday(item.habit.id)}
                              disabled={doneToday}
                            >
                              {doneToday ? "已打卡" : "去打卡"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </section>

        <section className="list-header">
          <div>
            <h2>习惯列表</h2>
            <p className="muted">点击“更多”查看详情、补签与提醒设置。</p>
          </div>
          <div className="list-tools">
            <div className="filter-row">
              <div>
                <strong>排序</strong>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="pinned">置顶优先</option>
                  <option value="streak">连胜优先</option>
                  <option value="completion">完成率优先</option>
                  <option value="created_desc">最新创建</option>
                  <option value="created_asc">最早创建</option>
                </select>
              </div>
              <div>
                <strong>标签筛选</strong>
                <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                  <option value="all">全部</option>
                  {tagsOptions.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="grid">
          {loading && <div className="card">加载中...</div>}
          {error && <div className="card warn">{error}</div>}
          {!loading && !sortedHabits.length && (
            <div className="card empty">
              <div className="empty-hint">
                <strong>还没有习惯</strong>
                <span className="muted">从一个很小的习惯开始，今天就打一次卡。</span>
                <button className="primary" type="button" onClick={() => scrollToSection(".habit-form")}>
                  创建习惯
                </button>
              </div>
            </div>
          )}

          {sortedHabits.map((habit) => {
            const dates = checkinMap.get(habit.id);
            const streak = streakFor(dates);
            const today = todayKey;
            const doneToday = dates?.has(today);
            const weekCount = weekCounts.get(habit.id) || 0;
            const goalValue = habit.goal_per_week || 4;
            const goalModeValue = habit.goal_mode || "weekly";
            const streakTarget = habit.goal_streak_target || 7;
            const progress = goalModeValue === "weekly"
              ? clamp(Math.round((weekCount / goalValue) * 100), 0, 100)
              : clamp(Math.round((streak / streakTarget) * 100), 0, 100);
            const remaining = Math.max(0, goalValue - weekCount);
            const lastDate = lastCheckinMap.get(habit.id) || "";
            const gap = daysSince(lastDate);
            const todayEntry = checkins.find((c) => c.habit_id === habit.id && c.date === today);
            const noteValue = noteDrafts[habit.id] ?? (todayEntry?.note || "");
            const moodValue = moodDrafts[habit.id] ?? (todayEntry?.mood_level || 3);
            const expandedOn = expanded[habit.id];
            const habitTags = normalizeTags(habit.tags);
            const detailList = checkins
              .filter((c) => c.habit_id === habit.id)
              .slice(0, 6);

            return (
              <article className={`card habit ${expandedOn ? "expanded" : ""}`} key={habit.id}>
                <div className="habit-head">
                  <div className="title">
                    <span className="dot" style={{ background: habit.color || "#2CB67D" }} />
                    <div>
                      <h3>{habit.name}</h3>
                      <span className="muted">连胜：{streak} 天</span>
                      {gap != null && gap >= 2 && !doneToday && (
                        <span className="warn-tip">已中断 {gap} 天</span>
                      )}
                    </div>
                  </div>
                  <button
                    className={`check check-main ${doneToday ? "on" : ""}`}
                    onClick={() => toggleToday(habit.id)}
                  >
                    {doneToday ? "已打卡" : "打卡"}
                  </button>
                </div>

                {habit.reminder_time && (
                  <div className="reminder">提醒时间：{habit.reminder_time}</div>
                )}

                {habitTags.length > 0 && (
                  <div className="tag-list">
                    {habitTags.map((t) => (
                      <span className={tagClass(t)} key={t}>{t}</span>
                    ))}
                  </div>
                )}

                <div className="week">
                  {days7.map((d) => (
                    <span
                      key={d}
                      className={`pill ${dates?.has(d) ? "filled" : ""}`}
                      title={d}
                    />
                  ))}
                </div>

                <div className="goal-progress">
                  <div className="goal-info">
                    <span className="muted">
                      {goalModeValue === "weekly"
                        ? `本周目标：${weekCount}/${goalValue}（还差 ${remaining} 次）`
                        : `连胜目标：${streak}/${streakTarget}（${progress}%）`}
                    </span>
                    <div className="goal-inline">
                      <select value={goalModeValue} onChange={(e) => updateGoalMode(habit, e.target.value)}>
                        <option value="weekly">每周次数</option>
                        <option value="streak">连续天数</option>
                      </select>
                      {goalModeValue === "weekly" ? (
                        <select value={goalValue} onChange={(e) => updateGoal(habit, Number(e.target.value))}>
                          {GOALS.map((g) => (
                            <option key={g} value={g}>{g} 次/周</option>
                          ))}
                        </select>
                      ) : (
                        <select value={streakTarget} onChange={(e) => updateGoalStreak(habit, Number(e.target.value))}>
                          {STREAK_TARGETS.map((g) => (
                            <option key={g} value={g}>{g} 天</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${progress}%` }} />
                  </div>
                </div>

                <div className="note-input">
                  <input
                    value={noteValue}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [habit.id]: e.target.value }))}
                    placeholder={doneToday ? "可修改今天的备注…" : "给今天写一句话…"}
                    maxLength={200}
                  />
                  <select
                    className="mood-select"
                    value={moodValue}
                    onChange={(e) => setMoodDrafts((prev) => ({ ...prev, [habit.id]: Number(e.target.value) }))}
                  >
                    {MOOD_LEVELS.map((m) => (
                      <option key={m} value={m}>{m} · {moodLabel(m)}</option>
                    ))}
                  </select>
                  <button className="ghost" type="button" onClick={() => saveNote(habit.id)}>
                    保存备注
                  </button>
                </div>

                <div className="habit-foot">
                  <span className="muted">近 7 天：{weekCount}/7</span>
                  <button className="ghost" onClick={() => setExpanded((prev) => ({ ...prev, [habit.id]: !expandedOn }))}>
                    {expandedOn ? "收起更多" : "更多"}
                  </button>
                </div>

                <div className={`detail-wrap ${expandedOn ? "open" : ""}`} aria-hidden={!expandedOn}>
                  <div className="detail">
                    <div className="detail-actions">
                      <button className="ghost" onClick={() => togglePin(habit)}>
                        {habit.pinned ? "取消置顶" : "置顶"}
                      </button>
                      <button className="ghost" onClick={() => toggleArchive(habit)}>
                        {habit.archived ? "取消归档" : "归档"}
                      </button>
                      <button className="ghost danger" onClick={() => removeHabit(habit)}>删除</button>
                    </div>

                    <div className="detail-section">
                      <strong>补签记录</strong>
                      <div className="backfill">
                        <input
                          type="date"
                          value={backfill[habit.id]?.date || ""}
                          max={today}
                          onChange={(e) => setBackfill((prev) => ({
                            ...prev,
                            [habit.id]: { ...(prev[habit.id] || {}), date: e.target.value }
                          }))}
                        />
                        <input
                          value={backfill[habit.id]?.note || ""}
                          placeholder="补签备注（可选）"
                          onChange={(e) => setBackfill((prev) => ({
                            ...prev,
                            [habit.id]: { ...(prev[habit.id] || {}), note: e.target.value }
                          }))}
                        />
                        <select
                          value={backfill[habit.id]?.mood || 3}
                          onChange={(e) => setBackfill((prev) => ({
                            ...prev,
                            [habit.id]: { ...(prev[habit.id] || {}), mood: Number(e.target.value) }
                          }))}
                        >
                          {MOOD_LEVELS.map((m) => (
                            <option key={m} value={m}>心情 {m}</option>
                          ))}
                        </select>
                        <button className="ghost" type="button" onClick={() => handleBackfill(habit.id)}>补签</button>
                      </div>
                    </div>

                    <div className="detail-section">
                      <strong>提醒时间</strong>
                      <div className="reminder-edit">
                        <label>提醒时间</label>
                        <input
                          type="time"
                          value={habit.reminder_time || ""}
                          onChange={(e) => updateReminder(habit, e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="detail-head">
                      <strong>最近记录</strong>
                      <span className="muted">展示最近 6 次</span>
                    </div>
                    <div className={`detail-list ${detailList.length ? "dashed-frame" : ""}`}>
                      {detailList.length === 0 ? (
                        <div className="empty-hint compact">
                          <strong>暂无记录</strong>
                          <span className="muted">完成一次打卡后会显示在这里。</span>
                        </div>
                      ) : detailList.map((item) => (
                        <div className="detail-item" key={`${item.habit_id}_${item.date}`}>
                          <span>{item.date}</span>
                          <span>心情 {item.mood_level || 3}</span>
                          <span>{item.note || "（无备注）"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
