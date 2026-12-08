import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Pause, Play } from 'lucide-react';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { storageService } from '../services/storageService.js';
import { youtubeLauncherService } from '../services/youtubeLauncherService.js';
import { YT_WRAPPER_URL } from '../config.js';
import { formatTime } from './FilePlayerView.jsx';
import { t, isRtl } from '../i18n.js';

const PAGE_TIMEOUT_MS = 8000; // the hosted player page must answer within this time
const START_TIMEOUT_MS = 12000; // once ready, playback must begin within this time
const OSD_HIDE_MS = 5000;
const SEEK_COMMIT_MS = 400;
const SEEK_STEPS = [10, 10, 30, 30, 60];

// YouTube player states
const YT_PLAYING = 1;
const YT_PAUSED = 2;
const YT_BUFFERING = 3;

// Embedded-player errors after which the title cannot play in the app at all.
// Values are keys under yt.reason.* in i18n.js.
const FATAL_ERRORS = {
  2: 'invalid',
  5: 'player',
  100: 'notFound',
  101: 'embedBlocked',
  150: 'embedBlocked',
  153: 'rejected'
};
const EPISODE_STRIP = 7; // thumbnails visible at once in the episode picker

const readPlaylistProgress = (listId) => storageService.getPlaylistProgress(listId);
const writePlaylistProgress = (listId, progress) => storageService.savePlaylistProgress(listId, progress);

/**
 * Build the hosted player address for a title, including where to resume.
 */
export function buildPlayerUrl(base, { youtubeId, youtubePlaylistId }, resume = {}) {
  const params = [];
  // A title that names one video plays that video, even when it also belongs to a playlist.
  if (youtubeId) {
    params.push(`v=${encodeURIComponent(youtubeId)}`);
  } else if (youtubePlaylistId) {
    params.push(`list=${encodeURIComponent(youtubePlaylistId)}`);
    if (resume.index > 0) params.push(`index=${resume.index}`);
  }
  if (resume.position > 0) params.push(`start=${Math.floor(resume.position)}`);
  return `${base}?${params.join('&')}`;
}

/**
 * Plays a YouTube video or playlist inside the app, and hands off to the TV's YouTube app
 * when in-app playback is not possible (automatically) or not wanted (Red key).
 *
 * item: { id, title, youtubeId?, youtubePlaylistId? }
 */
