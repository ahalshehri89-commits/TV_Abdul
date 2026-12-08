import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Folder, HardDrive, Image as ImageIcon, Network, Plus, Usb } from 'lucide-react';
import { fileBrowserService, filterVisible, findSubtitlesFor, formatFileSize } from '../services/fileBrowserService.js';
import { storageService } from '../services/storageService.js';
import { spatialNav } from '../services/spatialNav.js';
import { ImageViewer } from './ImageViewer.jsx';
import { NetworkFolderDialog } from './NetworkFolderDialog.jsx';
import { t } from '../i18n.js';

const PAGE_SIZE = 100;

// The whole home screen unmounts while a video plays, so the open folder and the focused
// card are remembered here and restored when the browser comes back.
const memory = { stack: [], focusId: null };

export function resumeKeyForFile(entry) {
  return `file:${entry.name}|${entry.size}`;
}

/**
 * "My Files": browse USB drives connected to the TV and network folders shared from a
 * computer, and open videos and pictures.
 *
 * onPlayFile(item) is called with a FilePlayerView item.
 * backHandlerRef.current is set to a function that handles BACK and returns true when it
 * consumed the key (went up a folder) and false when the browser is already at its root.
 */
export function MyFilesView({ onPlayFile, backHandlerRef }) {
  const [stack, setStack] = useState(memory.stack);
  const [sources, setSources] = useState([]);
  const [entries, setEntries] = useState([]);
  const [allEntries, setAllEntries] = useState([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [errorText, setErrorText] = useState('');
  const [viewer, setViewer] = useState(null); // null | { images, startIndex }
  const [dialogOpen, setDialogOpen] = useState(false);
  const loadIdRef = useRef(0);

  const current = stack[stack.length - 1] || null;

  const load = useCallback(async (targetStack) => {
    const loadId = ++loadIdRef.current;
    setStatus('loading');
    setLimit(PAGE_SIZE);
    try {
      const found = await fileBrowserService.listDrives();
      if (loadId !== loadIdRef.current) return;
      setSources(found);

      let effective = targetStack;
      // A remembered folder on a source that is gone (drive unplugged, folder removed) falls back to the top.
      if (effective.length > 0 && !found.some((d) => d.label === effective[0].path)) {
        effective = [];
        memory.stack = effective;
        setStack(effective);
      }

      if (effective.length === 0) {
        setEntries([]);
        setAllEntries([]);
      } else {
        const all = await fileBrowserService.listAll(effective[effective.length - 1].path);
        if (loadId !== loadIdRef.current) return;
        setAllEntries(all);
        setEntries(filterVisible(all));
      }
      setStatus('ready');
    } catch (e) {
      if (loadId !== loadIdRef.current) return;
      console.warn('[files] load failed:', e && e.message);
      setErrorText((e && e.message) || '');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load(memory.stack);
    return fileBrowserService.watchDrives(() => load(memory.stack));
  }, [load]);

  // Put the highlight back where it was (or on the first card) once a listing is shown.
  useEffect(() => {
    if (status !== 'ready' || viewer || dialogOpen) return undefined;
    const timer = setTimeout(() => {
      if (memory.focusId && spatialNav.focus(memory.focusId)) return;
      const first = document.querySelector('.tv-files-grid [data-nav-zone="grid"]');
      if (first) spatialNav.focus(first);
    }, 60);
    return () => clearTimeout(timer);
  }, [status, stack, viewer, dialogOpen]);

  useEffect(() => {
    return spatialNav.onLoadMore(() => setLimit((prev) => (prev < entries.length ? prev + PAGE_SIZE : prev)));
  }, [entries.length]);

  const navigate = useCallback(
    (nextStack, focusId = null) => {
      memory.stack = nextStack;
      memory.focusId = focusId;
      setStack(nextStack);
      load(nextStack);
    },
    [load]
  );

  useEffect(() => {
    if (!backHandlerRef) return undefined;
    backHandlerRef.current = () => {
      if (stack.length > 0) {
        const leaving = stack[stack.length - 1];
        navigate(stack.slice(0, -1), leaving.cardId || null);
        return true;
      }
      memory.focusId = null;
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, stack, navigate]);

  const openEntry = (entry, cardId) => {
    memory.focusId = cardId;
    if (entry.isDirectory) {
      navigate([...stack, { path: entry.path, name: entry.name, cardId }]);
    } else if (entry.kind === 'video') {
      onPlayFile({
        id: entry.path,
        name: entry.name,
        url: entry.uri,
        resumeKey: resumeKeyForFile(entry),
        subtitles: findSubtitlesFor(entry.name, allEntries).map((sub) => ({ name: sub.name, path: sub.path }))
      });
    } else if (entry.kind === 'image') {
      const images = entries.filter((e) => e.kind === 'image');
      setViewer({ images, startIndex: images.indexOf(entry) });
    }
  };

  const closeDialog = (changed) => {
    setDialogOpen(false);
    memory.focusId = 'files-add-network';
    if (changed) load(memory.stack);
    else setTimeout(() => spatialNav.focus('files-add-network'), 60);
  };

  const resumeMap = storageService.getResumeMap();
  const shown = entries.slice(0, limit);

  const emptyState = (icon, title, text, extra) => (
    <div className="tv-files-empty">
      {icon}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {extra}
    </div>
  );

  let body;
  if (status === 'loading') {
    body = (
      <div className="tv-files-empty">
        <div className="tv-spinner" />
      </div>
    );
  } else if (status === 'error') {
    body = emptyState(<Usb size={72} color="#ef4444" />, t('files.errorTitle'), errorText);
  } else if (stack.length === 0) {
    // Top level: USB drives, network folders, and the card that adds a network folder.
    body = (
      <>
        <div className="tv-files-grid">
          {sources.map((source, idx) => (
            <div
              key={source.label}
              className="tv-file-card"
              tabIndex={0}
              data-nav="true"
              data-nav-zone="grid"
              data-nav-id={`drive-${idx}`}
              onClick={() => {
                memory.focusId = `drive-${idx}`;
                navigate([{ path: source.label, name: source.name, cardId: `drive-${idx}` }]);
              }}
            >
              {source.kind === 'network' ? <Network size={56} color="#a78bfa" /> : <HardDrive size={56} color="#38bdf8" />}
              <div className="tv-file-card-name">{source.name}</div>
              <div className="tv-file-card-meta">{source.kind === 'network' ? t('files.network') : 'USB'}</div>
            </div>
          ))}
          <div
            className="tv-file-card tv-file-card-add"
            tabIndex={0}
            data-nav="true"
            data-nav-zone="grid"
            data-nav-id="files-add-network"
            onClick={() => setDialogOpen(true)}
          >
            <Plus size={48} color="#38bdf8" />
            <div className="tv-file-card-name">{t('files.addNetwork')}</div>
          </div>
        </div>
        {sources.length === 0 &&
          emptyState(
            <Usb size={64} color="#475569" />,
            fileBrowserService.isAvailable() ? t('files.noDriveTitle') : t('files.tvOnlyTitle'),
            fileBrowserService.isAvailable() ? t('files.noDriveText') : t('files.tvOnlyText'),
            fileBrowserService.isAvailable() ? <p className="tv-files-hint">{t('files.formats')}</p> : null
          )}
      </>
    );
  } else if (entries.length === 0) {
    body = emptyState(<Folder size={72} color="#475569" />, t('files.emptyFolder'));
  } else {
    body = (
      <div className="tv-files-grid">
        {shown.map((entry, idx) => {
          const cardId = `file-${stack.length}-${idx}`;
          const resume = entry.kind === 'video' ? resumeMap[resumeKeyForFile(entry)] : null;
          const percent = resume && resume.duration > 0 ? Math.min(100, (resume.position / resume.duration) * 100) : 0;
          return (
            <div
              key={entry.path}
              className={`tv-file-card tv-file-card-${entry.kind}`}
              tabIndex={0}
              data-nav="true"
              data-nav-zone="grid"
              data-nav-id={cardId}
              onClick={() => openEntry(entry, cardId)}
            >
              {entry.isDirectory ? (
                <Folder size={56} color="#eab308" />
              ) : entry.kind === 'video' ? (
                <Film size={56} color="#38bdf8" />
              ) : (
                <ImageIcon size={56} color="#a78bfa" />
              )}
              <div className="tv-file-card-name">{entry.name}</div>
              {!entry.isDirectory && <div className="tv-file-card-meta">{formatFileSize(entry.size)}</div>}
              {percent > 0 && (
                <div className="tv-file-card-progress">
                  <div style={{ width: `${percent}%` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="tv-files-view">
      <div className="tv-files-header">
        <Usb size={24} color="#38bdf8" />
        <span className="tv-files-crumb">{t('files.title')}</span>
        {stack.map((level) => (
          <React.Fragment key={level.path}>
            <span className="tv-files-crumb-sep">›</span>
            <span className="tv-files-crumb">{level.name}</span>
          </React.Fragment>
        ))}
        {status === 'ready' && current && <span className="tv-files-count">{t('files.items', { n: entries.length })}</span>}
      </div>
      {body}
      {viewer && <ImageViewer images={viewer.images} startIndex={viewer.startIndex} onClose={() => setViewer(null)} />}
      {dialogOpen && <NetworkFolderDialog onClose={closeDialog} />}
    </div>
  );
}
