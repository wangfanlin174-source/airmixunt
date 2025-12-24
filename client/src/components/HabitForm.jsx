export default function HabitForm({
  name,
  onNameChange,
  colors,
  color,
  onColorChange,
  templates,
  onTemplatePick,
  goalMode,
  onGoalModeChange,
  goal,
  onGoalChange,
  goalStreak,
  onGoalStreakChange,
  goals,
  streakTargets,
  tagInput,
  onTagChange,
  reminderTime,
  onReminderChange,
  onSubmit,
  habitsCount,
  todayCheckins
}) {
  const isCustomColor = !colors.includes(color);
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>创建习惯</h2>
          <p>尽量具体，并确保 10 分钟内能完成。</p>
        </div>
        <div className="stats">
          <div>
            <span className="stat-label">习惯总数</span>
            <strong>{habitsCount}</strong>
          </div>
          <div>
            <span className="stat-label">今日已打卡</span>
            <strong>{todayCheckins}</strong>
          </div>
        </div>
      </div>

      <form className="habit-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="habit-name">习惯名称</label>
        <input
          className="field field-name"
          id="habit-name"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="例如：10 分钟拉伸"
          maxLength={60}
        />
        {templates?.length ? (
          <div className="template-row field field-template">
            <span className="template-label">模板</span>
            <div className="template-list">
              {templates.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  className="template-chip"
                  onClick={() => onTemplatePick(tpl)}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="color-picker field field-color">
          <span className="color-label">颜色</span>
          <div className="color-row">
            {colors.map((c) => (
              <button
                type="button"
                key={c}
                className={`color-dot ${color === c ? "selected" : ""}`}
                style={{ background: c }}
                onClick={() => onColorChange(c)}
                aria-label={`选择颜色 ${c}`}
              />
            ))}
            <label
              className={`color-dot color-custom ${isCustomColor ? "selected" : ""}`}
              aria-label="自定义颜色"
              title="自定义颜色"
            >
              <input
                type="color"
                value={color}
                onChange={(e) => onColorChange(e.target.value)}
                aria-label="选择自定义颜色"
              />
            </label>
          </div>
        </div>
        <div className="goal-group field field-goal">
          <div className="goal-row">
            <span className="goal-label">目标模式</span>
            <select value={goalMode} onChange={(e) => onGoalModeChange(e.target.value)}>
              <option value="weekly">每周次数</option>
              <option value="streak">连续天数</option>
            </select>
          </div>
          {goalMode === "weekly" ? (
            <div className="goal-row">
              <span className="goal-label">每周目标</span>
              <select value={goal} onChange={(e) => onGoalChange(Number(e.target.value))}>
                {goals.map((g) => (
                  <option key={g} value={g}>{g} 次/周</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="goal-row">
              <span className="goal-label">连胜目标</span>
              <select value={goalStreak} onChange={(e) => onGoalStreakChange(Number(e.target.value))}>
                {streakTargets.map((g) => (
                  <option key={g} value={g}>{g} 天</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="tag-row field field-tag">
          <label className="sr-only" htmlFor="habit-tags">标签</label>
          <input
            id="habit-tags"
            value={tagInput}
            onChange={(e) => onTagChange(e.target.value)}
            placeholder="标签：健康,学习,运动"
          />
        </div>
        <div className="reminder-row field field-reminder">
          <label htmlFor="habit-reminder">提醒时间</label>
          <input id="habit-reminder" type="time" value={reminderTime} onChange={(e) => onReminderChange(e.target.value)} />
        </div>
        <button className="primary submit-btn" type="submit">添加习惯</button>
      </form>
    </section>
  );
}
