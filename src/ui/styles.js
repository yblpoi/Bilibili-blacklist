export const APP_CSS = String.raw`
:host {
  color-scheme: light;
  --bg: #ffffff;
  --bg-elevated: #ffffff;
  --bg-soft: #f8fafc;
  --bg-muted: #f3f5f8;
  --bg-hover: #f6f8fb;
  --input-bg: #ffffff;
  --text: #18191c;
  --text-strong: #1f2937;
  --text-soft: #4b5563;
  --text-muted: #7b8494;
  --text-faint: #8b93a1;
  --placeholder: #a0a8b5;
  --border: #e4e9f0;
  --border-strong: #d9e0e9;
  --border-hover: #bcc7d6;
  --divider: #edf0f4;
  --accent: #fb7299;
  --accent-strong: #f25d89;
  --accent-text: #c63d68;
  --accent-soft: #fff2f6;
  --accent-border: #ffd4e1;
  --accent-hover-soft: #ffe6ee;
  --danger: #d93f5f;
  --danger-hover: #c53554;
  --danger-text: #c62f4b;
  --danger-soft: #fff4f6;
  --danger-border: #f7c8d2;
  --blue: #00aeec;
  --blue-soft: #eef8ff;
  --blue-text: #0b6e98;
  --green: #14815f;
  --green-soft: #effaf5;
  --green-border: #b5e5d4;
  --warn: #8a5a0a;
  --warn-soft: #fff9ed;
  --warn-border: #fde4b6;
  --info-bg: #f4f9ff;
  --info-border: #dbeafe;
  --info-text: #334155;
  --code-bg: #f6f8fb;
  --code-text: #4b5563;
  --badge-bg: #eef2f7;
  --badge-text: #5b6676;
  --meter-bg: #e8eef6;
  --backdrop: rgba(15, 23, 42, .5);
  --fab-bg: rgba(255, 255, 255, .96);
  --panel-shadow: 0 24px 64px rgba(24, 34, 52, .2), 0 4px 16px rgba(24, 34, 52, .08);
  --modal-shadow: 0 28px 90px rgba(15, 23, 42, .32), 0 6px 22px rgba(15, 23, 42, .14);
  --fab-shadow: 0 8px 24px rgba(42, 54, 74, .16), 0 1px 2px rgba(42, 54, 74, .08);
  --fab-hover-shadow: 0 10px 28px rgba(42, 54, 74, .2);
  --focus-ring: rgba(0, 174, 236, .28);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text);
}
:host([data-bb-theme="dark"]) {
  color-scheme: dark;
  --bg: #171a21;
  --bg-elevated: #1d212b;
  --bg-soft: #222733;
  --bg-muted: #262c39;
  --bg-hover: #2a3140;
  --input-bg: #202633;
  --text: #e9ecf3;
  --text-strong: #f2f4f8;
  --text-soft: #c3cad7;
  --text-muted: #9aa5b8;
  --text-faint: #828ea3;
  --placeholder: #7b879b;
  --border: #313948;
  --border-strong: #3c4759;
  --border-hover: #526078;
  --divider: #29303d;
  --accent: #ff80a3;
  --accent-strong: #ff96b3;
  --accent-text: #ff9fba;
  --accent-soft: #3b2430;
  --accent-border: #6e4358;
  --accent-hover-soft: #4a2b39;
  --danger: #e25977;
  --danger-hover: #ef6c88;
  --danger-text: #ff9db2;
  --danger-soft: #3c232c;
  --danger-border: #704151;
  --blue: #3cc5f4;
  --blue-soft: #1d3342;
  --blue-text: #82d9fa;
  --green: #43c498;
  --green-soft: #1c342e;
  --green-border: #365b50;
  --warn: #f0c36b;
  --warn-soft: #352e20;
  --warn-border: #5e4c2c;
  --info-bg: #1f2d3c;
  --info-border: #344a60;
  --info-text: #c8d8e9;
  --code-bg: #222836;
  --code-text: #c5cfde;
  --badge-bg: #2d3443;
  --badge-text: #b9c3d3;
  --meter-bg: #2a3240;
  --backdrop: rgba(0, 0, 0, .64);
  --fab-bg: rgba(27, 31, 41, .94);
  --panel-shadow: 0 26px 72px rgba(0, 0, 0, .56), 0 4px 18px rgba(0, 0, 0, .35);
  --modal-shadow: 0 30px 96px rgba(0, 0, 0, .62), 0 6px 26px rgba(0, 0, 0, .4);
  --fab-shadow: 0 8px 26px rgba(0, 0, 0, .5), 0 1px 2px rgba(0, 0, 0, .3);
  --fab-hover-shadow: 0 12px 32px rgba(0, 0, 0, .56);
  --focus-ring: rgba(80, 200, 255, .42);
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, select, textarea { font: inherit; }
button { -webkit-tap-highlight-color: transparent; }
select option { background: var(--bg-elevated); color: var(--text); }

.bb-fab {
  position: fixed;
  right: 0;
  bottom: auto;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 124px;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--accent-border);
  border-radius: 14px;
  background: var(--fab-bg);
  color: var(--accent-text);
  box-shadow: var(--fab-shadow);
  font-weight: 650;
  font-size: 14px;
  letter-spacing: .01em;
  cursor: grab;
  user-select: none;
  touch-action: none;
  white-space: nowrap;
  overflow: hidden;
  backdrop-filter: blur(8px);
  transition: opacity .25s ease, box-shadow .15s ease, transform .15s ease, background .15s ease,
    width .18s ease, border-radius .2s ease, padding .18s ease, gap .18s ease;
}
.bb-fab:hover { transform: translateY(-1px); background: var(--bg-elevated); box-shadow: var(--fab-hover-shadow); }
.bb-fab:active { transform: translateY(0); }
.bb-fab--docked-left { border-radius: 0 14px 14px 0; border-left-width: 0; }
.bb-fab--docked-right { border-radius: 14px 0 0 14px; border-right-width: 0; }
.bb-fab--idle { opacity: var(--fab-idle-opacity, .22); box-shadow: none; }
.bb-fab--idle:hover, .bb-fab--idle:focus-visible { opacity: 1; box-shadow: var(--fab-shadow); }
.bb-fab--dragging {
  cursor: grabbing;
  opacity: 1 !important;
  box-shadow: var(--fab-hover-shadow);
}
.bb-fab:focus-visible, .bb-btn:focus-visible, .bb-icon-btn:focus-visible, .bb-tab:focus-visible,
.bb-input:focus-visible, .bb-textarea:focus-visible, .bb-select:focus-visible {
  outline: 3px solid var(--focus-ring);
  outline-offset: 2px;
}
.bb-fab__dot {
  width: 8px; height: 8px; border-radius: 999px; background: var(--accent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 18%, transparent); flex: 0 0 auto;
  transition: width .18s ease, opacity .12s ease;
}
.bb-fab__label {
  flex: 0 0 auto; max-width: 96px; overflow: hidden; white-space: nowrap;
  transition: max-width .18s ease, opacity .12s ease;
}
.bb-fab__glyph {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  width: 18px; max-width: 0; opacity: 0; overflow: hidden;
  font-size: 18px; font-weight: 700; line-height: 1;
  transition: max-width .18s ease, opacity .14s ease;
}
.bb-fab--compact {
  width: 42px; height: 42px; padding: 0; gap: 0; border-radius: 999px;
  border-left-width: 1px; border-right-width: 1px;
}
.bb-fab--compact .bb-fab__dot { width: 0; opacity: 0; }
.bb-fab--compact .bb-fab__label { max-width: 0; opacity: 0; }
.bb-fab--compact .bb-fab__glyph { max-width: 24px; opacity: 1; }

.bb-panel {
  position: fixed;
  right: 24px;
  bottom: 78px;
  z-index: 2147483001;
  display: flex;
  flex-direction: column;
  width: 468px;
  max-width: calc(100vw - 24px);
  max-height: min(82vh, 760px);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--bg);
  color: var(--text);
  box-shadow: var(--panel-shadow);
}
.bb-panel__header { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; padding: 16px 16px 10px 20px; }
.bb-panel__heading { min-width: 0; flex: 1; }
.bb-panel__title { margin: 0; font-size: 17px; line-height: 1.3; font-weight: 700; letter-spacing: -.01em; color: var(--text-strong); }
.bb-panel__subtitle { display: flex; align-items: center; gap: 6px; margin-top: 4px; color: var(--text-muted); font-size: 12px; }
.bb-panel__subtitle::before { content: ""; width: 6px; height: 6px; border-radius: 99px; background: var(--green); }

.bb-icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 32px; height: 32px; border: 0; border-radius: 9px; background: transparent;
  color: var(--text-muted); font-size: 22px; line-height: 1; cursor: pointer;
}
.bb-icon-btn:hover { background: var(--bg-muted); color: var(--text-strong); }

.bb-tabs { display: flex; gap: 2px; flex: 0 0 auto; padding: 0 14px; border-bottom: 1px solid var(--divider); overflow-x: auto; scrollbar-width: none; }
.bb-tabs::-webkit-scrollbar { display: none; }
.bb-tab {
  position: relative; flex: 0 0 auto; padding: 10px 11px 11px; border: 0; background: transparent;
  color: var(--text-muted); font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer;
}
.bb-tab:hover { color: var(--text-strong); }
.bb-tab[aria-selected="true"] { color: var(--accent-text); }
.bb-tab[aria-selected="true"]::after { content: ""; position: absolute; left: 11px; right: 11px; bottom: -1px; height: 2px; border-radius: 2px; background: var(--accent); }
.bb-tabpane { padding: 16px 18px 20px; }
.bb-panel__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.bb-panel__body::-webkit-scrollbar { width: 8px; }
.bb-panel__body::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 8px; }

.bb-section-title { margin: 0 0 6px; font-size: 14px; font-weight: 700; color: var(--text-strong); }
.bb-muted { color: var(--text-muted); font-size: 12px; }
.bb-hint { margin: 6px 0 0; color: var(--text-muted); font-size: 12px; line-height: 1.55; }
.bb-error-text { margin: 8px 0 0; color: var(--danger-text); font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-success-text { margin: 8px 0 0; color: var(--green); font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-code-line { margin-top: 6px; padding: 7px 9px; border-radius: 8px; background: var(--code-bg); color: var(--code-text); font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; overflow-wrap: anywhere; }

.bb-field { display: block; margin: 0 0 13px; }
.bb-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 5px; color: var(--text-soft); font-size: 12px; font-weight: 650; }
.bb-input, .bb-textarea, .bb-select {
  display: block; width: 100%; border: 1px solid var(--border-strong); border-radius: 9px;
  background: var(--input-bg); color: var(--text); font-size: 13px;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.bb-input, .bb-select { height: 36px; padding: 0 10px; }
.bb-select { padding-right: 26px; }
.bb-textarea { min-height: 76px; padding: 9px 10px; line-height: 1.55; resize: vertical; }
.bb-input::placeholder, .bb-textarea::placeholder { color: var(--placeholder); }
.bb-input:hover, .bb-textarea:hover, .bb-select:hover { border-color: var(--border-hover); }
.bb-input:focus, .bb-textarea:focus, .bb-select:focus { outline: none; border-color: var(--blue); box-shadow: 0 0 0 3px var(--focus-ring); }
.bb-range-row { display: flex; align-items: center; gap: 12px; }
.bb-range-row input[type="range"] { flex: 1 1 auto; min-width: 0; height: 24px; accent-color: var(--accent); cursor: pointer; }
.bb-range-value { flex: 0 0 auto; min-width: 46px; text-align: right; color: var(--accent-text); font-size: 13px; font-weight: 650; font-variant-numeric: tabular-nums; }

.bb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 34px; padding: 0 12px;
  border: 1px solid transparent; border-radius: 9px; font-size: 13px; font-weight: 650; white-space: nowrap; cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease, transform .1s ease;
}
.bb-btn:active:not(:disabled) { transform: translateY(1px); }
.bb-btn:disabled { opacity: .48; cursor: not-allowed; }
.bb-btn--primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.bb-btn--primary:hover:not(:disabled) { background: var(--accent-strong); border-color: var(--accent-strong); }
.bb-btn--danger { background: var(--danger); border-color: var(--danger); color: #fff; }
.bb-btn--danger:hover:not(:disabled) { background: var(--danger-hover); border-color: var(--danger-hover); }
.bb-btn--ghost { background: var(--bg-elevated); border-color: var(--border-strong); color: var(--text-soft); }
.bb-btn--ghost:hover:not(:disabled) { background: var(--bg-hover); color: var(--text-strong); }
.bb-btn--soft { background: var(--accent-soft); border-color: var(--accent-border); color: var(--accent-text); }
.bb-btn--soft:hover:not(:disabled) { background: var(--accent-hover-soft); }
.bb-btn--small { min-height: 28px; padding: 0 9px; font-size: 12px; border-radius: 7px; }
.bb-btn--block { width: 100%; }

.bb-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.bb-toolbar--end { justify-content: flex-end; }
.bb-row { display: flex; align-items: center; gap: 8px; }
.bb-row--between { justify-content: space-between; }
.bb-grow { min-width: 0; flex: 1; }
.bb-stack { display: flex; flex-direction: column; gap: 8px; }

.bb-card { margin: 10px 0; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-elevated); }
.bb-card--soft { background: var(--bg-soft); }
.bb-editor-card { transition: border-color .2s ease, box-shadow .2s ease; }
.bb-editor-card--pulse { border-color: var(--blue); box-shadow: 0 0 0 3px var(--focus-ring); }
.bb-banner { margin: 0 0 12px; padding: 10px 12px; border: 1px solid var(--info-border); border-radius: 10px; background: var(--info-bg); color: var(--info-text); font-size: 12px; line-height: 1.6; }
.bb-banner--warn { border-color: var(--warn-border); background: var(--warn-soft); color: var(--warn); }
.bb-banner--error { border-color: var(--danger-border); background: var(--danger-soft); color: var(--danger-text); }

.bb-scroll-list { max-height: 190px; margin: 8px 0 0; border: 1px solid var(--border); border-radius: 10px; overflow-y: auto; background: var(--bg-elevated); }
.bb-scroll-list::-webkit-scrollbar { width: 7px; }
.bb-scroll-list::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 8px; }
.bb-list-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--divider); font-size: 12px; line-height: 1.5; }
.bb-list-row:last-child { border-bottom: 0; }
.bb-list-row input[type="checkbox"] { flex: 0 0 auto; width: 15px; height: 15px; margin: 2px 0 0; accent-color: var(--accent); }
.bb-list-row__main { min-width: 0; flex: 1; }
.bb-list-row__title { color: var(--text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bb-list-row__meta { margin-top: 1px; color: var(--text-faint); font-size: 11px; overflow-wrap: anywhere; }
.bb-list-row--blocked { opacity: .7; background: var(--bg-soft); }
.bb-candidate-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--text-strong); }
.bb-candidate-head strong { font-size: 13px; overflow-wrap: anywhere; }
.bb-candidate-reason { margin: 4px 0 0; color: var(--text-soft); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
.bb-candidate-evidence { margin-top: 3px; color: var(--text-faint); font-size: 11px; line-height: 1.55; overflow-wrap: anywhere; }
.bb-features { margin: 5px 0 10px; padding-left: 20px; color: var(--text-soft); font-size: 13px; line-height: 1.65; }
.bb-features li { margin: 2px 0; overflow-wrap: anywhere; }
.bb-empty { padding: 14px; color: var(--text-faint); text-align: center; font-size: 12px; }
.bb-link, .bb-candidate-link { color: var(--blue-text); text-decoration: none; }
.bb-link:hover, .bb-candidate-link:hover { text-decoration: underline; }
.bb-candidate-link { font-size: 13px; font-weight: 700; overflow-wrap: anywhere; }
.bb-candidate-link__icon { font-size: 11px; margin-left: 2px; opacity: .8; }

.bb-chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-soft); font-size: 12px; line-height: 1.4; }
.bb-chip--pink { background: var(--accent-soft); color: var(--accent-text); }
.bb-chip--blue { background: var(--blue-soft); color: var(--blue-text); }
.bb-chip--green { background: var(--green-soft); color: var(--green); }
.bb-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 5px; background: var(--badge-bg); color: var(--badge-text); font-size: 11px; line-height: 1.55; font-weight: 600; }
.bb-badge--ai { background: var(--accent-soft); color: var(--accent-text); }
.bb-badge--keyword { background: var(--blue-soft); color: var(--blue-text); }
.bb-badge--danger { background: var(--danger-soft); color: var(--danger-text); }

.bb-checkline { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--text-soft); cursor: pointer; }
.bb-checkline input[type="radio"], .bb-checkline input[type="checkbox"] { accent-color: var(--accent); width: 15px; height: 15px; margin: 0; }
.bb-radio-group { display: flex; flex-direction: column; gap: 7px; margin: 8px 0; }
.bb-selected-count { color: var(--accent-text); font-weight: 650; font-size: 12px; }
.bb-progress { margin-top: 10px; padding: 9px 10px; border-radius: 9px; background: var(--info-bg); color: var(--info-text); font-size: 12px; line-height: 1.55; }
.bb-progress--error { background: var(--danger-soft); color: var(--danger-text); }
.bb-progress--success { background: var(--green-soft); color: var(--green); }
.bb-meter { height: 7px; margin-bottom: 9px; border-radius: 999px; background: var(--meter-bg); overflow: hidden; }
.bb-meter__fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent), var(--accent-strong)); transition: width .2s ease; }
.bb-sep { height: 1px; margin: 14px 0; border: 0; background: var(--divider); }
.bb-note { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--bg-soft); color: var(--text-muted); font-size: 12px; line-height: 1.6; }
.bb-kv { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; font-size: 12px; }
.bb-kv dt { color: var(--text-faint); }
.bb-kv dd { margin: 0; color: var(--text-soft); overflow-wrap: anywhere; }

.bb-source-list { display: flex; flex-direction: column; gap: 8px; margin-top: 9px; }
.bb-source-row {
  display: flex; align-items: center; gap: 9px; padding: 10px 10px 10px 11px;
  border: 1px solid var(--border); border-radius: 11px; background: var(--bg-soft);
}
.bb-source-row--active { border-color: var(--accent-border); background: var(--accent-soft); }
.bb-source-row input[type="radio"] { width: 15px; height: 15px; margin: 0; accent-color: var(--accent); flex: 0 0 auto; }
.bb-source-row__main { min-width: 0; flex: 1; }
.bb-source-row__name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--text-strong); font-size: 13px; font-weight: 650; }
.bb-source-row__name span { overflow-wrap: anywhere; }
.bb-source-row__meta { margin-top: 2px; color: var(--text-faint); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
.bb-source-row__actions { flex: 0 0 auto; display: flex; gap: 5px; }
.bb-source-list .bb-empty { padding: 10px; }

.bb-modal-root { position: fixed; inset: 0; z-index: 2147483640; display: flex; align-items: center; justify-content: center; padding: 18px; }
.bb-modal-backdrop { position: absolute; inset: 0; background: var(--backdrop); backdrop-filter: blur(2px); }
.bb-modal {
  position: relative; z-index: 1; display: flex; flex-direction: column;
  width: min(500px, calc(100vw - 28px)); max-height: min(84vh, 760px);
  border: 1px solid var(--border); border-radius: 16px; background: var(--bg); color: var(--text);
  box-shadow: var(--modal-shadow); overflow: hidden;
}
.bb-modal--wide { width: min(640px, calc(100vw - 28px)); }
.bb-modal__header { display: flex; flex: 0 0 auto; align-items: flex-start; gap: 12px; padding: 18px 18px 8px 20px; }
.bb-modal__title { flex: 1; margin: 0; font-size: 16px; line-height: 1.45; font-weight: 700; color: var(--text-strong); }
.bb-modal__close { margin: -4px -4px 0 0; }
.bb-modal__body { flex: 1 1 auto; min-height: 0; padding: 6px 20px 16px; overflow-y: auto; font-size: 13px; line-height: 1.65; color: var(--text); }
.bb-modal__body p { margin: 0 0 8px; }
.bb-modal__body ul { margin: 6px 0 8px; padding-left: 20px; }
.bb-modal__body li { margin: 3px 0; overflow-wrap: anywhere; }
.bb-modal__footer { display: flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 12px 20px 16px; border-top: 1px solid var(--divider); background: var(--bg-soft); }

.bb-toasts { position: fixed; left: 50%; bottom: 26px; z-index: 2147483646; display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(440px, calc(100vw - 32px)); transform: translateX(-50%); pointer-events: none; }
.bb-toast { max-width: 100%; padding: 10px 14px; border-radius: 10px; background: #1f2937; color: #fff; box-shadow: 0 10px 28px rgba(15, 23, 42, .22); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; pointer-events: auto; cursor: pointer; animation: bb-toast-in .18s ease-out; transition: opacity .18s ease, transform .18s ease; }
.bb-toast--success { background: #0f765d; }
.bb-toast--error { background: #b52d47; }
.bb-toast--warning { background: #8a5a0a; }
.bb-toast.is-leaving { opacity: 0; transform: translateY(5px); }
@keyframes bb-toast-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

.bb-actions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
details > summary { list-style-position: inside; }
@media (max-width: 560px) {
  .bb-panel { left: 12px; right: 12px; bottom: 66px; width: auto; max-height: calc(100vh - 86px); }
  .bb-tabpane { padding: 14px; }
  .bb-actions-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}
`;
