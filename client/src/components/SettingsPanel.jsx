export default function SettingsPanel({
  userId,
  authName,
  authPin,
  onAuthNameChange,
  onAuthPinChange,
  onLogin,
  onLogout,
  authMsg,
  notifEnabled,
  onToggleNotification,
  uiDensity,
  onUiDensityChange,
  effectsEnabled,
  onToggleEffects,
  onExport,
  onImport,
  fileRef
}) {
  return (
    <section className="panel settings">
      <div className="panel-head">
        <div>
          <h2>设置中心</h2>
          <p>同步、通知与数据管理都在这里。</p>
        </div>
        <div className="sync-status">
          <span>当前空间：<strong>{userId === "default" ? "默认" : userId}</strong></span>
        </div>
      </div>
      <div className="settings-grid">
        <div className="settings-card">
          <h3>同步中心</h3>
          <p className="muted">同一同步码即同一数据空间，多设备可共享。</p>
          <div className="sync-form">
            <input
              value={authName}
              onChange={(e) => onAuthNameChange(e.target.value)}
              placeholder="同步码（例如：xiaowang）"
              aria-label="同步码"
            />
            <input
              value={authPin}
              onChange={(e) => onAuthPinChange(e.target.value)}
              placeholder="PIN（4~12 位）"
              aria-label="PIN"
            />
            <button className="primary" type="button" onClick={onLogin}>登录/创建</button>
            <button className="ghost" type="button" onClick={onLogout}>切换默认</button>
          </div>
          {authMsg && <div className="sync-msg">{authMsg}</div>}
        </div>

        <div className="settings-card">
          <h3>提醒设置</h3>
          <p className="muted">开启浏览器提醒，按习惯时间发送通知。</p>
          <button className={`ghost ${notifEnabled ? "active" : ""}`} type="button" onClick={onToggleNotification}>
            {notifEnabled ? "提醒已开启" : "开启提醒"}
          </button>
        </div>

        <div className="settings-card">
          <h3>界面体验</h3>
          <p className="muted">调整信息密度与动效表现。</p>
          <div className="settings-actions">
            <div className="density-toggle">
              <button
                className={`ghost ${uiDensity === "comfortable" ? "active" : ""}`}
                type="button"
                onClick={() => onUiDensityChange("comfortable")}
              >
                舒适
              </button>
              <button
                className={`ghost ${uiDensity === "compact" ? "active" : ""}`}
                type="button"
                onClick={() => onUiDensityChange("compact")}
              >
                紧凑
              </button>
            </div>
            <button className={`ghost ${effectsEnabled ? "active" : ""}`} type="button" onClick={onToggleEffects}>
              {effectsEnabled ? "动效已开启" : "动效已关闭"}
            </button>
          </div>
        </div>

        <div className="settings-card">
          <h3>数据管理</h3>
          <p className="muted">导出备份或导入历史数据。</p>
          <div className="settings-actions">
            <button className="ghost" type="button" onClick={onExport}>导出 JSON</button>
            <button className="ghost" type="button" onClick={() => fileRef.current?.click()}>导入 JSON</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json" onChange={onImport} hidden />
        </div>
      </div>
    </section>
  );
}