export function YouTubePlayerView({ item, onClose }) {
  const [phase, setPhase] = useState('loading'); // 'loading' | 'playing' | 'handoff'
  const [handoffReason, setHandoffReason] = useState(null); // { key, vars } or 'byUser'
  const [episodeIds, setEpisodeIds] = useState([]);
  const [picker, setPicker] = useState(null); // null | { index } while the episode picker is open
  const pickerOpenRef = useRef(false);
  pickerOpenRef.current = Boolean(picker);
  const [tick, setTick] = useState({ state: -1, time: 0, duration: 0, title: '', index: -1, count: 0, quality: '' });
  const [showOsd, setShowOsd] = useState(true);
  const [pendingSeek, setPendingSeek] = useState(null);

  const frameRef = useRef(null);
  const tickRef = useRef(tick);
  const phaseRef = useRef('loading');
  const startedRef = useRef(false);
  const timersRef = useRef({});
  const pendingSeekRef = useRef(null);
  const seekStreakRef = useRef({ count: 0, at: 0 });
  const closedRef = useRef(false);

  const isPlaylist = Boolean(item.youtubePlaylistId) && !item.youtubeId;
  const resumeKey = `yt:${item.youtubeId || ''}`;

  const playerUrl = useRef(
    buildPlayerUrl(
      YT_WRAPPER_URL,
      item,
      isPlaylist
        ? readPlaylistProgress(item.youtubePlaylistId) || {}
        : { position: storageService.getResumePosition(resumeKey) }
    )
  ).current;

  const send = useCallback((cmd, value) => {
    try {
      frameRef.current.contentWindow.postMessage(JSON.stringify({ target: 'tvabdul-yt', cmd, value }), '*');
    } catch (e) {}
  }, []);

  const triggerOsd = useCallback(() => {
    setShowOsd(true);
    clearTimeout(timersRef.current.osd);
    timersRef.current.osd = setTimeout(() => setShowOsd(false), OSD_HIDE_MS);
  }, []);

  const saveProgress = useCallback(() => {
    const last = tickRef.current;
    if (!startedRef.current) return;
    if (isPlaylist) {
      writePlaylistProgress(item.youtubePlaylistId, { index: Math.max(0, last.index), position: Math.floor(last.time) });
    } else {
      storageService.saveResumePosition(resumeKey, last.time, last.duration);
    }
  }, [isPlaylist, item.youtubePlaylistId, resumeKey]);

  const close = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    saveProgress();
    onClose();
  }, [onClose, saveProgress]);

  const handOff = useCallback(
    (reason) => {
      if (phaseRef.current === 'handoff') return;
      phaseRef.current = 'handoff';
      console.log('[youtube] handing off to the YouTube app:', reason === 'byUser' ? 'by user' : reason.key);
      saveProgress();
      setHandoffReason(reason);
      setPhase('handoff');
      clearTimeout(timersRef.current.page);
      clearTimeout(timersRef.current.start);
      const current = tickRef.current;
      youtubeLauncherService.openInYouTubeApp({
        videoId: current.videoId || item.youtubeId,
        playlistId: isPlaylist ? item.youtubePlaylistId : undefined
      });
      timersRef.current.close = setTimeout(close, 2500);
    },
    [close, isPlaylist, item.youtubeId, item.youtubePlaylistId, saveProgress]
  );

  // Messages from the hosted player page
  useEffect(() => {
    const onMessage = (event) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      let message;
      try {
        message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch (e) {
        return;
      }
      if (!message || message.source !== 'tvabdul-yt' || phaseRef.current === 'handoff') return;

      if (message.type === 'ready') {
        console.log('[youtube] player page ready');
        clearTimeout(timersRef.current.page);
        timersRef.current.start = setTimeout(() => handOff({ key: 'noStart' }), START_TIMEOUT_MS);
      } else if (message.type === 'error') {
        console.warn('[youtube] player error', message.code);
        if (FATAL_ERRORS[message.code] || !startedRef.current) {
          handOff(FATAL_ERRORS[message.code] ? { key: FATAL_ERRORS[message.code] } : { key: 'error', vars: { code: message.code } });
        }
      } else if (message.type === 'playlist') {
        if (Array.isArray(message.ids)) setEpisodeIds(message.ids.filter((id) => /^[\w-]{11}$/.test(id)));
      } else if (message.type === 'tick') {
        const previous = tickRef.current;
        tickRef.current = message;
        if (!startedRef.current && (message.state === YT_PLAYING || message.time > 0.5)) {
          startedRef.current = true;
          phaseRef.current = 'playing';
          clearTimeout(timersRef.current.start);
          setPhase('playing');
          console.log('[youtube] playback started', message.quality, message.title);
        }
        if (previous.state !== message.state) {
          console.log('[youtube] state', message.state, 'quality', message.quality, 't', Math.floor(message.time));
        }
        if (pendingSeekRef.current === null) setTick(message);
      }
    };
    window.addEventListener('message', onMessage);
    timersRef.current.page = setTimeout(() => handOff({ key: 'pageFailed' }), PAGE_TIMEOUT_MS);

    // The frame must never keep keyboard focus, or the remote stops reaching the app.
    const focusKeeper = setInterval(() => {
      if (document.activeElement === frameRef.current) {
        frameRef.current.blur();
        window.focus();
      }
    }, 800);
    const progressSaver = setInterval(saveProgress, 15000);
    triggerOsd();

    const timers = timersRef.current;
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(focusKeeper);
      clearInterval(progressSaver);
      Object.values(timers).forEach(clearTimeout);
    };
  }, [handOff, saveProgress, triggerOsd]);

  const nudgeSeek = useCallback(
    (direction, fixedStep) => {
      const now = Date.now();
      const streak = seekStreakRef.current;
      streak.count = now - streak.at < 700 ? streak.count + 1 : 0;
      streak.at = now;
      const step = fixedStep || SEEK_STEPS[Math.min(streak.count, SEEK_STEPS.length - 1)];
      const last = tickRef.current;
      const base = pendingSeekRef.current !== null ? pendingSeekRef.current : last.time;
      const limit = last.duration > 0 ? Math.max(0, last.duration - 2) : Infinity;
      const target = Math.min(limit, Math.max(0, base + direction * step));
      pendingSeekRef.current = target;
      setPendingSeek(target);
      triggerOsd();
      clearTimeout(timersRef.current.seek);
      timersRef.current.seek = setTimeout(() => {
        send('seek', pendingSeekRef.current);
        pendingSeekRef.current = null;
        setPendingSeek(null);
      }, SEEK_COMMIT_MS);
    },
    [send, triggerOsd]
  );

  useEffect(() => {
    const handleRemoteAction = (action) => {
      if (pickerOpenRef.current) return false; // the episode picker handles the remote
      if (phaseRef.current === 'handoff') {
        if (action.type === TV_KEYS.BACK) close();
        return true;
      }
      switch (action.type) {
        case TV_KEYS.BACK:
        case TV_KEYS.STOP:
          close();
          return true;
        case TV_KEYS.ENTER:
        case TV_KEYS.PLAY_PAUSE:
          send(tickRef.current.state === YT_PLAYING || tickRef.current.state === YT_BUFFERING ? 'pause' : 'play');
          triggerOsd();
          return true;
        case TV_KEYS.PLAY:
          send('play');
          triggerOsd();
          return true;
        case TV_KEYS.PAUSE:
          send('pause');
          triggerOsd();
          return true;
        case TV_KEYS.RIGHT:
          nudgeSeek(1);
          return true;
        case TV_KEYS.LEFT:
          nudgeSeek(-1);
          return true;
        case TV_KEYS.FAST_FORWARD:
          nudgeSeek(1, 60);
          return true;
        case TV_KEYS.REWIND:
          nudgeSeek(-1, 60);
          return true;
        case TV_KEYS.CH_UP:
          if (isPlaylist) send('next');
          triggerOsd();
          return true;
        case TV_KEYS.CH_DOWN:
          if (isPlaylist) send('prev');
          triggerOsd();
          return true;
        case TV_KEYS.FAVORITE:
          if (action.color === 'red') {
            handOff('byUser');
            return true;
          }
          triggerOsd();
          return true;
        case TV_KEYS.DOWN:
          // Series: Down opens the episode picker
          if (isPlaylist && episodeIdsRef.current.length > 0) {
            setPicker({ index: Math.max(0, tickRef.current.index) });
            return true;
          }
          triggerOsd();
          return true;
        case TV_KEYS.UP:
        case TV_KEYS.INFO:
          triggerOsd();
          return true;
        default:
          return false;
      }
    };
    return remoteKeyManager.subscribe(handleRemoteAction);
  }, [close, handOff, isPlaylist, nudgeSeek, send, triggerOsd]);

  // The episode picker takes the remote while it is open.
  const episodeIdsRef = useRef([]);
  episodeIdsRef.current = episodeIds;
  useEffect(() => {
    if (!picker) return undefined;
    const rtl = isRtl();
    const unsubscribe = remoteKeyManager.subscribe((action) => {
      const count = episodeIdsRef.current.length;
      const move = (delta) => setPicker((p) => ({ index: Math.min(count - 1, Math.max(0, p.index + delta)) }));
      switch (action.type) {
        case TV_KEYS.RIGHT:
          move(rtl ? -1 : 1);
          return true;
        case TV_KEYS.LEFT:
          move(rtl ? 1 : -1);
          return true;
        case TV_KEYS.CH_UP:
          move(EPISODE_STRIP);
          return true;
        case TV_KEYS.CH_DOWN:
          move(-EPISODE_STRIP);
          return true;
        case TV_KEYS.ENTER:
          send('playAt', picker.index);
          setPicker(null);
          triggerOsd();
          return true;
        case TV_KEYS.BACK:
        case TV_KEYS.UP:
        case TV_KEYS.DOWN:
          setPicker(null);
          return true;
        default:
          return true;
      }
    });
    return () => unsubscribe();
  }, [picker, send, triggerOsd]);

  const shownTime = pendingSeek !== null ? pendingSeek : tick.time;
  const progress = tick.duration > 0 ? Math.min(100, (shownTime / tick.duration) * 100) : 0;
  const isPaused = tick.state === YT_PAUSED;
  const osdVisible = phase === 'playing' && !picker && (showOsd || isPaused || pendingSeek !== null);
  // While YouTube shows an advert the player reports "not started" although time is running.
  const isAdvert = phase === 'playing' && tick.state === -1 && tick.time > 0.5;

  return (
    <div className="tv-player-view tv-youtube-view">
      <iframe
        ref={frameRef}
        className="tv-youtube-frame"
        src={playerUrl}
        title={item.title}
        tabIndex={-1}
        allow="autoplay; encrypted-media"
      />

      {phase === 'loading' && (
        <div className="tv-player-buffering">
          <div className="tv-spinner" />
          <span style={{ fontSize: '20px', fontWeight: 600, color: '#f8fafc' }}>{item.title}</span>
        </div>
      )}

      {isAdvert && (
        <div className="tv-youtube-advert">
          <span>{t('yt.advert')}</span>
          <span>
            <span className="tv-remote-key tv-remote-key-red">{t('key.red')}</span> {t('yt.advertRed')}
          </span>
        </div>
      )}

      {phase === 'handoff' && (
        <div className="tv-youtube-handoff">
          <ExternalLink size={56} color="#ef4444" />
          <h2>{t('yt.handoffTitle')}</h2>
          <p>
            {handoffReason === 'byUser' || !handoffReason
              ? item.title
              : t('yt.handoffReason', { reason: t(`yt.reason.${handoffReason.key}`, handoffReason.vars || {}) })}
          </p>
        </div>
      )}

      {picker && episodeIds.length > 0 && (
        <div className="tv-episode-picker">
          <div className="tv-episode-picker-title">
            {t('yt.episodesTitle')} • {picker.index + 1} / {episodeIds.length}
          </div>
          <div className="tv-episode-strip">
            {(() => {
              const start = Math.max(0, Math.min(picker.index - 3, episodeIds.length - EPISODE_STRIP));
              return episodeIds.slice(start, start + EPISODE_STRIP).map((id, offset) => {
                const index = start + offset;
                return (
                  <div
                    key={`${id}-${index}`}
                    className={`tv-episode ${index === picker.index ? 'focused' : ''} ${index === tick.index ? 'current' : ''}`}
                  >
                    <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" />
                    <span>{t('vod.episode', { n: index + 1 })}</span>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      <div className={`tv-file-osd ${osdVisible ? '' : 'hidden'}`}>
        <div className="tv-file-osd-title">
          {isPaused ? <Pause size={26} /> : <Play size={26} />}
          <span>{tick.title || item.title}</span>
          {isPlaylist && tick.count > 0 && (
            <span className="tv-youtube-episode">
              {tick.index + 1} / {tick.count}
            </span>
          )}
        </div>
        <div className="tv-file-progress">
          <div className="tv-file-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="tv-file-osd-row">
          <span className="tv-file-time">
            {formatTime(shownTime)} {tick.duration > 0 ? `/ ${formatTime(tick.duration)}` : ''}
          </span>
          <div className="tv-osd-hints" style={{ margin: 0 }}>
            <span>
              <span className="tv-remote-key">OK</span> {t('hint.playPause')}
            </span>
            <span>
              <span className="tv-remote-key">◄ / ►</span> {t('hint.seek')}
            </span>
            {isPlaylist && (
              <span>
                <span className="tv-remote-key">CH ▲ / ▼</span> {t('hint.nextPrev')}
              </span>
            )}
            {isPlaylist && episodeIds.length > 0 && (
              <span>
                <span className="tv-remote-key">▼</span> {t('hint.episodes')}
              </span>
            )}
            <span>
              <span className="tv-remote-key tv-remote-key-red">{t('key.red')}</span> {t('hint.openYouTube')}
            </span>
            <span>
              <span className="tv-remote-key">{t('key.back')}</span> {t('hint.exit')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
