import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Heart } from 'lucide-react';
import { Header } from './components/Header.jsx';
import { CategoryBar } from './components/CategoryBar.jsx';
import { ChannelGrid } from './components/ChannelGrid.jsx';
import { VideoPlayerView } from './components/VideoPlayerView.jsx';
import { SearchModal } from './components/SearchModal.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { CountryModal } from './components/CountryModal.jsx';
import { VODView } from './components/VODView.jsx';
import { SportsMatchCenter } from './components/SportsMatchCenter.jsx';
import { MultiViewDashboard } from './components/MultiViewDashboard.jsx';
import { EPGModal } from './components/EPGModal.jsx';
import { MyFilesView } from './components/MyFilesView.jsx';
import { FilePlayerView } from './components/FilePlayerView.jsx';
import { YouTubePlayerView } from './components/YouTubePlayerView.jsx';
import { uiLock } from './services/uiLock.js';
import { playlistService } from './services/playlistService.js';
import { sportsChannelService } from './services/sportsChannelService.js';
import { youtubeLauncherService } from './services/youtubeLauncherService.js';
import { catalogService } from './services/catalogService.js';
import { storageService } from './services/storageService.js';
import { remoteKeyManager, TV_KEYS } from './services/remoteKeyManager.js';
import { spatialNav } from './services/spatialNav.js';
import { t } from './i18n.js';

