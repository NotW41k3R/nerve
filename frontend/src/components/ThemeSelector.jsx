import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

/* ── Swatches shown in the picker ───────────────────────────── */
const THEMES = [
  {
    id: "default",
    name: "Nerve (Default)",
    swatches: ["#0a0e1a", "#1a2235", "#f1f5f9", "#3b82f6", "#06b6d4"],
  },
  {
    id: "onedark",
    name: "One Dark Pro",
    swatches: ["#282C34", "#21252B", "#ABB2BF", "#61AFEF", "#98C379"],
  },
  {
    id: "rosequartz",
    name: "Rose Quartz Dark",
    swatches: ["#1A1A1D", "#3B1C32", "#DCD7C9", "#A64D79", "#9BC09C"],
  },
  {
    id: "sakura-pro",
    name: "Sakura Professional",
    swatches: ["#FAF9F6", "#F3E9ED", "#4A4E69", "#D896A8", "#78909C"],
  },
  {
    id: "orchid-data",
    name: "Orchid Analytical",
    swatches: ["#FFFFFF", "#F0F2F5", "#2D3436", "#A29BFE", "#E84393"],
  }
];

export default function ThemeSelector() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState(
    () => localStorage.getItem('nerve_theme') || 'default'
  );

  /* Apply theme to <html> on mount and on change */
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    localStorage.setItem('nerve_theme', activeTheme);
    window.dispatchEvent(new Event('theme_changed'));
  }, [activeTheme]);

  /* Close on Escape */
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') setIsOpen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen]);

  const select = (id) => { setActiveTheme(id); setIsOpen(false); };

  return (
    <div style={{ position: 'relative' }}>
      {/* ── Trigger button ── */}
      <button className="simulate-btn" onClick={() => setIsOpen(o => !o)} title="Change theme">
        <span className="icon">🎨</span> Themes
      </button>

      {/* ── Dropdown ── */}
      {isOpen && (
        <>
          {/* Close backdrop */}
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
            onClick={() => setIsOpen(false)}
          />

          {/* Panel — positioned relative to the button */}
          <div className="theme-panel" style={{ zIndex: 9999, top: '100%', right: 0, marginTop: '8px' }}>
            <div className="theme-panel-header">
              <span>Choose Theme</span>
            </div>
            {THEMES.map(theme => (
              <button
                key={theme.id}
                className={`theme-option${activeTheme === theme.id ? ' active' : ''}`}
                onClick={() => select(theme.id)}
              >
                <div className="theme-swatches">
                  {theme.swatches.map((c, i) => (
                    <span key={i} className="theme-swatch" style={{ background: c }} />
                  ))}
                </div>
                <span className="theme-name">{theme.name}</span>
                {activeTheme === theme.id && <span className="theme-check">✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
