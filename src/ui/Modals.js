import { el } from './dom.js';
import { getStats } from './stats.js';

const MODE_DESC = {
  signature: '3D arched overpasses across 11 exotic tilings & crossing rules.',
  classic: 'Flat 2D hexagonal board — pure planar Hex connection rules, zero 3D bridges.',
};

const OPPONENT_LABELS = {
  human: '2P Local',
  auto: 'vs Bot',
  easy: 'vs Easy Bot',
  medium: 'vs Medium Bot',
  hard: 'vs Hard Bot',
};

/**
 * Lightweight Welcome Overlay controller bound to #welcome-overlay in index.html.
 */
export class WelcomeOverlay {
  constructor({ overlayEl, onPlay, onModeChange, onDifficultyChange, onSettings, onHelp }) {
    this.el = overlayEl;
    this.onPlay = onPlay;
    this.onModeChange = onModeChange;
    this.onDifficultyChange = onDifficultyChange;

    this.modeButtons = Array.from(overlayEl.querySelectorAll('[data-classic]'));
    this.sizeButtons = Array.from(overlayEl.querySelectorAll('[data-size]'));
    this.oppButtons = Array.from(overlayEl.querySelectorAll('[data-opponent]'));
    this.difficultySelect = overlayEl.querySelector('#welcome-difficulty');
    this.difficultyDescEl = overlayEl.querySelector('#welcome-difficulty-desc');
    this.modeDescEl = overlayEl.querySelector('#welcome-mode-desc');
    this.statsEl = overlayEl.querySelector('#welcome-stats');
    this.playBtn = overlayEl.querySelector('#welcome-play');
    this.helpBtn = overlayEl.querySelector('#welcome-help');
    this.settingsBtn = overlayEl.querySelector('#welcome-settings');

    this.classic = false;
    this.size = 11;
    this.opponent = 'human';
    this.difficultyInfo = null;

    this.difficultySelect?.addEventListener('change', () => {
      this.onDifficultyChange?.(this.difficultySelect.value);
    });

    for (const btn of this.modeButtons) {
      btn.addEventListener('click', () => {
        const nextClassic = btn.dataset.classic === 'true';
        if (this.classic === nextClassic) return;
        this.classic = nextClassic;
        this._syncUI();
        this.onModeChange?.(this.readSelection());
      });
    }

    for (const btn of this.sizeButtons) {
      btn.addEventListener('click', () => {
        this.size = Number(btn.dataset.size) || 11;
        this._syncUI();
        this.onModeChange?.(this.readSelection());
      });
    }

    for (const btn of this.oppButtons) {
      btn.addEventListener('click', () => {
        this.opponent = btn.dataset.opponent || 'human';
        this._syncUI();
        this.onModeChange?.(this.readSelection());
      });
    }

    this.playBtn?.addEventListener('click', () => {
      this.onPlay?.(this.readSelection());
    });
    this.helpBtn?.addEventListener('click', () => onHelp?.());
    this.settingsBtn?.addEventListener('click', () => onSettings?.());
  }

  get isOpen() {
    return !this.el.hidden;
  }

  readSelection() {
    return {
      classic: this.classic,
      size: this.size,
      bots: ['human', this.opponent],
    };
  }

  populateDifficulty(populateFn) {
    if (this.difficultySelect && typeof populateFn === 'function') {
      populateFn(this.difficultySelect);
    }
  }

  setDifficulty(diffCfg) {
    this.difficultyInfo = diffCfg;
    if (this.difficultySelect && diffCfg?.id) {
      this.difficultySelect.value = diffCfg.id;
    }
    if (this.difficultyDescEl && diffCfg?.summary) {
      this.difficultyDescEl.textContent = diffCfg.summary;
    }
    this.refreshStats();
  }

  syncFromConfig(cfg) {
    this.classic = !!cfg.classic;
    this.size = cfg.size;
    const rawOpp = cfg.bots?.[1] ?? 'human';
    this.opponent = rawOpp === 'human' ? 'human' : 'auto';
    this._syncUI();
  }