export function App() {
  // 'live_tv' | 'vod' | 'sports' | 'files'. "?view=vod" opens a tab directly (used for layout checks).
  const [activeView, setActiveView] = useState(() => {
    const requested = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null;
    return ['vod', 'sports', 'files'].includes(requested) ? requested : 'live_tv';
  });
  const [activeFile, setActiveFile] = useState(null); // seekable media playing in FilePlayerView
  const [activeYouTube, setActiveYouTube] = useState(null); // YouTube title playing in YouTubePlayerView
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeCountry, setActiveCountry] = useState('all');
  const [allChannels, setAllChannels] = useState([]);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [loading, setLoading] = useState(true);
  const [activeChannel, setActiveChannel] = useState(null);
  const [activeChannelIndex, setActiveChannelIndex] = useState(-1);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCountryModalOpen, setIsCountryModalOpen] = useState(false);
  const [isMultiViewOpen, setIsMultiViewOpen] = useState(false);
  const [isEPGOpen, setIsEPGOpen] = useState(false);
  const [favoritesSet, setFavoritesSet] = useState(new Set(storageService.getFavorites()));
  const [toastMsg, setToastMsg] = useState(null);

  const lastFocusedChannelIdRef = useRef(null);
  // Channel Up/Down move through this list when a channel was opened from somewhere other
  // than the Live TV grid (e.g. the Sports screen's own playlist); null means the grid.
  const zapListRef = useRef(null);
  const filesBackRef = useRef(null);
  const toastTimerRef = useRef(null);
  // Number keys: digits typed on the remote, tuned 1.5 s after the last press
  const [digitEntry, setDigitEntry] = useState('');
  const digitTimerRef = useRef(null);
  const playChannelRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg(null);
    }, 2800);
  };

  // Load channels whenever category or country changes (Instant synchronous 0ms)
  const loadChannels = useCallback((catId, countryCode) => {
    try {
      const data = catalogService.getChannels({
        category: catId,
        country: catId === 'favorites' ? 'all' : countryCode,
        limit: null
      });
      const items = data.items || [];
      setAllChannels(items);
      setVisibleLimit(60);
    } catch (err) {
      console.warn('Failed to load channels:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChannels(activeCategory, activeCountry);
  }, [activeCategory, activeCountry, loadChannels]);

  // Debug builds only: open a YouTube title on launch so on-TV playback can be checked from the logs
  useEffect(() => {
    const autoplay = import.meta.env.VITE_DEBUG_HOST && import.meta.env.VITE_DEBUG_AUTOPLAY_YT;
    if (!autoplay) return undefined;
    const [kind, ...rest] = autoplay.split(':');
    const id = rest.join(':');
    const timer = setTimeout(() => {
      if (kind === 'file') {
        setActiveFile({ id: 'debug', name: 'debug file', url: id, resumeKey: 'debug:file' });
        return;
      }
      setActiveYouTube({ id: 'debug', title: `debug ${id}`, [kind === 'list' ? 'youtubePlaylistId' : 'youtubeId']: id });
    }, 7000);
    return () => clearTimeout(timer);
  }, []);

  // Subscribe to infinite scroll requests from spatial navigation engine
  useEffect(() => {
    const unsub = spatialNav.onLoadMore(() => {
      setVisibleLimit((prev) => {
        if (prev < allChannels.length) {
          return Math.min(prev + 60, allChannels.length);
        }
        return prev;
      });
    });
    return () => unsub();
  }, [allChannels.length]);

  // Initialize remote key manager and background cloud sync on startup
  useEffect(() => {
    remoteKeyManager.init();
    catalogService.startBackgroundSync();

    const unsubCatalog = catalogService.subscribe((event, payload) => {
      if (event === 'catalogUpdated') {
        loadChannels(activeCategory, activeCountry);
        if (!payload || payload.source !== 'playlist') {
          showToast(t('toast.channelsUpdated'));
        }
      }
    });

    // Focus first focusable item on load
    const timer = setTimeout(() => {
      spatialNav.focusFirst();
    }, 400);

    return () => {
      clearTimeout(timer);
      unsubCatalog();
      remoteKeyManager.destroy();
    };
  }, [activeCategory, activeCountry, loadChannels]);

  // Number keys tune to a channel number, in the Live TV guide and while watching live TV
  useEffect(() => {
    const unsubscribe = remoteKeyManager.subscribe((action) => {
      if (action.type !== TV_KEYS.DIGIT) return false;
      if (activeFile || activeYouTube || isSearchOpen || isSettingsOpen || isCountryModalOpen || uiLock.isLocked()) return false;
      if (!activeChannel && activeView !== 'live_tv') return false;
      setDigitEntry((current) => {
        const next = (/^\d+$/.test(current) ? current : '') + String(action.digit);
        const value = next.slice(-4);
        if (digitTimerRef.current) clearTimeout(digitTimerRef.current);
        digitTimerRef.current = setTimeout(() => {
          const channel = catalogService.findChannelByNumber(value);
          if (channel && playChannelRef.current) {
            setDigitEntry('');
            playChannelRef.current(channel);
          } else {
            setDigitEntry(t('digit.none', { n: value }));
            digitTimerRef.current = setTimeout(() => setDigitEntry(''), 1800);
          }
        }, 1500);
        return value;
      });
      return true;
    });
    return () => unsubscribe();
  }, [activeChannel, activeFile, activeYouTube, activeView, isSearchOpen, isSettingsOpen, isCountryModalOpen]);

  // Load the user's own playlists once at start-up
  useEffect(() => {
    playlistService.attach(catalogService);
    playlistService.loadAll();
    // Build the Sports screen's merged channel list (private playlist + public feed + curated).
    sportsChannelService.load({ force: false }).catch(() => {});
  }, []);

  // Global Remote Control Handler for Home Screen
  useEffect(() => {
    const handleRemoteAction = (action, event) => {
      // If player is active, VideoPlayerView handles its own keys
      if (activeChannel || activeFile || activeYouTube) return false;

      // If modal is active, modal handles its own keys
      if (isSearchOpen || isSettingsOpen || isCountryModalOpen) return false;

      // A fullscreen overlay inside a view (e.g. the picture viewer) owns the remote
      if (uiLock.isLocked()) return false;

      switch (action.type) {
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
        case TV_KEYS.INFO:
        case TV_KEYS.FAVORITE: {
          const focused = document.activeElement;
          const navId = focused?.getAttribute('data-nav-id');
          if (navId && navId.startsWith('channel-')) {
            const chId = navId.replace('channel-', '');
            handleToggleFavorite(chId);
            return true;
          }
          break;
        }
        case TV_KEYS.BACK:
          if (activeView === 'files' && filesBackRef.current && filesBackRef.current()) {
            return true;
          }
          if (activeView !== 'live_tv') {
            setActiveView('live_tv');
            setTimeout(() => spatialNav.focusFirst(), 100);
            return true;
          }
          if (activeCountry !== 'all') {
            setActiveCountry('all');
            return true;
          }
          if (activeCategory !== 'all') {
            setActiveCategory('all');
            return true;
          }
          // If already on All Channels, exit application if on Samsung Tizen
          if (window.tizen && window.tizen.application) {
            try {
              window.tizen.application.getCurrentApplication().exit();
              return true;
            } catch (e) {}
          }
          break;
        case TV_KEYS.SEARCH:
          setIsSearchOpen(true);
          return true;
        default:
          break;
      }
      return false;
    };

    const unsubscribe = remoteKeyManager.subscribe(handleRemoteAction);
    return () => unsubscribe();
  }, [activeChannel, activeFile, activeYouTube, activeView, isSearchOpen, isSettingsOpen, isCountryModalOpen, activeCategory, activeCountry]);

  const handlePlayChannel = async (channel, siblings = null) => {
    lastFocusedChannelIdRef.current = document.activeElement?.getAttribute('data-nav-id') || `channel-${channel.id}`;
    // YouTube-backed entries play in the embedded YouTube player, not the stream player
    if (channel.youtubeId || channel.youtubePlaylistId) {
      setActiveYouTube({
        id: channel.id,
        title: channel.name,
        youtubeId: channel.youtubeId,
        youtubePlaylistId: channel.youtubePlaylistId
      });
      setIsSearchOpen(false);
      return;
    }
    // Fetch full stream details if not yet fully loaded
    const fullChannel = channel.streams?.[0]?.url ? channel : await catalogService.getChannelDetails(channel.id);
    const resolved = fullChannel || channel;
    zapListRef.current = siblings && siblings.length > 0 ? siblings : null;
    const index = (zapListRef.current || allChannels).findIndex((c) => c.id === channel.id);
    setActiveChannelIndex(index);
    setActiveChannel({
      ...resolved,
      youtubeId: channel.youtubeId || resolved.youtubeId,
      youtubePlaylistId: channel.youtubePlaylistId || resolved.youtubePlaylistId
    });
    setIsSearchOpen(false);
  };

  const handleClosePlayer = () => {
    zapListRef.current = null;
    setActiveChannel(null);
    setActiveChannelIndex(-1);
    // Restore focus to last channel card after closing player
    setTimeout(() => {
      if (lastFocusedChannelIdRef.current) {
        spatialNav.focus(lastFocusedChannelIdRef.current);
      } else {
        spatialNav.focusFirst();
      }
    }, 200);
  };

  const handleNextChannel = async () => {
    const list = zapListRef.current || allChannels;
    if (list.length === 0) return;
    const nextIndex = (activeChannelIndex + 1) % list.length;
    const target = list[nextIndex];
    if (target) {
      setActiveChannelIndex(nextIndex);
      if (!zapListRef.current && nextIndex >= visibleLimit) {
        setVisibleLimit((prev) => Math.min(nextIndex + 60, allChannels.length));
      }
      const full = target.streams?.[0]?.url ? target : await catalogService.getChannelDetails(target.id);
      setActiveChannel(full || target);
    }
  };

  const handlePreviousChannel = async () => {
    const list = zapListRef.current || allChannels;
    if (list.length === 0) return;
    const prevIndex = (activeChannelIndex - 1 + list.length) % list.length;
    const target = list[prevIndex];
    if (target) {
      setActiveChannelIndex(prevIndex);
      const full = target.streams?.[0]?.url ? target : await catalogService.getChannelDetails(target.id);
      setActiveChannel(full || target);
    }
  };

  const handleToggleFavorite = (channelId) => {
    const updated = storageService.toggleFavorite(channelId);
    const isNowFav = updated.includes(channelId);
    setFavoritesSet(new Set(updated));
    const ch = allChannels.find((c) => String(c.id) === String(channelId));
    showToast(t(isNowFav ? 'toast.favAdded' : 'toast.favRemoved', { name: ch?.name || '' }));
    if (activeCategory === 'favorites') {
      loadChannels('favorites', activeCountry);
    }
  };

  const handlePlayFile = (fileItem) => {
    lastFocusedChannelIdRef.current = document.activeElement?.getAttribute('data-nav-id') || null;
    setActiveFile(fileItem);
  };

  /**
   * Play an on-demand title. YouTube titles open in the TV's YouTube app or in this app,
   * according to Settings; `mode` ('app' | 'inapp') overrides that for one title.
   */
  const handlePlayVodItem = (vodItem, mode = null) => {
    lastFocusedChannelIdRef.current = document.activeElement?.getAttribute('data-nav-id') || `vod-${vodItem.id}`;
    const title = vodItem.titleAr || vodItem.title;
    setIsSearchOpen(false);
    storageService.recordVodOpened(vodItem);
    if (vodItem.youtubeId || vodItem.youtubePlaylistId) {
      const openIn = mode || storageService.getSettings().youtubeOpenIn;
      if (openIn === 'app' && youtubeLauncherService.isTizenAvailable()) {
        showToast(t('toast.openingYouTube', { title }));
        youtubeLauncherService.openInYouTubeApp({ videoId: vodItem.youtubeId, playlistId: vodItem.youtubePlaylistId });
        return;
      }
      setActiveYouTube({
        id: vodItem.id,
        title,
        youtubeId: vodItem.youtubeId,
        youtubePlaylistId: vodItem.youtubePlaylistId
      });
    } else if (vodItem.url) {
      setActiveFile({ id: vodItem.id, name: title, url: vodItem.url, resumeKey: `vod:${vodItem.id}` });
    }
  };

  const handleCloseFilePlayer = () => {
    setActiveFile(null);
    setActiveYouTube(null);
    // My Files restores its own highlight; other views fall back to the remembered card.
    if (activeView !== 'files') {
      setTimeout(() => {
        if (!lastFocusedChannelIdRef.current || !spatialNav.focus(lastFocusedChannelIdRef.current)) {
          spatialNav.focusFirst();
        }
      }, 200);
    }
  };

  if (activeFile) {
    return <FilePlayerView item={activeFile} onClose={handleCloseFilePlayer} />;
  }

  if (activeYouTube) {
    return <YouTubePlayerView item={activeYouTube} onClose={handleCloseFilePlayer} />;
  }

  playChannelRef.current = handlePlayChannel;
  const digitOverlay = digitEntry ? <div className="tv-digit-entry">{digitEntry}</div> : null;

  // If video player is active, render ONLY the video player to free the hardware video plane
  if (activeChannel) {
    return (
      <>
        <VideoPlayerView
          channel={activeChannel}
          onClose={handleClosePlayer}
          onNextChannel={handleNextChannel}
          onPreviousChannel={handlePreviousChannel}
          isFavorite={favoritesSet.has(activeChannel.id)}
          onToggleFavorite={handleToggleFavorite}
        />
        {digitOverlay}
      </>
    );
  }

  const visibleChannels = allChannels.slice(0, visibleLimit);

  return (
    <div className="tv-app-container">
      {digitOverlay}

      {/* Toast Notification for Favorites */}
      {toastMsg && (
        <div
          className="tv-player-toast"
          style={{
            position: 'fixed',
            top: '32px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 999
          }}
        >
          <Heart size={22} color="#f43f5e" fill="#f43f5e" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Header */}
      <Header
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
          setTimeout(() => {
            if (v === 'vod') {
              const cat = document.querySelector('.tv-vod-categories .tv-category-pill.active') ||
                          document.querySelector('[data-nav-id="btn-hero-play"]');
              if (cat) spatialNav.focus(cat);
            } else if (v === 'files') {
              // My Files places the highlight itself once the drive listing has loaded
            } else if (v === 'sports') {
              const match = document.querySelector('.tv-sports-grid [data-nav-zone="grid"]');
              if (match) spatialNav.focus(match);
            } else {
              const cat = document.querySelector('.tv-categories .tv-category-pill.active');
              if (cat) spatialNav.focus(cat);
            }
          }, 100);
        }}
        activeCountry={activeCountry}
        totalChannels={allChannels.length}
        favoritesCount={favoritesSet.size}
        onOpenMultiView={() => setIsMultiViewOpen(true)}
        onOpenEPG={() => setIsEPGOpen(true)}
        onOpenCountryModal={() => setIsCountryModalOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSelectCategory={(catId) => {
          setActiveCategory(catId);
          setActiveView('live_tv');
          if (catId === 'favorites') setActiveCountry('all');
        }}
      />

      {/* Main Platform Views */}
      {activeView === 'live_tv' && (
        <>
          {/* Category Pills Navigation */}
          <CategoryBar
            activeCategory={activeCategory}
            onSelectCategory={(catId) => {
              setActiveCategory(catId);
              if (catId === 'favorites') setActiveCountry('all');
            }}
          />

          {/* Main Channel Grid */}
          <ChannelGrid
            channels={visibleChannels}
            totalCount={allChannels.length}
            loading={loading}
            category={activeCategory}
            favoritesSet={favoritesSet}
            onPlay={handlePlayChannel}
            onToggleFavorite={handleToggleFavorite}
          />
        </>
      )}

      {activeView === 'vod' && (
        <VODView onPlayItem={handlePlayVodItem} />
      )}

      {activeView === 'files' && <MyFilesView onPlayFile={handlePlayFile} backHandlerRef={filesBackRef} />}

      {activeView === 'sports' && (
        <SportsMatchCenter onTuneChannel={handlePlayChannel} />
      )}

      {/* Country & Language Modal */}
      {isCountryModalOpen && (
        <CountryModal
          activeCountry={activeCountry}
          onSelectCountry={(countryCode) => {
            setActiveCountry(countryCode);
            setIsCountryModalOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
          onClose={() => {
            setIsCountryModalOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
        />
      )}

      {/* Search Modal */}
      {isSearchOpen && (
        <SearchModal
          onClose={() => {
            setIsSearchOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
          onPlayChannel={handlePlayChannel}
          onPlayVodItem={handlePlayVodItem}
        />
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <SettingsModal
          onClose={() => {
            setIsSettingsOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
          onRefreshData={() => {
            setFavoritesSet(new Set(storageService.getFavorites()));
            loadChannels(activeCategory, activeCountry);
          }}
        />
      )}

      {/* 65-inch Quad-Screen Multi-View Dashboard */}
      {isMultiViewOpen && (
        <MultiViewDashboard
          channels={allChannels}
          onClose={() => {
            setIsMultiViewOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
          onExpandChannel={(ch) => {
            setIsMultiViewOpen(false);
            handlePlayChannel(ch);
          }}
        />
      )}

      {/* Interactive Electronic Program Guide (EPG) */}
      {isEPGOpen && (
        <EPGModal
          channels={allChannels}
          onClose={() => {
            setIsEPGOpen(false);
            setTimeout(() => spatialNav.focusFirst(), 150);
          }}
          onTuneChannel={(ch) => {
            setIsEPGOpen(false);
            handlePlayChannel(ch);
          }}
        />
      )}
    </div>
  );
}
