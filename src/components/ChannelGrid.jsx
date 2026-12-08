import React from 'react';
import { ChannelCard } from './ChannelCard.jsx';
import { Tv, HeartOff } from 'lucide-react';
import { t } from '../i18n.js';

export function ChannelGrid({
  channels,
  totalCount = channels.length,
  loading,
  onPlay,
  favoritesSet,
  onToggleFavorite,
  category
}) {
  if (loading && channels.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px'
        }}
      >
        <div className="tv-spinner" />
        <span style={{ color: '#94a3b8', fontSize: '20px' }}>{t('grid.loading')}</span>
      </div>
    );
  }

  if (channels.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          color: '#94a3b8'
        }}
      >
        {category === 'favorites' ? (
          <>
            <HeartOff size={64} color="#64748b" />
            <h3 style={{ fontSize: '24px', color: '#f8fafc' }}>{t('grid.noFavTitle')}</h3>
            <p style={{ fontSize: '16px' }}>
              {t('grid.noFavText')}
            </p>
          </>
        ) : (
          <>
            <Tv size={64} color="#64748b" />
            <h3 style={{ fontSize: '24px', color: '#f8fafc' }}>{t('grid.emptyTitle')}</h3>
            <p style={{ fontSize: '16px' }}>{t('grid.emptyText')}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="tv-grid-scroll-area">
      <div className="tv-channel-grid">
        {channels.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            onPlay={onPlay}
            isFavorite={favoritesSet.has(channel.id)}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
      {totalCount > channels.length && (
        <div style={{ textAlign: 'center', padding: '24px 0 16px', color: '#94a3b8', fontSize: '16px' }}>
          {t('grid.showing', { shown: channels.length, total: totalCount })}
        </div>
      )}
    </div>
  );
}
