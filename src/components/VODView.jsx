import React, { useEffect, useRef, useState } from 'react';
import { Play, Star, Clock, Calendar, Film, Info, Sparkles, ExternalLink, ListVideo, MonitorPlay } from 'lucide-react';
import { vodService, formatDuration } from '../services/vodService.js';
import { storageService } from '../services/storageService.js';
import { spatialNav } from '../services/spatialNav.js';
import { remoteKeyManager, TV_KEYS } from '../services/remoteKeyManager.js';
import { uiLock } from '../services/uiLock.js';
import { t, pick } from '../i18n.js';

const PAGE_SIZE = 60;

// The home screen unmounts while a title plays; remember the open category for the return.
const memory = { category: 'all' };

/**
 * Movies & Series.
 * onPlayItem(item, mode) plays a title; mode 'app' / 'inapp' overrides the Settings choice
 * for YouTube titles.
 */
export function VODView({ onPlayItem }) {
  const [activeCategory, setActiveCategory] = useState(memory.category);
  const [selectedItem, setSelectedItem] = useState(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [, setCatalogVersion] = useState(0);

  // Show the cached catalog at once and pick up the daily refresh when it arrives.
  useEffect(() => {
    const unsubscribe = vodService.subscribe(() => setCatalogVersion((v) => v + 1));
    vodService.load();
    return unsubscribe;
  }, []);

  const categories = vodService.getCategories();
  const category = categories.some((c) => c.id === activeCategory) ? activeCategory : 'all';
  const items = vodService.getItems({ category });
  // The banner belongs to the front shelves only; on the other shelves it would push the titles off screen.
  const showHero = category === 'all' || category === 'featured';
  const featuredItem = showHero ? items.find((item) => item.featured) || null : null;
  const shown = items.slice(0, limit);

  useEffect(() => {
    return spatialNav.onLoadMore(() => setLimit((prev) => (prev < items.length ? prev + PAGE_SIZE : prev)));
  }, [items.length]);

  // The details dialog takes the remote for itself while it is open.
  useEffect(() => {
    if (!selectedItem) return undefined;
    const returnFocusId = document.activeElement?.getAttribute('data-nav-id');
    const release = uiLock.acquire();
    spatialNav.pushScope('.tv-vod-modal-content');
    const focusTimer = setTimeout(() => spatialNav.focus('btn-modal-play'), 50);
    const unsubscribe = remoteKeyManager.subscribe((action) => {
      switch (action.type) {
        case TV_KEYS.UP:
        case TV_KEYS.DOWN:
        case TV_KEYS.LEFT:
        case TV_KEYS.RIGHT:
          spatialNav.move(action.type);
          return true;
        case TV_KEYS.ENTER:
          if (document.activeElement?.getAttribute('data-nav') === 'true') document.activeElement.click();
          return true;
        case TV_KEYS.BACK:
          setSelectedItem(null);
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
      if (returnFocusId) setTimeout(() => spatialNav.focus(returnFocusId), 50);
    };
  }, [selectedItem]);

  // Info on any card opens its details (where you can also choose where it plays).
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    if (selectedItem) return undefined;
    return remoteKeyManager.subscribe((action) => {
      if (action.type !== TV_KEYS.INFO) return false;
      const navId = document.activeElement?.getAttribute('data-nav-id') || '';
      const item = navId.startsWith('vod-') ? itemsRef.current.find((i) => `vod-${i.id}` === navId) : null;
      if (!item) return false;
      setSelectedItem(item);
      return true;
    });
  }, [selectedItem]);

  const selectCategory = (id) => {
    memory.category = id;
    setActiveCategory(id);
    setLimit(PAGE_SIZE);
  };

  const isYouTube = (item) => Boolean(item.youtubeId || item.youtubePlaylistId);
  const opensInApp = storageService.getSettings().youtubeOpenIn === 'app';
  const titleOf = (item) => pick(item.title, item.titleAr);

  const progressLabel = (item) => {
    if (!item.progress) return null;
    if (item.progress.episode) return t('vod.episode', { n: item.progress.episode });
    if (item.progress.percent > 0) return t('vod.watched', { n: item.progress.percent });
    return null;
  };

  const getPosterFallback = (title) =>
    `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="%231e293b"/><circle cx="160" cy="70" r="30" fill="%230f172a" stroke="%2338bdf8" stroke-width="2"/><polygon points="153,57 172,70 153,83" fill="%2338bdf8"/><text x="160" y="140" font-family="sans-serif" font-size="16" font-weight="bold" fill="%23ffffff" text-anchor="middle">${encodeURIComponent((title || 'TV Abdul').slice(0, 30))}</text></svg>`;

  return (
    <div className="tv-vod-view">
      {/* VOD Category Bar */}
      <div className="tv-vod-categories" role="tablist">
        {categories.map((cat) => {
          const isActive = category === cat.id;
          return (
            <button
              key={cat.id}
              role="tab"
              aria-selected={isActive}
              className={`tv-category-pill ${isActive ? 'active' : ''}`}
              data-nav="true"
              data-nav-zone="categories"
              data-nav-id={`vod-cat-${cat.id}`}
              onClick={() => selectCategory(cat.id)}
            >
              {pick(cat.name, cat.nameAr)}
            </button>
          );
        })}
      </div>

      {/* Hero Featured Showcase */}
      {featuredItem && (
        <div
          className="tv-vod-hero"
          style={{
            backgroundImage: `linear-gradient(var(--hero-fade-direction, to right), rgba(15, 23, 42, 0.98) 35%, rgba(15, 23, 42, 0.7) 65%, transparent 100%), url(${featuredItem.backdrop || featuredItem.poster})`
          }}
        >
          <div className="tv-vod-hero-content">
            <div className="tv-vod-hero-badge">
              <Sparkles size={16} color="#f59e0b" />
              <span>{t('vod.featured')}</span>
            </div>
            <h2 className="tv-vod-hero-title-ar">{titleOf(featuredItem)}</h2>

            <div className="tv-vod-hero-meta">
              {featuredItem.rating && (
                <span className="tv-vod-rating">
                  <Star size={16} color="#f59e0b" fill="#f59e0b" />
                  <span>{featuredItem.rating}</span>
                </span>
              )}
              {featuredItem.year && (
                <span className="tv-vod-meta-item">
                  <Calendar size={15} />
                  <span>{featuredItem.year}</span>
                </span>
              )}
              {(featuredItem.duration || featuredItem.count) && (
                <span className="tv-vod-meta-item">
                  <Clock size={15} />
                  <span>{featuredItem.count ? t('vod.episodes', { n: featuredItem.count }) : formatDuration(featuredItem.duration)}</span>
                </span>
              )}
              {pick(featuredItem.genre, featuredItem.genreAr) && (
                <span className="tv-vod-genre-tag">{pick(featuredItem.genre, featuredItem.genreAr)}</span>
              )}
            </div>

            {pick(featuredItem.synopsis, featuredItem.synopsisAr) && (
              <p className="tv-vod-hero-synopsis">{pick(featuredItem.synopsis, featuredItem.synopsisAr)}</p>
            )}

            {featuredItem.cast && (
              <div className="tv-vod-hero-cast">
                <strong>{t('vod.cast')} </strong>
                <span>{featuredItem.cast.join(' • ')}</span>
              </div>
            )}

            <div className="tv-vod-hero-actions">
              <button
                className="tv-btn-primary"
                data-nav="true"
                data-nav-zone="vod_hero"
                data-nav-id="btn-hero-play"
                onClick={() => onPlayItem(featuredItem)}
              >
                <Play size={20} fill="#ffffff" />
                <span>{t('vod.watchNow')}</span>
              </button>
              <button
                className="tv-btn-secondary"
                data-nav="true"
                data-nav-zone="vod_hero"
                data-nav-id="btn-hero-details"
                onClick={() => setSelectedItem(featuredItem)}
              >
                <Info size={18} />
                <span>{t('vod.details')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VOD Cards Grid */}
      <div className="tv-vod-section">
        <div className="tv-vod-section-header">
          <Film size={22} color="#38bdf8" />
          <h3 className="tv-vod-section-title">{pick(categories.find((c) => c.id === category)?.name, categories.find((c) => c.id === category)?.nameAr)}</h3>
          <span className="tv-vod-count">({t('vod.titles', { n: items.length.toLocaleString() })})</span>
          <span className="tv-vod-hint">
            <span className="tv-remote-key">INFO</span> {t('vod.infoHint')}
          </span>
        </div>

        {items.length === 0 && (
          <div className="tv-files-empty" style={{ minHeight: '300px' }}>
            <Film size={64} color="#475569" />
            <h3>{t('vod.emptyTitle')}</h3>
            <p>{t('vod.emptyText')}</p>
          </div>
        )}

        <div className="tv-vod-grid">
          {shown.map((item, idx) => {
            const progress = progressLabel(item);
            return (
              <div
                key={item.id}
                className="tv-vod-card"
                tabIndex={0}
                data-nav="true"
                data-nav-zone="grid"
                data-nav-id={`vod-${item.id}`}
                data-index={idx}
                onClick={() => onPlayItem(item)}
              >
                <div className="tv-vod-card-poster-wrapper">
                  <img
                    src={item.poster || getPosterFallback(titleOf(item))}
                    alt={titleOf(item)}
                    className="tv-vod-card-poster"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getPosterFallback(titleOf(item));
                    }}
                  />
                  {item.youtubePlaylistId && !item.youtubeId && (
                    <div className="tv-vod-playlist-badge">
                      <ListVideo size={12} color="#f59e0b" />
                      <span>{item.count ? t('vod.episodes', { n: item.count }) : t('vod.playlist')}</span>
                    </div>
                  )}
                  {item.rating && (
                    <div className="tv-vod-card-badge">
                      <Star size={13} color="#f59e0b" fill="#f59e0b" />
                      <span>{item.rating}</span>
                    </div>
                  )}
                  {item.year && <div className="tv-vod-card-type">{item.year}</div>}
                  <div className="tv-vod-card-hover-play">
                    <Play size={32} fill="#ffffff" />
                  </div>
                  {item.progress && item.progress.percent > 0 && (
                    <div className="tv-file-card-progress">
                      <div style={{ width: `${item.progress.percent}%` }} />
                    </div>
                  )}
                </div>

                <div className="tv-vod-card-info">
                  <div className="tv-vod-card-title-ar">{titleOf(item)}</div>
                  <div className="tv-vod-card-sub">
                    <span>{progress || item.channel || pick(item.genre, item.genreAr) || ''}</span>
                    {!progress && formatDuration(item.duration) && <span>•</span>}
                    {!progress && <span>{formatDuration(item.duration)}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Item Details Modal */}
      {selectedItem && (
        <div className="tv-modal-overlay" onClick={() => setSelectedItem(null)}>
          <div className="tv-vod-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="tv-vod-modal-header">
              <h3>{titleOf(selectedItem)}</h3>
              <button
                className="tv-modal-close-btn"
                data-nav="true"
                data-nav-zone="modal"
                data-nav-id="btn-close-vod-modal"
                onClick={() => setSelectedItem(null)}
              >
                ✕
              </button>
            </div>
            <div className="tv-vod-modal-body">
              <p>{pick(selectedItem.synopsis, selectedItem.synopsisAr)}</p>
              <div className="tv-vod-modal-details">
                {selectedItem.director && (
                  <div>
                    <strong>{t('vod.director')}</strong> {selectedItem.director}
                  </div>
                )}
                {selectedItem.cast && (
                  <div>
                    <strong>{t('vod.cast')}</strong> {selectedItem.cast.join('، ')}
                  </div>
                )}
                {(selectedItem.duration || selectedItem.count) && (
                  <div>
                    <strong>{t('vod.length')}</strong>{' '}
                    {selectedItem.count ? t('vod.episodes', { n: selectedItem.count }) : formatDuration(selectedItem.duration)}
                  </div>
                )}
              </div>
            </div>
            <div className="tv-vod-modal-actions">
              <button
                className="tv-btn-primary"
                data-nav="true"
                data-nav-zone="modal"
                data-nav-id="btn-modal-play"
                onClick={() => {
                  const item = selectedItem;
                  setSelectedItem(null);
                  onPlayItem(item);
                }}
              >
                <Play size={20} fill="#ffffff" />
                <span>{t('vod.watchNow')}</span>
              </button>
              {isYouTube(selectedItem) && (
                <button
                  className="tv-btn-secondary"
                  data-nav="true"
                  data-nav-zone="modal"
                  data-nav-id="btn-modal-alt"
                  onClick={() => {
                    const item = selectedItem;
                    setSelectedItem(null);
                    onPlayItem(item, opensInApp ? 'inapp' : 'app');
                  }}
                >
                  {opensInApp ? <MonitorPlay size={18} /> : <ExternalLink size={18} />}
                  <span>{opensInApp ? t('vod.playHere') : t('vod.openYouTube')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
