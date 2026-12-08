import React, { useState, useEffect, useRef } from 'react';
import { playerController } from '../services/player/PlayerFactory.js';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { AlertCircle, RotateCcw, ArrowLeft, Heart, Layers, Moon } from 'lucide-react';
import { AudioOnlyOverlay } from './AudioOnlyOverlay.jsx';
import { t, countryName, formatClock } from '../i18n.js';

export function VideoPlayerView({
  channel,
  onClose,
  onNextChannel,
  onPreviousChannel,
  isFavorite,
  onToggleFavorite
}) {
  const [showOsd, setShowOsd] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [failoverInfo, setFailoverInfo] = useState(null);
  const [streamInfo, setStreamInfo] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [timeStr, setTimeStr] = useState('');
  const [isAudioOnly, setIsAudioOnly] = useState(false);

  const videoRef = useRef(null);
  const osdTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  // AVPlay hardware engine flag (Direct check against window.webapis for 100% accuracy)
  const isAVPlay = typeof window !== 'undefined' && Boolean(window.webapis && window.webapis.avplay);

  // Manage html & body class for transparency so TV hardware video plane shines through
  useEffect(() => {
    document.documentElement.classList.add('tv-in-player');
    document.body.classList.add('tv-in-player');
    return () => {
      document.documentElement.classList.remove('tv-in-player');
      document.body.classList.remove('tv-in-player');
    };
  }, []);

  // Clock in OSD
  useEffect(() => {
    const updateTime = () => {
      setTimeStr(
        formatClock(new Date())
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  };

  // Show OSD and reset auto-hide timer
  const triggerOsd = () => {
    setShowOsd(true);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    osdTimerRef.current = setTimeout(() => {
      setShowOsd(false);
    }, 5500);
  };

  // Attach video element and subscribe to player controller
  useEffect(() => {
    if (videoRef.current && !isAVPlay) {
      playerController.attachVideoElement(videoRef.current);
    }

    const unsubscribe = playerController.subscribe((event, payload) => {
      switch (event) {
        case 'channelStarted':
          setErrorMessage(null);
          setFailoverInfo(null);
          setIsBuffering(true);
          setStreamInfo({
            index: payload.streamIndex,
            total: payload.totalStreams,
            stream: payload.stream
          });
          triggerOsd();
          break;
        case 'buffering':
          setIsBuffering(payload.isBuffering);
          break;
        case 'stateChange':
          if (payload.state === 'PLAYING') {
            setIsBuffering(false);
            setErrorMessage(null);
          }
          break;
        case 'failover':
          setFailoverInfo(
            t('player.failover', { failed: payload.failedIndex + 1, next: payload.nextIndex + 1, total: payload.totalStreams })
          );
          setIsBuffering(true);
          triggerOsd();
          break;
        case 'allStreamsFailed':
          setIsBuffering(false);
          setErrorMessage(
            t('player.allFailed')
          );
          setShowOsd(true);
          break;
        case 'error':
          setIsBuffering(false);
          setErrorMessage(t('player.error'));
          setShowOsd(true);
          break;
        default:
          break;
      }
    });

    // Start playback
    if (channel) {
      playerController.playChannel(channel);
    }

    return () => {
      unsubscribe();
      if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      playerController.stop();
    };
  }, [channel, isAVPlay]);

  // Handle remote control keys in player mode
  useEffect(() => {
    const handleRemoteAction = (action) => {
      switch (action.type) {
        case TV_KEYS.BACK:
          onClose();
          return true;

        case TV_KEYS.CH_UP:
          onNextChannel();
          triggerOsd();
          return true;

        case TV_KEYS.CH_DOWN:
          onPreviousChannel();
          triggerOsd();
          return true;

        case TV_KEYS.UP:
          onNextChannel();
          triggerOsd();
          return true;

        case TV_KEYS.DOWN:
          onPreviousChannel();
          triggerOsd();
          return true;

        case TV_KEYS.LEFT: {
          const total = channel?.streams?.length || 1;
          const curr = streamInfo?.index ?? 0;
          const prev = (curr - 1 + total) % total;
          showToast(t('player.switching', { n: prev + 1, total }));
          playerController.playPreviousStream();
          triggerOsd();
          return true;
        }

        case TV_KEYS.RIGHT: {
          const total = channel?.streams?.length || 1;
          const curr = streamInfo?.index ?? 0;
          const next = (curr + 1) % total;
          showToast(t('player.switching', { n: next + 1, total }));
          playerController.playNextStream();
          triggerOsd();
          return true;
        }

        case TV_KEYS.PLAY_PAUSE:
          if (playerController.getState() === 'PLAYING') {
            playerController.pause();
          } else {
            playerController.play();
          }
          triggerOsd();
          return true;

        case TV_KEYS.FAVORITE:
        case TV_KEYS.INFO: {
          onToggleFavorite(channel.id);
          const nextFav = !isFavorite;
          showToast(t(nextFav ? 'toast.favAdded' : 'toast.favRemoved', { name: channel.name }));
          triggerOsd();
          return true;
        }

        case TV_KEYS.ENTER:
          if (!showOsd) {
            triggerOsd();
          } else {
            onToggleFavorite(channel.id);
            const nextFav = !isFavorite;
            showToast(t(nextFav ? 'toast.favAdded' : 'toast.favRemoved', { name: channel.name }));
            triggerOsd();
          }
          return true;

        default:
          break;
      }
      return false;
    };

    const unsubscribeKeys = remoteKeyManager.subscribe(handleRemoteAction);
    return () => unsubscribeKeys();
  }, [onClose, onNextChannel, onPreviousChannel, channel, streamInfo]);

  return (
    <div className="tv-player-view" onClick={triggerOsd}>
      {/* Video Surface */}
      {isAVPlay ? (
        <object
          id="av-player"
          type="application/avplayer"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '1920px',
            height: '1080px',
            zIndex: 0,
            pointerEvents: 'none'
          }}
        />
      ) : (
        /* HTML5 video element: ONLY rendered for browser/simulators */
        <video
          ref={videoRef}
          className="tv-player-video"
          playsInline
          autoPlay
        />
      )}

      {/* Toast Notification (Source switch / Channel notification) */}
      {toastMsg && (
        <div className="tv-player-toast">
          <Layers size={22} color="#38bdf8" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Buffering Indicator */}
      {isBuffering && !errorMessage && (
        <div className="tv-player-buffering">
          <div className="tv-spinner" />
          <span style={{ fontSize: '20px', fontWeight: 600, color: '#f8fafc' }}>
            {failoverInfo || t('player.connecting', { name: channel ? channel.name : '' })}
          </span>
        </div>
      )}

      {/* Error & Failover Modal */}
      {errorMessage && (
        <div className="tv-player-error">
          <AlertCircle size={64} color="#ef4444" />
          <h2 style={{ fontSize: '28px', color: '#ffffff' }}>{t('player.unavailable')}</h2>
          <p style={{ fontSize: '18px', color: '#94a3b8' }}>{errorMessage}</p>
          <div className="tv-error-actions">
            <button
              className="tv-header-btn"
              data-nav="true"
              data-nav-id="btn-retry"
              onClick={() => playerController.retryCurrent()}
              autoFocus
            >
              <RotateCcw size={18} />
              <span>{t('player.retry')}</span>
            </button>
            <button
              className="tv-header-btn"
              data-nav="true"
              data-nav-id="btn-back"
              onClick={onClose}
            >
              <ArrowLeft size={18} />
              <span>{t('player.backToChannels')}</span>
            </button>
          </div>
        </div>
      )}

      {/* On-Screen Display (OSD) Overlay */}
      <div className={`tv-player-osd ${showOsd ? '' : 'hidden'}`}>
        <div className="tv-osd-top">
          <div className="tv-osd-channel-meta">
            {channel?.logo && (
              <img src={channel.logo} alt={channel.name} className="tv-osd-logo" />
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <span className="tv-osd-channel-number">#{channel?.number || '1'}</span>
                <span className="tv-osd-channel-name">{channel?.name}</span>
                <button
                  className="tv-osd-fav-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(channel.id);
                    const nextFav = !isFavorite;
                    showToast(t(nextFav ? 'toast.favAdded' : 'toast.favRemoved', { name: channel.name }));
                    triggerOsd();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: isFavorite ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.12)',
                    border: isFavorite ? '2px solid #f43f5e' : '1px solid rgba(255, 255, 255, 0.25)',
                    borderRadius: '20px',
                    padding: '6px 14px',
                    color: isFavorite ? '#f43f5e' : '#ffffff',
                    cursor: 'pointer',
                    fontSize: '15px',
                    fontWeight: 600
                  }}
                >
                  <Heart size={18} color="#f43f5e" fill={isFavorite ? '#f43f5e' : 'none'} />
                  <span>{isFavorite ? t('player.favorited') : t('player.addFav')}</span>
                </button>

                <button
                  className="tv-osd-fav-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsAudioOnly(true);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(56, 189, 248, 0.2)',
                    border: '1px solid rgba(56, 189, 248, 0.6)',
                    borderRadius: '20px',
                    padding: '6px 14px',
                    color: '#38bdf8',
                    cursor: 'pointer',
                    fontSize: '15px',
                    fontWeight: 600
                  }}
                >
                  <Moon size={18} />
                  <span>{t('player.screenOff')}</span>
                </button>
              </div>
              <span className="tv-osd-channel-country">
                {channel?.flag} {countryName(channel?.country, channel?.countryName || channel?.country)} • {(channel?.categories || []).map((c) => t(`cat.${c}`)).join(' • ')}
              </span>
            </div>
          </div>
          <span className="tv-clock" style={{ fontSize: '28px', color: '#ffffff' }}>
            {timeStr}
          </span>
        </div>

        <div className="tv-osd-bottom">
          {/* Multi-Source Selector HUD */}
          {channel?.streams && channel.streams.length > 1 && (
            <div className="tv-osd-sources-hud">
              <span style={{ fontSize: '15px', color: '#94a3b8', fontWeight: 600 }}>
                {t('player.sources', { n: channel.streams.length })}
              </span>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                {channel.streams.map((s, idx) => {
                  const isActive = (streamInfo?.index ?? 0) === idx;
                  return (
                    <div
                      key={idx}
                      className={`tv-source-pill ${isActive ? 'tv-source-pill-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        showToast(t('player.switching', { n: idx + 1, total: channel.streams.length }));
                        playerController.playStreamIndex(idx);
                        triggerOsd();
                      }}
                    >
                      {isActive && <span className="tv-source-dot" />}
                      <span>{t('player.sourceLabel', { n: idx + 1, quality: s.quality || 'HD' })}</span>
                    </div>
                  );
                })}
              </div>
              <span style={{ fontSize: '13px', color: '#38bdf8', marginLeft: '6px' }}>
                {t('player.switchHint')}
              </span>
            </div>
          )}

          <div className="tv-osd-info-pills" style={{ marginTop: '12px' }}>
            <span className="tv-osd-pill">{t('player.live')}</span>
            <span className="tv-osd-pill" style={{ color: '#38bdf8' }}>
              {streamInfo?.stream?.quality || channel?.bestQuality || 'HD'}
            </span>
            {streamInfo && streamInfo.total > 1 && (
              <span className="tv-osd-pill" style={{ color: '#10b981' }}>
                {t('player.sourceActive', { n: streamInfo.index + 1, total: streamInfo.total })}
              </span>
            )}
          </div>

          <div className="tv-osd-hints">
            <span>
              <span className="tv-remote-key">OK / INFO</span> {isFavorite ? t('hint.removeFav') : t('hint.addFav')}
            </span>
            <span>
              <span className="tv-remote-key">▲ / ▼</span> {t('hint.changeChannel')}
            </span>
            <span>
              <span className="tv-remote-key">◄ / ►</span> {t('hint.switchSource', { n: channel?.streams?.length || 1 })}
            </span>
            <span>
              <span className="tv-remote-key">{t('key.back')}</span> {t('hint.backToGuide')}
            </span>
          </div>
        </div>
      </div>

      {/* Screen-Off / Audio-Only Overlay */}
      {isAudioOnly && (
        <AudioOnlyOverlay channel={channel} onWake={() => setIsAudioOnly(false)} />
      )}
    </div>
  );
}