  _syncUI() {
    for (const btn of this.modeButtons) {
      const active = (btn.dataset.classic === 'true') === this.classic;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    for (const btn of this.sizeButtons) {
      const active = Number(btn.dataset.size) === this.size;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    for (const btn of this.oppButtons) {
      const active = btn.dataset.opponent === this.opponent;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (this.modeDescEl) {
      this.modeDescEl.textContent = this.classic ? MODE_DESC.classic : MODE_DESC.signature;
    }
    this.refreshStats();
  }

  refreshStats() {
    if (!this.statsEl) return;
    const s = getStats(this.classic);
    const label = this.classic ? 'Classic 2D Hex' : 'Signature Bridges';
    if (!s.games) {
      const oppLabel =
        this.opponent === 'auto' && this.difficultyInfo
          ? `vs ${this.difficultyInfo.shortLabel} Bot`
          : (OPPONENT_LABELS[this.opponent] ?? '2P Local');
      this.statsEl.textContent = `${label} · ${this.size}×${this.size} · ${oppLabel}`;
    } else {
      const best = s.bestMoves ? ` · Fastest win: ${s.bestMoves} moves` : '';
      this.statsEl.textContent = `${label} record: ${s.wins}W / ${s.games}G${best}`;
    }
  }

  show() {
    this.el.hidden = false;
    this.refreshStats();
    requestAnimationFrame(() => this.playBtn?.focus());
  }

  hide() {
    this.el.hidden = true;
  }
}

/**
 * Help & Keyboard Shortcuts dialog (? / F1).
 */
export class HelpDialog {
  constructor(dialogEl) {
    this.dialog = dialogEl;
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');

    const shortcut = (keys, desc) =>
      el(
        'div',
        { class: 'shortcut-row' },
        el('span', { class: 'shortcut-keys' }, ...keys.map((k) => el('kbd', { text: k }))),
        el('span', { class: 'shortcut-desc', text: desc })
      );

    this.dialog.append(
      el(
        'div',
        { class: 'modal-body' },
        el(
          'header',
          {},
          el('h2', { id: 'help-title', text: 'How to Play & Shortcuts' }),
          el('button', {
            type: 'button',
            class: 'close',
            'aria-label': 'Close help',
            text: '×',
            onclick: () => this.close(),
          })
        ),
        el(
          'section',
          { class: 'help-section' },
          el('h3', { text: 'Objective' }),
          el('p', {
            text: 'Take turns claiming empty tiles to build a continuous path connecting your opposite coloured sides of the board. Your opponent tries to connect the other pair of sides.',
          }),
          el('p', {
            text: 'Signature Mode adds 3D arched overpasses on pinched tilings (the older diagonal link bridges over, severing the newer one). Classic Mode (?classic=1) plays pure flat 2D Hex on a planar hexagonal grid with zero overpasses.',
          })
        ),
        el(
          'section',
          { class: 'help-section' },
          el('h3', { text: 'Mouse & Touch' }),
          el(
            'ul',
            { class: 'help-list' },
            el('li', { text: 'Tap / Click an empty tile to claim it.' }),
            el('li', { text: 'Drag to orbit in Signature 3D mode (or pan in Classic 2D mode).' }),
            el('li', {
              text: 'Right-drag or Shift-drag to pan; scroll wheel or 2-finger pinch to zoom.',
            })
          )
        ),
        el(
          'section',
          { class: 'help-section' },
          el('h3', { text: 'Keyboard Shortcuts' }),
          el(
            'div',
            { class: 'shortcut-grid' },
            shortcut(['Esc'], 'Close modal or toggle Pause'),
            shortcut(['?'], 'Toggle this Help dialog'),
            shortcut(['U', 'Z'], 'Undo last move'),
            shortcut(['N'], 'Start a new game'),
            shortcut(['S'], 'Open Settings'),
            shortcut(['P'], 'Pass turn (Go rules) or Pause'),
            shortcut(['R'], 'Reset camera view'),
            shortcut(['T'], 'Toggle top-down view (3D mode)'),
            shortcut(['Arrows'], 'Pan camera'),
            shortcut(['+', '-'], 'Zoom in / out')
          )
        ),
        el(
          'div',
          { class: 'modal-actions' },
          el('button', {
            type: 'button',
            class: 'primary',
            text: 'Got it',
            onclick: () => this.close(),
          })
        )
      )
    );

    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.close();
    });
  }

  get isOpen() {
    return this.dialog.open;
  }
  open() {
    if (!this.dialog.open) this.dialog.showModal();
  }
  close() {
    if (this.dialog.open) this.dialog.close();
  }
  toggle() {
    this.isOpen ? this.close() : this.open();
  }
}

/**
 * Pause Overlay dialog (Esc / Pause button / tab hidden).
 */
export class PauseDialog {
  constructor({ dialogEl, onResume, onNew, onSettings, onMainMenu }) {
    this.dialog = dialogEl;
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.onResume = onResume;

    this.summaryEl = el('p', { class: 'pause-summary' });
    this.resumeBtn = el('button', {
      type: 'button',
      class: 'primary',
      text: 'Resume',
      onclick: () => {
        this.close();
        this.onResume?.();
      },
    });

    this.dialog.append(
      el(
        'div',
        { class: 'modal-body pause-body' },
        el(
          'header',
          {},
          el('h2', { id: 'pause-title', text: 'Paused' }),
          el('button', {
            type: 'button',
            class: 'close',
            'aria-label': 'Resume game',
            text: '×',
            onclick: () => {
              this.close();
              this.onResume?.();
            },
          })
        ),
        this.summaryEl,
        el(
          'div',
          { class: 'pause-actions' },
          this.resumeBtn,
          el('button', {
            type: 'button',
            text: 'New Game',
            onclick: () => {
              this.close();
              onNew?.();
            },
          }),
          el('button', {
            type: 'button',
            text: 'Settings',
            onclick: () => {
              this.close();
              onSettings?.();
            },
          }),
          el('button', {
            type: 'button',
            text: 'Main Menu',
            onclick: () => {
              this.close();
              onMainMenu?.();
            },
          })
        )
      )
    );

    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) {
        this.close();
        this.onResume?.();
      }
    });
    this.dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
      this.onResume?.();
    });
  }

  get isOpen() {
    return this.dialog.open;
  }

  open(summaryText) {
    if (summaryText) this.summaryEl.textContent = summaryText;
    if (!this.dialog.open) {
      this.dialog.showModal();
      requestAnimationFrame(() => this.resumeBtn.focus());
    }
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }
}
