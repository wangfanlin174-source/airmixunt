import { useEffect, useMemo, useState } from "react";

const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const useDailySummary = () => {
  const [dailyMood, setDailyMood] = useState(3);
  const [dailyEnergy, setDailyEnergy] = useState(3);
  const [dailyNote, setDailyNote] = useState("");
  const dailyKey = useMemo(() => `ff_daily_summary_${dateKey(new Date())}`, []);

  useEffect(() => {
    const raw = localStorage.getItem(dailyKey);
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      if (typeof data.mood === "number") setDailyMood(data.mood);
      if (typeof data.energy === "number") setDailyEnergy(data.energy);
      if (typeof data.note === "string") setDailyNote(data.note);
    } catch (_) {
      // 本地数据损坏时忽略
    }
  }, [dailyKey]);

  useEffect(() => {
    const payload = {
      mood: dailyMood,
      energy: dailyEnergy,
      note: String(dailyNote || "").slice(0, 200)
    };
    localStorage.setItem(dailyKey, JSON.stringify(payload));
  }, [dailyMood, dailyEnergy, dailyNote, dailyKey]);

  return {
    dailyMood,
    setDailyMood,
    dailyEnergy,
    setDailyEnergy,
    dailyNote,
    setDailyNote
  };
};
