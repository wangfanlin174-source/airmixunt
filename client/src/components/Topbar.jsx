import logoImage from "../0995A0A0-6528-4F4E-A9F3-F877055FEEDC.jpeg";

export default function Topbar({
  showArchived,
  showSettings,
  onToggleArchived,
  onToggleSettings,
  onRefresh
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="logo" aria-hidden="true">
          <img className="logo-image" src={logoImage} alt="FocusFlow 标志" />
        </div>
        <div>
          <h1>FocusFlow</h1>
          <p>用温和的节奏，建立你的习惯连胜。</p>
        </div>
      </div>
      <div className="top-actions">
        <button className={`ghost ${showArchived ? "active" : ""}`} type="button" onClick={onToggleArchived}>
          {showArchived ? "隐藏归档" : "显示归档"}
        </button>
        <button className={`ghost ${showSettings ? "active" : ""}`} type="button" onClick={onToggleSettings}>
          设置
        </button>
        <button className="ghost" type="button" onClick={onRefresh}>刷新</button>
      </div>
    </header>
  );
}
