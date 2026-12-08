import React, { useEffect, useRef, useState } from 'react';
import { ListPlus, Trash2, X } from 'lucide-react';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { spatialNav } from '../services/spatialNav.js';
import { uiLock } from '../services/uiLock.js';
import { sportsPlaylistService, describePlaylistUrl } from '../services/playlistService.js';
import { storageService, STORAGE_KEYS } from '../services/storageService.js';

// Samsung's on-screen keyboard reports its own Done / Cancel keys.
const IME_DONE = 65376;
const IME_CANCEL = 65385;

/**
 * Add, replace or remove the private sports-channels playlist.
 * The address is stored only on this TV and is never shown back in full.
 */
export function SportsPlaylistDialog({ onClose, onLoaded }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const saved = storageService.getCustomPlaylists(STORAGE_KEYS.SPORTS_PLAYLISTS);
  const current = sportsPlaylistService.getUrls()[0] || null;
  const isBuiltIn = current ? sportsPlaylistService.isBuiltIn(current) : false;

  const focusLoadButton = () => spatialNav.focus('btn-sports-pl-load');

  const load = async () => {
    if (busy) return;
    if (!url.trim()) {
      setError('Type the playlist address first.');
      inputRef.current && inputRef.current.focus();
      return;
    }
    setBusy(true);
    setError('');
    const result = await sportsPlaylistService.replace(url);
    setBusy(false);
    if (result.ok) {
      onLoaded(`Loaded ${result.count} channels from your sports playlist.`);
    } else {
      setError(result.error);
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    for (const item of saved) await sportsPlaylistService.remove(item);
    setBusy(false);
    onLoaded('Sports playlist removed from this TV.');
  };

  useEffect(() => {
    const release = uiLock.acquire();
    spatialNav.pushScope('.tv-sports-dialog');
    const focusTimer = setTimeout(() => spatialNav.focus('input-sports-playlist'), 80);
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
          if (inInput) return false; // move the text cursor
          spatialNav.move(action.type);
          return true;
        case TV_KEYS.ENTER:
          if (inInput) return false; // opens the TV keyboard
          if (focused && focused.getAttribute('data-nav') === 'true') focused.click();
          return true;
        case TV_KEYS.BACK:
          if (inInput) {
            focusLoadButton();
            return true;
          }
          onClose();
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
  }, [onClose]);

  return (
    <div className="tv-modal-backdrop">
      <div className="tv-sports-dialog">
        <div className="tv-sports-dialog-title">
          <ListPlus size={26} color="#38bdf8" />
          <h2>Sports channels playlist</h2>
        </div>
        <p className="tv-sports-dialog-text">
          Enter the M3U address of your sports channels. It is saved on this TV only and never shown in full.
        </p>
        {current && (
          <p className="tv-sports-dialog-current">
            Current playlist: {describePlaylistUrl(current)}
            {isBuiltIn ? ' (set on the computer in .env.local)' : ''}
          </p>
        )}

        <input
          ref={inputRef}
          type="url"
          className="tv-search-input"
          placeholder="http://provider.example/get.php?…&type=m3u_plus"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.keyCode === IME_DONE || e.keyCode === 13) {
              e.preventDefault();
              focusLoadButton();
            } else if (e.keyCode === IME_CANCEL) {
              focusLoadButton();
            }
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          data-nav="true"
          data-nav-id="input-sports-playlist"
        />

        {error && <div className="tv-sports-dialog-error">{error}</div>}
        {busy && <div className="tv-sports-dialog-status">Loading the playlist…</div>}

        <div className="tv-sports-dialog-actions">
          <button className="tv-btn-primary" data-nav="true" data-nav-id="btn-sports-pl-load" onClick={load} disabled={busy}>
            <ListPlus size={18} />
            <span>{current ? 'Load and replace' : 'Load playlist'}</span>
          </button>
          {saved.length > 0 && (
            <button className="tv-btn-secondary" data-nav="true" data-nav-id="btn-sports-pl-remove" onClick={remove} disabled={busy}>
              <Trash2 size={18} />
              <span>Remove from TV</span>
            </button>
          )}
          <button className="tv-btn-secondary" data-nav="true" data-nav-id="btn-sports-pl-cancel" onClick={onClose}>
            <X size={18} />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    </div>
  );
}
