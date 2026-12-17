export const APP_CSS = String.raw`
:host {
  color-scheme: light;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: #18191c;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, select, textarea { font: inherit; }
button { -webkit-tap-highlight-color: transparent; }

.bb-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 16px;
  border: 1px solid rgba(251, 114, 153, .28);
  border-radius: 999px;
  background: rgba(255, 255, 255, .96);
  color: #d94875;
  box-shadow: 0 8px 24px rgba(42, 54, 74, .16), 0 1px 2px rgba(42, 54, 74, .08);
  font-weight: 650;
  font-size: 14px;
  letter-spacing: .01em;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: transform .15s ease, box-shadow .15s ease, background .15s ease;
}
.bb-fab:hover { transform: translateY(-1px); background: #fff; box-shadow: 0 10px 28px rgba(42, 54, 74, .2); }
.bb-fab:active { transform: translateY(0); }
.bb-fab:focus-visible, .bb-btn:focus-visible, .bb-icon-btn:focus-visible, .bb-tab:focus-visible,
.bb-input:focus-visible, .bb-textarea:focus-visible, .bb-select:focus-visible {
  outline: 3px solid rgba(0, 174, 236, .28);
  outline-offset: 2px;
}
.bb-fab__dot { width: 8px; height: 8px; border-radius: 999px; background: #fb7299; box-shadow: 0 0 0 4px rgba(251, 114, 153, .16); }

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
  border: 1px solid rgba(226, 230, 237, .95);
  border-radius: 18px;
  background: #fff;
  color: #18191c;
  box-shadow: 0 24px 64px rgba(24, 34, 52, .2), 0 4px 16px rgba(24, 34, 52, .08);
}
.bb-panel__header {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  padding: 16px 16px 10px 20px;
}
.bb-panel__heading { min-width: 0; flex: 1; }
.bb-panel__title { margin: 0; font-size: 17px; line-height: 1.3; font-weight: 700; letter-spacing: -.01em; }
.bb-panel__subtitle { display: flex; align-items: center; gap: 6px; margin-top: 4px; color: #7b8494; font-size: 12px; }
.bb-panel__subtitle::before { content: ""; width: 6px; height: 6px; border-radius: 99px; background: #19a974; }

.bb-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #6b7280;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.bb-icon-btn:hover { background: #f3f5f8; color: #18191c; }

.bb-tabs {
  display: flex;
  gap: 2px;
  flex: 0 0 auto;
  padding: 0 14px;
  border-bottom: 1px solid #edf0f4;
  overflow-x: auto;
  scrollbar-width: none;
}
.bb-tabs::-webkit-scrollbar { display: none; }
.bb-tab {
  position: relative;
  flex: 0 0 auto;
  padding: 10px 11px 11px;
  border: 0;
  background: transparent;
  color: #6b7280;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.bb-tab:hover { color: #18191c; }
.bb-tab[aria-selected="true"] { color: #d94875; }
.bb-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 11px;
  right: 11px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #fb7299;
}
.bb-tabpane { padding: 16px 18px 20px; }
.bb-panel__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.bb-panel__body::-webkit-scrollbar { width: 8px; }
.bb-panel__body::-webkit-scrollbar-thumb { background: #dfe5ee; border-radius: 8px; }

.bb-section-title { margin: 0 0 6px; font-size: 14px; font-weight: 700; color: #1f2937; }
.bb-muted { color: #7b8494; font-size: 12px; }
.bb-hint { margin: 6px 0 0; color: #7b8494; font-size: 12px; line-height: 1.55; }
.bb-error-text { margin: 8px 0 0; color: #c62f4b; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-success-text { margin: 8px 0 0; color: #14815f; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-code-line { margin-top: 6px; padding: 7px 9px; border-radius: 8px; background: #f6f8fb; color: #4b5563; font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; overflow-wrap: anywhere; }

.bb-field { display: block; margin: 0 0 13px; }
.bb-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 5px; color: #374151; font-size: 12px; font-weight: 650; }
.bb-input, .bb-textarea, .bb-select {
  display: block;
  width: 100%;
  border: 1px solid #d9e0e9;
  border-radius: 9px;
  background: #fff;
  color: #18191c;
  font-size: 13px;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.bb-input, .bb-select { height: 36px; padding: 0 10px; }
.bb-select { padding-right: 26px; }
.bb-textarea { min-height: 76px; padding: 9px 10px; line-height: 1.55; resize: vertical; }
.bb-input::placeholder, .bb-textarea::placeholder { color: #a0a8b5; }
.bb-input:hover, .bb-textarea:hover, .bb-select:hover { border-color: #bcc7d6; }
.bb-input:focus, .bb-textarea:focus, .bb-select:focus { outline: none; border-color: #00aeec; box-shadow: 0 0 0 3px rgba(0, 174, 236, .14); }

.bb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease, transform .1s ease;
}
.bb-btn:active:not(:disabled) { transform: translateY(1px); }
.bb-btn:disabled { opacity: .48; cursor: not-allowed; }
.bb-btn--primary { background: #fb7299; border-color: #fb7299; color: #fff; }
.bb-btn--primary:hover:not(:disabled) { background: #f25d89; border-color: #f25d89; }
.bb-btn--danger { background: #d93f5f; border-color: #d93f5f; color: #fff; }
.bb-btn--danger:hover:not(:disabled) { background: #c53554; border-color: #c53554; }
.bb-btn--ghost { background: #fff; border-color: #d9e0e9; color: #4b5563; }
.bb-btn--ghost:hover:not(:disabled) { background: #f6f8fb; color: #18191c; }
.bb-btn--soft { background: #fff2f6; border-color: #ffd4e1; color: #c63d68; }
.bb-btn--soft:hover:not(:disabled) { background: #ffe6ee; }
.bb-btn--small { min-height: 28px; padding: 0 9px; font-size: 12px; border-radius: 7px; }
.bb-btn--block { width: 100%; }

.bb-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.bb-toolbar--end { justify-content: flex-end; }
.bb-row { display: flex; align-items: center; gap: 8px; }
.bb-row--between { justify-content: space-between; }
.bb-grow { min-width: 0; flex: 1; }
.bb-stack { display: flex; flex-direction: column; gap: 8px; }

.bb-card { margin: 10px 0; padding: 12px; border: 1px solid #e8edf4; border-radius: 12px; background: #fff; }
.bb-card--soft { background: #f8fafc; }
.bb-banner { margin: 0 0 12px; padding: 10px 12px; border: 1px solid #dbeafe; border-radius: 10px; background: #f4f9ff; color: #334155; font-size: 12px; line-height: 1.6; }
.bb-banner--warn { border-color: #fde4b6; background: #fff9ed; color: #7a4a08; }
.bb-banner--error { border-color: #f7c8d2; background: #fff4f6; color: #9c243d; }

.bb-scroll-list {
  max-height: 190px;
  margin: 8px 0 0;
  border: 1px solid #e6ebf2;
  border-radius: 10px;
  overflow-y: auto;
  background: #fff;
}
.bb-scroll-list::-webkit-scrollbar { width: 7px; }
.bb-scroll-list::-webkit-scrollbar-thumb { background: #dfe5ee; border-radius: 8px; }
.bb-list-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border-bottom: 1px solid #f0f3f7; font-size: 12px; line-height: 1.5; }
.bb-list-row:last-child { border-bottom: 0; }
.bb-list-row input[type="checkbox"] { flex: 0 0 auto; width: 15px; height: 15px; margin: 2px 0 0; accent-color: #fb7299; }
.bb-list-row__main { min-width: 0; flex: 1; }
.bb-list-row__title { color: #1f2937; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bb-list-row__meta { margin-top: 1px; color: #8b93a1; font-size: 11px; overflow-wrap: anywhere; }
.bb-list-row--blocked { opacity: .7; background: #fafbfc; }
.bb-candidate-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: #1f2937; }
.bb-candidate-head strong { font-size: 13px; overflow-wrap: anywhere; }
.bb-candidate-reason { margin: 4px 0 0; color: #4b5563; font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
.bb-candidate-evidence { margin-top: 3px; color: #8b93a1; font-size: 11px; line-height: 1.55; overflow-wrap: anywhere; }
.bb-features { margin: 5px 0 10px; padding-left: 20px; color: #374151; font-size: 13px; line-height: 1.65; }
.bb-features li { margin: 2px 0; overflow-wrap: anywhere; }
.bb-empty { padding: 14px; color: #8b93a1; text-align: center; font-size: 12px; }

.bb-chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; background: #f2f5f9; color: #475569; font-size: 12px; line-height: 1.4; }
.bb-chip--pink { background: #fff0f5; color: #c63d68; }
.bb-chip--blue { background: #eef8ff; color: #126a93; }
.bb-chip--green { background: #edf9f4; color: #11765b; }
.bb-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 5px; background: #eef2f7; color: #5b6676; font-size: 11px; line-height: 1.55; font-weight: 600; }
.bb-badge--ai { background: #fff0f5; color: #c63d68; }
.bb-badge--keyword { background: #eef8ff; color: #126a93; }
.bb-badge--danger { background: #fff1f2; color: #be3349; }

.bb-checkline { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #4b5563; cursor: pointer; }
.bb-checkline input[type="radio"], .bb-checkline input[type="checkbox"] { accent-color: #fb7299; width: 15px; height: 15px; margin: 0; }
.bb-radio-group { display: flex; flex-direction: column; gap: 7px; margin: 8px 0; }
.bb-selected-count { color: #c63d68; font-weight: 650; }
.bb-progress { margin-top: 10px; padding: 9px 10px; border-radius: 9px; background: #f4f8fc; color: #40536a; font-size: 12px; line-height: 1.55; }
.bb-progress--error { background: #fff4f6; color: #9c243d; }
.bb-progress--success { background: #effaf5; color: #11765b; }
.bb-meter { height: 7px; margin-bottom: 9px; border-radius: 999px; background: #e8eef6; overflow: hidden; }
.bb-meter__fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, #fb7299, #ff9bb7); transition: width .2s ease; }
.bb-confirm-success { margin-top: 10px; }
.bb-sep { height: 1px; margin: 14px 0; border: 0; background: #edf0f4; }
.bb-note { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #f8fafc; color: #6b7280; font-size: 12px; line-height: 1.6; }
.bb-kv { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; font-size: 12px; }
.bb-kv dt { color: #8b93a1; }
.bb-kv dd { margin: 0; color: #374151; overflow-wrap: anywhere; }
.bb-link { color: #0b82b5; text-decoration: none; }
.bb-link:hover { text-decoration: underline; }

.bb-modal-root { position: fixed; inset: 0; z-index: 2147483640; display: flex; align-items: center; justify-content: center; padding: 18px; }
.bb-modal-backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, .5); backdrop-filter: blur(2px); }
.bb-modal {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(500px, calc(100vw - 28px));
  max-height: min(84vh, 760px);
  border: 1px solid rgba(255, 255, 255, .7);
  border-radius: 16px;
  background: #fff;
  color: #18191c;
  box-shadow: 0 28px 90px rgba(15, 23, 42, .32), 0 6px 22px rgba(15, 23, 42, .14);
  overflow: hidden;
}
.bb-modal--wide { width: min(640px, calc(100vw - 28px)); }
.bb-modal__header { display: flex; flex: 0 0 auto; align-items: flex-start; gap: 12px; padding: 18px 18px 8px 20px; }
.bb-modal__title { flex: 1; margin: 0; font-size: 16px; line-height: 1.45; font-weight: 700; }
.bb-modal__close { margin: -4px -4px 0 0; }
.bb-modal__body { flex: 1 1 auto; min-height: 0; padding: 6px 20px 16px; overflow-y: auto; font-size: 13px; line-height: 1.65; }
.bb-modal__body p { margin: 0 0 8px; }
.bb-modal__body ul { margin: 6px 0 8px; padding-left: 20px; }
.bb-modal__body li { margin: 3px 0; overflow-wrap: anywhere; }
.bb-modal__footer { display: flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 12px 20px 16px; border-top: 1px solid #edf0f4; background: #fcfdfe; }

.bb-toasts { position: fixed; left: 50%; bottom: 26px; z-index: 2147483646; display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(440px, calc(100vw - 32px)); transform: translateX(-50%); pointer-events: none; }
.bb-toast { max-width: 100%; padding: 10px 14px; border-radius: 10px; background: #1f2937; color: #fff; box-shadow: 0 10px 28px rgba(15, 23, 42, .22); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; pointer-events: auto; cursor: pointer; animation: bb-toast-in .18s ease-out; transition: opacity .18s ease, transform .18s ease; }
.bb-toast--success { background: #0f765d; }
.bb-toast--error { background: #b52d47; }
.bb-toast--warning { background: #8a5a0a; }
.bb-toast.is-leaving { opacity: 0; transform: translateY(5px); }
@keyframes bb-toast-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

.bb-actions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
@media (max-width: 560px) {
  .bb-fab { right: 12px; bottom: 14px; height: 40px; padding: 0 13px; }
  .bb-panel { left: 12px; right: 12px; bottom: 66px; width: auto; max-height: calc(100vh - 86px); }
  .bb-tabpane { padding: 14px; }
  .bb-actions-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}
`;
