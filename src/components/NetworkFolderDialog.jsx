import React, { useEffect, useRef, useState } from 'react';
import { Network, Trash2, X, Plus } from 'lucide-react';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { spatialNav } from '../services/spatialNav.js';
import { uiLock } from '../services/uiLock.js';
import { fileBrowserService } from '../services/fileBrowserService.js';
import { t } from '../i18n.js';

// Samsung's on-screen keyboard reports its own Done / Cancel keys.
const IME_DONE = 65376;
const IME_CANCEL = 65385;

/**
 * Add or remove network folders shared by scripts/media-server/serve-folder.js.
 * onClose(changed) is called with true when the list of folders changed.
 */
export function NetworkFolderDialog({ onClose }) {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [folders, setFolders] = useState(fileBrowserService.getNetworkFolders());
  const changedRef = useRef(false);
  const inputRef = useRef(null);

  const close = () => onClose(changedRef.current);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await fileBrowserService.addNetworkFolder(address);
    setBusy(false);
    if (result.ok) {
      changedRef.current = true;
      onClose(true);
    } else {
      setError(t(`net.err.${result.code}`));
    }
  };

  const remove = (url) => {
    fileBrowserService.removeNetworkFolder(url);
    changedRef.current = true;
    setFolders(fileBrowserService.getNetworkFolders());
    setTimeout(() => spatialNav.focus('input-network-folder'), 50);
  };

  useEffect(() => {
    const release = uiLock.acquire();
    spatialNav.pushScope('.tv-network-dialog');
    const focusTimer = setTimeout(() => spatialNav.focus('input-network-folder'), 80);
    const unsubscribe = remoteKeyManager.subscribe((action) => {
      const focused = document.activeElement;
      const inInput = focused && focused.tagName === 'INPUT';
      switch (action.type) {
        case TV_KEYS.UP:
        case TV_KEYS.DOWN:
          spatialNav.move(action.type);
          return true;
        case TV_KEYS.LEFT:
        case TV_KEYS.RIGHT:
          if (inInput) return false;
          spatialNav.move(action.type);
          return true;
        case TV_KEYS.ENTER:
          if (inInput) return false;
          if (focused && focused.getAttribute('data-nav') === 'true') focused.click();
          return true;
        case TV_KEYS.BACK:
          if (inInput) {
            spatialNav.focus('btn-network-add');
            return true;
          }
          close();
          return true;
        default:
          return true;
      }
    });
    return () => {
      clearTimeout(focusTimer);
      unsubscribe();
      spatialNav.popScope();
      release();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="tv-modal-backdrop">
      <div className="tv-sports-dialog tv-network-dialog">
        <div className="tv-sports-dialog-title">
          <Network size={26} color="#38bdf8" />
          <h2>{t('net.title')}</h2>
        </div>
        <p className="tv-sports-dialog-text">{t('net.text')}</p>

        <input
          ref={inputRef}
          type="url"
          className="tv-search-input"
          placeholder={t('net.placeholder')}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => {
            if (e.keyCode === IME_DONE || e.keyCode === 13 || e.keyCode === IME_CANCEL) {
              e.preventDefault();
              spatialNav.focus('btn-network-add');
            }
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          data-nav="true"
          data-nav-id="input-network-folder"
        />

        {error && <div className="tv-sports-dialog-error">{error}</div>}
        {busy && <div className="tv-sports-dialog-status">{t('net.checking')}</div>}

        <div className="tv-sports-dialog-actions">
          <button className="tv-btn-primary" data-nav="true" data-nav-id="btn-network-add" onClick={add} disabled={busy}>
            <Plus size={18} />
            <span>{t('net.add')}</span>
          </button>
          <button className="tv-btn-secondary" data-nav="true" data-nav-id="btn-network-cancel" onClick={close}>
            <X size={18} />
            <span>{t('net.cancel')}</span>
          </button>
        </div>

        {folders.map((folder, idx) => (
          <div key={folder.url} className="tv-network-row">
            <span className="tv-network-row-name">{folder.name}</span>
            <span className="tv-network-row-url" dir="ltr">
              {folder.url}
            </span>
            <button className="tv-btn-secondary" data-nav="true" data-nav-id={`btn-network-remove-${idx}`} onClick={() => remove(folder.url)}>
              <Trash2 size={16} />
              <span>{t('net.remove')}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
