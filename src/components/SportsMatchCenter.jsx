import React, { useEffect, useState } from 'react';
import { Trophy, Radio, Clock, CheckCircle, Tv, MapPin, AlertTriangle, ListPlus, RefreshCw, Settings2, Play, Star } from 'lucide-react';
import { sportsService, groupMatches, formatKickoff, resolveWatchChannel } from '../services/sportsService.js';
import { sportsChannelService, sportsGroups } from '../services/sportsChannelService.js';
import { sportsPlaylistService } from '../services/playlistService.js';
import { spatialNav } from '../services/spatialNav.js';
import { SportsPlaylistDialog } from './SportsPlaylistDialog.jsx';

const CHANNEL_PAGE = 60;
const REFRESH_AFTER_MS = 30 * 60 * 1000;
// Kept across visits: the screen unmounts while a channel plays.
const memory = { group: 'all', loadedAt: 0 };

export function SportsMatchCenter({ onTuneChannel }) {
  const [state, setState] = useState({ status: 'loading', matches: [], error: null, stale: false, fetchedAt: 0 });

  useEffect(() => {
    let cancelled = false;
    const refresh = (force) =>
      sportsService.load({ force }).then((result) => {
        if (!cancelled) setState({ status: 'ready', ...result });
      });
    refresh(false);
    // Scores move during matches; refresh every few minutes while the screen is open.
    const timer = setInterval(() => refresh(true), 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // ---- Sports channels (merged: private playlist + public feed + curated seed)
  const [channels, setChannels] = useState(sportsChannelService.getChannels());
  const [channelStatus, setChannelStatus] = useState({ loading: false, message: '', error: '' });
  const [group, setGroup] = useState(memory.group);
  const [channelLimit, setChannelLimit] = useState(CHANNEL_PAGE);
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasPlaylist = sportsPlaylistService.getUrls().length > 0;

  const refreshChannels = async (force = false) => {
    setChannelStatus({ loading: true, message: '', error: '' });
    try {
      await sportsChannelService.load({ force });
      setChannels(sportsChannelService.getChannels());
      memory.loadedAt = Date.now();
      setChannelStatus({ loading: false, message: '', error: '' });
    } catch (e) {
      setChannelStatus({ loading: false, message: '', error: `Could not refresh the sports channels (${e && e.message}).` });
    }
  };

  useEffect(() => {
    const unsubscribe = sportsChannelService.subscribe(() => setChannels(sportsChannelService.getChannels()));
    if (sportsChannelService.getChannels().length === 0 || Date.now() - memory.loadedAt > REFRESH_AFTER_MS) {
      refreshChannels(false);
    }
    return unsubscribe;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = sportsGroups(channels);
  const activeGroup = groups.includes(group) ? group : 'all';
  const shownChannels = activeGroup === 'all' ? channels : channels.filter((ch) => ch.group === activeGroup);

  useEffect(() => {
    return spatialNav.onLoadMore(() => setChannelLimit((prev) => (prev < shownChannels.length ? prev + CHANNEL_PAGE : prev)));
  }, [shownChannels.length]);

  const selectGroup = (name) => {
    memory.group = name;
    setGroup(name);
    setChannelLimit(CHANNEL_PAGE);
  };

  const closeDialog = (message) => {
    setDialogOpen(false);
    memory.loadedAt = Date.now();
    if (typeof message === 'string') setChannelStatus({ loading: false, message, error: '' });
    // The playlist changed: rebuild the merged list.
    refreshChannels(true);
    setTimeout(() => spatialNav.focus('btn-sports-playlist') || spatialNav.focus('sportsch-0'), 120);
  };

  const renderChannelCard = (ch, idx) => (
    <button
      key={ch.id}
      className="tv-sports-mych-card"
      data-nav="true"
      data-nav-zone="grid"
      data-nav-id={`sportsch-${idx}`}
      onClick={() => onTuneChannel(ch, shownChannels)}
    >
      {ch.logo ? (
        <img
          src={ch.logo}
          alt=""
          className="tv-sports-mych-logo"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : (
        <Play size={26} color="#38bdf8" />
      )}
      <span className="tv-sports-mych-name">{ch.name}</span>
      {ch.paid ? (
        <span className="tv-sports-mych-paid">
          <Star size={12} fill="#eab308" color="#eab308" /> your playlist
        </span>
      ) : (
        (ch.streams || []).length > 1 && <span className="tv-sports-mych-sources">{ch.streams.length} sources</span>
      )}
    </button>
  );

  const renderChannels = () => (
    <div className="tv-sports-section">
      <div className="tv-sports-section-title-wrap">
        <Tv size={20} color="#38bdf8" />
        <h3 className="tv-sports-section-title">القنوات الرياضية • Sports channels</h3>
        {channels.length > 0 && <span className="tv-vod-count">({channels.length} channels)</span>}
      </div>

      {channelStatus.message && <div className="tv-sports-playlist-note">{channelStatus.message}</div>}
      {channelStatus.error && (
        <div className="tv-sports-notice">
          <AlertTriangle size={18} color="#f59e0b" />
          <span>{channelStatus.error}</span>
        </div>
      )}

      <div className="tv-sports-mych-pills">
        {groups.length > 1 &&
          ['all', ...groups].map((name, idx) => (
            <button
              key={name}
              className={`tv-category-pill ${activeGroup === name ? 'active' : ''}`}
              data-nav="true"
              data-nav-zone="categories"
              data-nav-id={`sports-group-${idx}`}
              onClick={() => selectGroup(name)}
            >
              {name === 'all' ? 'All' : name}
            </button>
          ))}
        <button
          className="tv-category-pill"
          data-nav="true"
          data-nav-zone="categories"
          data-nav-id="btn-sports-channels-refresh"
          onClick={() => refreshChannels(true)}
        >
          <RefreshCw size={15} /> {channelStatus.loading ? 'Refreshing…' : 'Refresh'}
        </button>
        <button
          className="tv-category-pill"
          data-nav="true"
          data-nav-zone="categories"
          data-nav-id="btn-sports-playlist"
          onClick={() => setDialogOpen(true)}
        >
          <Settings2 size={15} /> Playlist
        </button>
      </div>

      {channels.length === 0 ? (
        <div className="tv-sports-playlist-note">
          {channelStatus.loading ? 'Loading your channels…' : 'No sports channels found yet. Press Refresh to try again.'}
        </div>
      ) : (
        <div className="tv-sports-mych-grid" data-nav-columns="5">
          {shownChannels.slice(0, channelLimit).map((ch, idx) => renderChannelCard(ch, idx))}
        </div>
      )}
    </div>
  );

  const getTeamLogoFallback = (name) =>
    `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="%231e293b" stroke="%2338bdf8" stroke-width="2"/><text x="32" y="38" font-family="sans-serif" font-size="14" font-weight="bold" fill="%2338bdf8" text-anchor="middle">${encodeURIComponent((name || 'FC').slice(0, 3))}</text></svg>`;

  const { live, upcoming, results } = groupMatches(state.matches);

  const renderTeam = (team) => (
    <div className="tv-match-team">
      <img
        src={team.badge || getTeamLogoFallback(team.name)}
        alt={team.name}
        className="tv-match-logo"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = getTeamLogoFallback(team.name);
        }}
      />
      <span className="tv-match-team-name">{team.name}</span>
    </div>
  );

  // Match cards are information only, but a "Watch" button tunes to the channel that carries the match.
  const renderMatch = (match) => {
    const isLive = match.status === 'live';
    const inProgress = match.status === 'in_progress';
    // Worked out from the current channel list, so it also appears once channels finish loading.
    const watch = resolveWatchChannel(match, channels);
    return (
      <div
        key={match.id}
        className={`tv-match-card ${isLive || inProgress ? 'tv-match-card-live' : ''}`}
        tabIndex={0}
        data-nav="true"
        data-nav-zone="grid"
        data-nav-id={`match-${match.id}`}
      >
        <div className="tv-match-card-top">
          <span className="tv-match-league">
            {match.leagueAr} • {match.league}
            {match.round ? ` • Round ${match.round}` : ''}
          </span>
          {isLive && (
            <span className="tv-match-live-tag">
              <Radio size={14} />
              <span>LIVE</span>
            </span>
          )}
          {inProgress && (
            <span className="tv-match-live-tag">
              <Radio size={14} />
              <span>Under way</span>
            </span>
          )}
          {match.status === 'upcoming' && (
            <span className="tv-match-time-tag">
              <Clock size={13} />
              <span>{formatKickoff(match.kickoff)}</span>
            </span>
          )}
          {match.status === 'finished' && (
            <span className="tv-match-time-tag">
              <CheckCircle size={13} />
              <span>Full time • {formatKickoff(match.kickoff)}</span>
            </span>
          )}
        </div>

        <div className="tv-match-scoreboard">
          {renderTeam(match.home)}
          {match.score ? (
            <div className="tv-match-score-box">
              <div className="tv-match-score">{match.score}</div>
            </div>
          ) : (
            <div className="tv-match-vs-box">
              <span className="tv-match-vs">VS</span>
              <span className="tv-match-kickoff">
                {inProgress ? 'Score not reported yet' : formatKickoff(match.kickoff)}
              </span>
            </div>
          )}
          {renderTeam(match.away)}
        </div>

        <div className="tv-match-card-footer">
          {match.venue && (
            <div className="tv-match-channel-info">
              <MapPin size={14} color="#94a3b8" />
              <span>{match.venue}</span>
            </div>
          )}
          {watch && (
            <button
              className="tv-match-watch-btn"
              data-nav="true"
              data-nav-zone="grid"
              data-nav-id={`watch-${match.id}`}
              onClick={() => onTuneChannel(watch, channels)}
            >
              <Tv size={14} color="#38bdf8" />
              <span>Watch on {watch.name}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderSection = (title, icon, matches) =>
    matches.length > 0 && (
      <div className="tv-sports-section">
        <div className="tv-sports-section-title-wrap">
          {icon}
          <h3 className="tv-sports-section-title">{title}</h3>
        </div>
        <div className="tv-sports-grid" data-nav-columns="2">{matches.map(renderMatch)}</div>
      </div>
    );

  return (
    <div className="tv-sports-center" dir="ltr">
      <div className="tv-sports-header">
        <div className="tv-sports-header-title">
          <Trophy size={28} color="#eab308" />
          <h2>مركز المباريات • Match Centre</h2>
        </div>
        <div className="tv-sports-header-sub">
          Fixtures and results for the Saudi Pro League, Premier League, Champions League and La Liga.
          Matches are listed for information; scores can arrive a few minutes late.
        </div>
      </div>

      {renderChannels()}

      {state.error && (
        <div className="tv-sports-notice">
          <AlertTriangle size={18} color="#f59e0b" />
          <span>
            {state.error}
            {state.stale && state.fetchedAt ? ` Showing fixtures saved ${formatKickoff(state.fetchedAt)}.` : ''}
          </span>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="tv-files-empty" style={{ minHeight: '300px' }}>
          <div className="tv-spinner" />
        </div>
      )}

      {state.status === 'ready' && state.matches.length === 0 && (
        <div className="tv-files-empty" style={{ minHeight: '300px' }}>
          <Trophy size={64} color="#475569" />
          <h3>No fixtures available right now</h3>
        </div>
      )}

      {renderSection('مباريات جارية • Under way', <span className="tv-live-dot pulse" />, live)}
      {renderSection('المباريات القادمة • Upcoming', <Clock size={20} color="#94a3b8" />, upcoming)}
      {renderSection('آخر النتائج • Latest results', <CheckCircle size={20} color="#94a3b8" />, results)}

      {dialogOpen && <SportsPlaylistDialog onClose={closeDialog} onLoaded={closeDialog} />}
    </div>
  );
}