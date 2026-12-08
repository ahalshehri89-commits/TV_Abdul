import React, { useState, useEffect } from 'react';
import { storageService } from '../services/storageService.js';
import { catalogService } from '../services/catalogService.js';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { spatialNav } from '../services/spatialNav.js';
import { playlistService } from '../services/playlistService.js';
import { sportsChannelService } from '../services/sportsChannelService.js';
import { t, LANGUAGES, getLanguage, setLanguage } from '../i18n.js';
import { Settings, X, Trash2, CheckCircle, Info, RefreshCw, Cloud, Plus, List, Trophy } from 'lucide-react';

export function SettingsModal({ onClose, onRefreshData }) {
  const [settings, setSettings] = useState(storageService.getSettings());
  const [customUrl, setCustomUrl] = useState('');
  const [playlists, setPlaylists] = useState(storageService.getCustomPlaylists());
  const [statusMsg, setStatusMsg] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAddingPlaylist, setIsAddingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState('');
  const isTizen = typeof window !== 'undefined' && Boolean(window.tizen);
  const hasAVPlay = typeof window !== 'undefined' && Boolean(window.webapis && window.webapis.avplay);

  useEffect(() => {
    spatialNav.pushScope('.tv-modal-content');
    setTimeout(() => spatialNav.focusFirst(), 80);
    setSportsCounts(sportsChannelService.sourceCounts());

    const unsubscribe = remoteKeyManager.subscribe((action) => {
      switch (action.type) {
        case TV_KEYS.BACK:
          onClose();
          return true;
        case TV_KEYS.UP:
          spatialNav.move('UP');
          return true;
        case TV_KEYS.DOWN:
          spatialNav.move('DOWN');
          return true;
        case TV_KEYS.LEFT:
          spatialNav.move('LEFT');
          return true;
        case TV_KEYS.RIGHT:
          spatialNav.move('RIGHT');
          return true;
        case TV_KEYS.ENTER: {
          const focused = document.activeElement;
          if (focused && focused.getAttribute('data-nav') === 'true') {
            focused.click();
            return true;
          }
          break;
        }
        default:
          break;
      }
      return false;
    });

    return () => {
      spatialNav.popScope();
      unsubscribe();
    };
  }, [onClose]);

  const [failingCount, setFailingCount] = useState(storageService.getFailingChannelIds().size);
  const [sportsCounts, setSportsCounts] = useState(() => sportsChannelService.sourceCounts());

  // Preferences: each button moves to the next option when OK is pressed
  const cycleLanguage = () => {
    const ids = LANGUAGES.map((l) => l.id);
    const next = ids[(ids.indexOf(getLanguage()) + 1) % ids.length];
    setStatusMsg(t('settings.reloading'));
    setTimeout(() => setLanguage(next), 300);
  };

  const cycleYouTube = () => {
    const next = settings.youtubeOpenIn === 'app' ? 'inapp' : 'app';
    setSettings(storageService.saveSettings({ youtubeOpenIn: next }));
  };

  const cycleFailing = () => {
    setSettings(storageService.saveSettings({ showFailingChannels: !settings.showFailingChannels }));
    if (onRefreshData) onRefreshData();
  };

  const resetFailing = () => {
    storageService.resetChannelHealth();
    setFailingCount(0);
    setStatusMsg(t('settings.failingResetDone'));
    if (onRefreshData) onRefreshData();
  };

  const handleClearHistory = () => {
    try {
      localStorage.removeItem('freetv:recent');
      setStatusMsg(t('settings.historyCleared'));
      if (onRefreshData) onRefreshData();
    } catch (e) {}
  };

  const handleSyncCloud = async () => {
    setIsSyncing(true);
    setStatusMsg(t('settings.syncing'));
    try {
      const res = await catalogService.syncCloud({ force: true });
      if (res.status === 'success') {
        setStatusMsg(t('settings.syncDone', { n: res.count }));
        if (onRefreshData) onRefreshData();
      } else {
        setStatusMsg(t('settings.syncCurrent'));
      }
    } catch (err) {
      setStatusMsg(t('settings.syncFailed'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearFavorites = () => {
    try {
      localStorage.removeItem('freetv:favorites');
      setStatusMsg(t('settings.favsReset'));
      if (onRefreshData) onRefreshData();
    } catch (e) {}
  };

  return (
    <div className="tv-modal-backdrop" onClick={onClose}>
      <div className="tv-modal-content" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Settings size={28} color="#38bdf8" />
            <h2 style={{ fontSize: '28px', color: '#ffffff' }}>{t('settings.title')}</h2>
          </div>
          <button
            className="tv-header-btn"
            data-nav="true"
            data-nav-id="btn-close-settings"
            onClick={onClose}
          >
            <X size={18} />
            <span>{t('settings.close')}</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              background: 'rgba(30, 41, 59, 0.5)',
              padding: '20px',
              borderRadius: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#94a3b8' }}>{t('settings.version')}</span>
              <span style={{ color: '#38bdf8', fontWeight: 700 }}>TV_Abdul 2.1</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#94a3b8' }}>{t('settings.player')}</span>
              <span style={{ color: hasAVPlay ? '#10b981' : '#38bdf8', fontWeight: 600 }}>
                {hasAVPlay ? t('settings.playerAvplay') : t('settings.playerHtml5')}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#94a3b8' }}>{t('settings.device')}</span>
              <span style={{ color: isTizen ? '#10b981' : '#94a3b8', fontWeight: 600 }}>
                {isTizen ? t('settings.deviceTv') : t('settings.deviceBrowser')}
              </span>
            </div>
          </div>

          {/* Preferences: OK on a row moves to its next option */}
          <div className="tv-settings-prefs">
            <div className="tv-settings-prefs-title">{t('settings.preferences')}</div>
            <button className="tv-settings-pref" data-nav="true" data-nav-id="pref-language" onClick={cycleLanguage}>
              <span>{t('settings.language')}</span>
              <strong>{LANGUAGES.find((l) => l.id === getLanguage()).label}</strong>
            </button>
            <button className="tv-settings-pref" data-nav="true" data-nav-id="pref-youtube" onClick={cycleYouTube}>
              <span>{t('settings.youtube')}</span>
              <strong>{settings.youtubeOpenIn === 'app' ? t('settings.youtubeApp') : t('settings.youtubeInApp')}</strong>
            </button>
            <button className="tv-settings-pref" data-nav="true" data-nav-id="pref-failing" onClick={cycleFailing}>
              <span>{t('settings.failing')}</span>
              <strong>{settings.showFailingChannels ? t('settings.failingShown') : t('settings.failingHidden', { n: failingCount })}</strong>
            </button>
            {failingCount > 0 && (
              <button className="tv-settings-pref" data-nav="true" data-nav-id="pref-failing-reset" onClick={resetFailing}>
                <span>{t('settings.failingReset')}</span>
                <strong>↺</strong>
              </button>
            )}
          </div>

          {/* Custom M3U / Xtream Codes Section */}
          <div
            style={{
              background: 'rgba(30, 41, 59, 0.4)',
              padding: '16px 20px',
              borderRadius: '16px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <List size={18} color="#38bdf8" />
              <span style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                {t('settings.playlists')}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="https://example.com/playlist.m3u"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                data-nav="true"
                data-nav-id="input-playlist-url"
                style={{
                  flex: 1,
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  color: '#ffffff',
                  fontSize: '15px'
                }}
              />
              <button
                className="tv-header-btn"
                data-nav="true"
                data-nav-id="btn-add-playlist"
                disabled={isAddingPlaylist}
                onClick={async () => {
                  if (!customUrl || isAddingPlaylist) return;
                  setIsAddingPlaylist(true);
                  setPlaylistError('');
                  setStatusMsg('');
                  const result = await playlistService.add(customUrl);
                  setIsAddingPlaylist(false);
                  if (result.ok) {
                    setPlaylists(storageService.getCustomPlaylists());
                    setCustomUrl('');
                    setStatusMsg(t('settings.playlistAdded', { n: result.count }));
                    if (onRefreshData) onRefreshData();
                  } else {
                    setPlaylistError(t(`playlist.err.${result.code || 'failed'}`, { detail: result.detail || '' }));
                  }
                }}
              >
                <Plus size={16} />
                <span>{isAddingPlaylist ? t('settings.loading') : t('settings.add')}</span>
              </button>
            </div>
            {playlistError && <div style={{ fontSize: '15px', color: '#f87171' }}>{playlistError}</div>}
            {playlists.map((url, idx) => (
              <div key={url} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: '#cbd5e1' }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
                <span style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>
                  {t('settings.channels', { n: catalogService.getPlaylistChannelCount(url) })}
                </span>
                <button
                  className="tv-header-btn"
                  data-nav="true"
                  data-nav-id={`btn-remove-playlist-${idx}`}
                  onClick={async () => {
                    await playlistService.remove(url);
                    setPlaylists(storageService.getCustomPlaylists());
                    setStatusMsg(t('settings.playlistRemoved'));
                    if (onRefreshData) onRefreshData();
                  }}
                >
                  <Trash2 size={15} />
                  <span>{t('settings.remove')}</span>
                </button>
              </div>
            ))}
          </div>

          {/* Sports channels status */}
          <div
            style={{
              background: 'rgba(30, 41, 59, 0.4)',
              padding: '16px 20px',
              borderRadius: '16px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Trophy size={18} color="#eab308" />
              <span style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>{t('settings.sportsTitle')}</span>
            </div>
            <div style={{ fontSize: '14px', color: '#cbd5e1' }}>
              {sportsCounts.playlist + sportsCounts['iptv-org'] + sportsCounts.curated > 0
                ? t('settings.sportsStatus', {
                    total: sportsCounts.playlist + sportsCounts['iptv-org'] + sportsCounts.curated,
                    playlist: sportsCounts.playlist,
                    iptv: sportsCounts['iptv-org'],
                    curated: sportsCounts.curated
                  })
                : t('settings.sportsEmpty')}
            </div>
          </div>

          {statusMsg && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', fontSize: '16px' }}>
              <CheckCircle size={18} />
              <span>{statusMsg}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '16px', marginTop: '12px', flexWrap: 'wrap' }}>
            <button
              className="tv-header-btn"
              style={{ background: 'rgba(14, 165, 233, 0.2)', borderColor: '#38bdf8', color: '#ffffff' }}
              data-nav="true"
              data-nav-id="btn-sync-cloud"
              onClick={handleSyncCloud}
              disabled={isSyncing}
            >
              <RefreshCw size={18} color="#38bdf8" className={isSyncing ? 'tv-spinner' : ''} />
              <span>{isSyncing ? t('settings.syncing') : t('settings.sync')}</span>
            </button>

            <button
              className="tv-header-btn"
              style={{ background: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
              data-nav="true"
              data-nav-id="btn-clear-history"
              onClick={handleClearHistory}
            >
              <Trash2 size={18} color="#ef4444" />
              <span>{t('settings.clearHistory')}</span>
            </button>

            <button
              className="tv-header-btn"
              style={{ background: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
              data-nav="true"
              data-nav-id="btn-clear-favs"
              onClick={handleClearFavorites}
            >
              <Trash2 size={18} color="#ef4444" />
              <span>{t('settings.resetFavs')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
