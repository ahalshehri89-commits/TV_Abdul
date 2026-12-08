/**
 * TV_Abdul: interface language (English or Arabic).
 *
 * t('key', { name: 'x' }) returns the label in the chosen language. Arabic also switches the
 * page to right-to-left. Changing the language reloads the app so every screen picks it up.
 * The Sports screen keeps its own bilingual labels.
 */

import { storageService } from './services/storageService.js';

const STRINGS = {
  en: {
    'tab.live': 'Live TV',
    'tab.vod': 'Movies & Series',
    'tab.sports': 'Sports',
    'tab.files': 'My Files',
    'header.multiview': 'Multi-View',
    'header.guide': 'Guide',
    'header.countries': 'Countries',
    'header.search': 'Search',
    'header.settings': 'Settings',

    'cat.all': 'All Channels',
    'cat.arabic': 'Arabic',
    'cat.fast': 'FAST 24/7',
    'cat.favorites': 'Favourites',
    'cat.my_playlists': 'My Playlists',
    'cat.recent': 'Recently Watched',
    'cat.news': 'News',
    'cat.sports': 'Sports',
    'cat.movies': 'Movies',
    'cat.entertainment': 'Entertainment',
    'cat.documentary': 'Documentaries',
    'cat.kids': 'Kids',
    'cat.music': 'Music',
    'cat.auto': 'Auto',
    'cat.general': 'General',

    'grid.loading': 'Loading channels…',
    'grid.noFavTitle': 'No favourite channels yet',
    'grid.noFavText': 'Press Info on any channel to add it to your favourites.',
    'grid.emptyTitle': 'No channels found',
    'grid.emptyText': 'Try another category or country.',
    'grid.showing': 'Showing {shown} of {total} channels • move down to load more',

    'toast.channelsUpdated': 'Channel list updated',
    'toast.favAdded': '{name} added to Favourites',
    'toast.favRemoved': '{name} removed from Favourites',
    'toast.openingYouTube': 'Opening "{title}" in YouTube…',
    'digit.none': 'No channel {n}',

    'player.failover': 'Source {failed} unavailable. Trying source {next} of {total}…',
    'player.allFailed': "None of this channel's sources can be reached right now.",
    'player.error': 'Playback error.',
    'player.switching': 'Switching to source {n} of {total}…',
    'player.connecting': 'Connecting to {name}…',
    'player.unavailable': 'Stream unavailable',
    'player.retry': 'Retry',
    'player.backToChannels': 'Back to channels',
    'player.favorited': 'Favourite',
    'player.addFav': 'Add to Favourites',
    'player.screenOff': 'Screen off (audio only)',
    'player.sources': 'Sources ({n}):',
    'player.sourceLabel': 'Source {n}: {quality}',
    'player.switchHint': '(◄ / ► to switch source)',
    'player.live': 'LIVE',
    'player.sourceActive': 'Source {n} of {total}',

    'hint.addFav': 'Add favourite',
    'hint.removeFav': 'Remove favourite',
    'hint.changeChannel': 'Change channel',
    'hint.switchSource': 'Switch source ({n})',
    'hint.backToGuide': 'Back to guide',
    'hint.playPause': 'Play / Pause',
    'hint.seek': 'Seek',
    'hint.subsAudio': 'Subtitles & audio',
    'hint.exit': 'Exit',
    'hint.nextPrev': 'Next / previous',
    'hint.openYouTube': 'Open in YouTube',
    'hint.episodes': 'Episodes',
    'key.red': 'RED',
    'key.back': 'BACK',

    'audio.live': 'Live audio',
    'audio.saver': 'Power saving: screen off',
    'audio.wake': 'Press any key to return',

    'search.title': 'Search channels, films and series',
    'search.close': 'Close',
    'search.placeholder': 'Type a channel, country, film, play or series…',
    'search.searching': 'Searching…',
    'search.none': 'Nothing found for "{q}".',

    'country.title': 'Filter by country',
    'country.close': 'Close',
    'country.all': 'All countries',

    'settings.title': 'Settings',
    'settings.close': 'Close',
    'settings.version': 'Version',
    'settings.player': 'Video player',
    'settings.playerAvplay': 'Samsung AVPlay (hardware)',
    'settings.playerHtml5': 'HTML5 (browser)',
    'settings.device': 'Device',
    'settings.deviceTv': 'Samsung TV',
    'settings.deviceBrowser': 'Browser (development)',
    'settings.preferences': 'Preferences',
    'settings.language': 'Language',
    'settings.youtube': 'YouTube titles open in',
    'settings.youtubeApp': 'the YouTube app',
    'settings.youtubeInApp': 'TV_Abdul (with adverts)',
    'settings.failing': 'Channels that keep failing',
    'settings.failingHidden': 'Hidden ({n})',
    'settings.failingShown': 'Shown',
    'settings.failingReset': 'Give them another chance',
    'settings.failingResetDone': 'Hidden channels are back in the guide.',
    'settings.playlists': 'My Playlists — M3U address',
    'settings.add': 'Add',
    'settings.loading': 'Loading…',
    'settings.channels': '{n} channels',
    'settings.remove': 'Remove',
    'settings.playlistAdded': 'Playlist added: {n} channels are now under My Playlists.',
    'settings.playlistRemoved': 'Playlist removed.',
    'settings.sync': 'Update channel list now',
    'settings.syncing': 'Updating…',
    'settings.syncDone': '{n} channels updated.',
    'settings.syncCurrent': 'The channel list is already up to date.',
    'settings.syncFailed': 'Update failed. Check the network.',
    'settings.clearHistory': 'Clear history',
    'settings.historyCleared': 'History cleared.',
    'settings.resetFavs': 'Reset favourites',
    'settings.favsReset': 'Favourites reset.',
    'settings.reloading': 'Changing language…',

    'settings.sportsTitle': 'Sports channels',
    'settings.sportsStatus': '{total} channels ({playlist} your playlist, {iptv} free feed, {curated} curated)',
    'settings.sportsEmpty': 'No sports channels loaded yet. Open the Sports screen to load them.',

    'playlist.err.invalid': 'Enter a full address starting with http:// or https://',
    'playlist.err.duplicate': 'This playlist is already added.',
    'playlist.err.failed': 'Could not load the playlist: {detail}.',

    'vod.featured': 'FEATURED',
    'vod.watchNow': 'Watch now',
    'vod.details': 'Details',
    'vod.titles': '{n} titles',
    'vod.emptyTitle': 'Nothing here yet',
    'vod.emptyText': 'This shelf fills up when the daily catalogue has been downloaded.',
    'vod.episodes': '{n} episodes',
    'vod.playlist': 'Playlist',
    'vod.director': 'Director:',
    'vod.cast': 'Starring:',
    'vod.length': 'Length:',
    'vod.openYouTube': 'Open in YouTube',
    'vod.playHere': 'Play in TV_Abdul',
    'vod.infoHint': 'More options',
    'vod.episode': 'Episode {n}',
    'vod.watched': '{n}% watched',
    'vod.hours': '{h}h {m}m',
    'vod.minutes': '{m} min',

    'files.title': 'My Files',
    'files.items': '{n} items',
    'files.tvOnlyTitle': 'My Files works on the TV',
    'files.tvOnlyText': 'Plug a USB drive into the TV, or add a network folder, to browse your videos and pictures here.',
    'files.errorTitle': "This folder can't be opened",
    'files.noDriveTitle': 'No USB drive or network folder',
    'files.noDriveText': "Plug a drive into the TV's USB port (it appears here automatically), or add a network folder.",
    'files.formats': 'The TV reads exFAT, FAT32 and NTFS drives.',
    'files.emptyFolder': 'No videos or pictures in this folder',
    'files.addNetwork': 'Add network folder',
    'files.network': 'Network folder',
    'files.pictureError': "This picture can't be displayed.",
    'files.cantPlayTitle': "This video can't be played",
    'files.cantPlayText': "The TV doesn't support this file's format, or the file can't be read.",
    'files.back': 'Back',
    'files.subtitles': 'Subtitles',
    'files.audio': 'Audio',
    'files.off': 'Off',
    'files.builtIn': 'Built-in {label}',
    'files.track': 'Track {label}',

    'net.title': 'Network folder',
    'net.text': 'Run the TV_Abdul media server on the computer that holds the folder, then enter the address it shows.',
    'net.placeholder': 'http://192.168.1.20:8090',
    'net.add': 'Add',
    'net.remove': 'Remove',
    'net.cancel': 'Cancel',
    'net.checking': 'Checking the address…',
    'net.err.invalid': 'Enter an address such as http://192.168.1.20:8090',
    'net.err.unreachable': 'No TV_Abdul media server answered at that address. Is it running, and is the computer awake?',

    'yt.handoffTitle': 'Opening in the YouTube app…',
    'yt.handoffReason': "In-app playback isn't available: {reason}.",
    'yt.reason.invalid': 'invalid video',
    'yt.reason.player': 'player error',
    'yt.reason.notFound': 'the video was not found or is private',
    'yt.reason.embedBlocked': 'the owner does not allow embedded playback',
    'yt.reason.rejected': 'the embedded player rejected this app',
    'yt.reason.noStart': 'playback did not start',
    'yt.reason.pageFailed': 'the player page did not load',
    'yt.reason.error': 'player error {code}',
    'yt.advert': 'YouTube advert — the programme starts after it',
    'yt.advertRed': 'Open in the YouTube app instead',
    'yt.episodesTitle': 'Episodes',

    'epg.title': 'Programme guide',
    'epg.channel': 'Channel',
    'epg.watch': 'Watch',
    'epg.close': 'Close',
    'epg.emptyTitle': 'No programme guide available',
    'epg.emptyText': 'The guide is downloaded once a day and covers only channels that publish a schedule.',
    'epg.withGuide': '{n} channels with a guide',
    'epg.now': 'Now:',
    'epg.okWatch': 'OK • Watch channel',
    'epg.minutes': '{n} min',

    'mv.title': 'Multi-view',
    'mv.hintSound': 'Switch sound',
    'mv.hintFull': 'Full screen',
    'mv.hintBack': 'Back',
    'mv.dual': 'Dual (1×2)',
    'mv.quad': 'Quad (2×2)',
    'mv.feed': 'Feed {n}',
    'mv.soundOn': 'Sound on'
  },

  ar: {
    'tab.live': 'البث المباشر',
    'tab.vod': 'أفلام ومسلسلات',
    'tab.sports': 'الرياضة',
    'tab.files': 'ملفاتي',
    'header.multiview': 'العرض المتعدد',
    'header.guide': 'دليل البرامج',
    'header.countries': 'الدول',
    'header.search': 'بحث',
    'header.settings': 'الإعدادات',

    'cat.all': 'كل القنوات',
    'cat.arabic': 'عربية',
    'cat.fast': 'على مدار الساعة',
    'cat.favorites': 'المفضلة',
    'cat.my_playlists': 'قوائمي',
    'cat.recent': 'شوهدت مؤخرًا',
    'cat.news': 'أخبار',
    'cat.sports': 'رياضة',
    'cat.movies': 'أفلام',
    'cat.entertainment': 'ترفيه',
    'cat.documentary': 'وثائقيات',
    'cat.kids': 'أطفال',
    'cat.music': 'موسيقى',
    'cat.auto': 'سيارات',
    'cat.general': 'عامة',

    'grid.loading': 'جارٍ تحميل القنوات…',
    'grid.noFavTitle': 'لا توجد قنوات مفضلة بعد',
    'grid.noFavText': 'اضغط زر Info على أي قناة لإضافتها إلى المفضلة.',
    'grid.emptyTitle': 'لا توجد قنوات',
    'grid.emptyText': 'جرّب فئة أو دولة أخرى.',
    'grid.showing': 'عرض {shown} من {total} قناة • انزل للأسفل لتحميل المزيد',

    'toast.channelsUpdated': 'تم تحديث قائمة القنوات',
    'toast.favAdded': 'أُضيفت {name} إلى المفضلة',
    'toast.favRemoved': 'أُزيلت {name} من المفضلة',
    'toast.openingYouTube': 'جارٍ فتح «{title}» في يوتيوب…',
    'digit.none': 'لا توجد قناة رقم {n}',

    'player.failover': 'المصدر {failed} غير متاح. تجربة المصدر {next} من {total}…',
    'player.allFailed': 'تعذر الوصول إلى جميع مصادر هذه القناة حاليًا.',
    'player.error': 'حدث خطأ في التشغيل.',
    'player.switching': 'التبديل إلى المصدر {n} من {total}…',
    'player.connecting': 'جارٍ الاتصال بـ {name}…',
    'player.unavailable': 'البث غير متاح',
    'player.retry': 'إعادة المحاولة',
    'player.backToChannels': 'العودة إلى القنوات',
    'player.favorited': 'في المفضلة',
    'player.addFav': 'أضف إلى المفضلة',
    'player.screenOff': 'إطفاء الشاشة (صوت فقط)',
    'player.sources': 'المصادر ({n}):',
    'player.sourceLabel': 'المصدر {n}: {quality}',
    'player.switchHint': '(◄ / ► للتبديل بين المصادر)',
    'player.live': 'مباشر',
    'player.sourceActive': 'المصدر {n} من {total}',

    'hint.addFav': 'إضافة إلى المفضلة',
    'hint.removeFav': 'إزالة من المفضلة',
    'hint.changeChannel': 'تغيير القناة',
    'hint.switchSource': 'تبديل المصدر ({n})',
    'hint.backToGuide': 'العودة إلى الدليل',
    'hint.playPause': 'تشغيل / إيقاف مؤقت',
    'hint.seek': 'تقديم وترجيع',
    'hint.subsAudio': 'الترجمة والصوت',
    'hint.exit': 'خروج',
    'hint.nextPrev': 'التالي / السابق',
    'hint.openYouTube': 'فتح في يوتيوب',
    'hint.episodes': 'الحلقات',
    'key.red': 'الأحمر',
    'key.back': 'رجوع',

    'audio.live': 'البث الصوتي المباشر',
    'audio.saver': 'وضع توفير الطاقة (الشاشة مطفأة)',
    'audio.wake': 'اضغط أي زر في الريموت للعودة',

    'search.title': 'ابحث في القنوات والأفلام والمسلسلات',
    'search.close': 'إغلاق',
    'search.placeholder': 'اكتب اسم قناة أو دولة أو فيلم أو مسرحية أو مسلسل…',
    'search.searching': 'جارٍ البحث…',
    'search.none': 'لا نتائج لـ «{q}».',

    'country.title': 'التصفية حسب الدولة',
    'country.close': 'إغلاق',
    'country.all': 'كل الدول',

    'settings.title': 'الإعدادات',
    'settings.close': 'إغلاق',
    'settings.version': 'الإصدار',
    'settings.player': 'مشغّل الفيديو',
    'settings.playerAvplay': 'سامسونج AVPlay (عتادي)',
    'settings.playerHtml5': 'HTML5 (المتصفح)',
    'settings.device': 'الجهاز',
    'settings.deviceTv': 'تلفزيون سامسونج',
    'settings.deviceBrowser': 'متصفح (للتطوير)',
    'settings.preferences': 'التفضيلات',
    'settings.language': 'اللغة',
    'settings.youtube': 'تُفتح عناوين يوتيوب في',
    'settings.youtubeApp': 'تطبيق يوتيوب',
    'settings.youtubeInApp': 'TV_Abdul (مع الإعلانات)',
    'settings.failing': 'القنوات التي تتعطل باستمرار',
    'settings.failingHidden': 'مخفية ({n})',
    'settings.failingShown': 'ظاهرة',
    'settings.failingReset': 'إعادة إظهارها',
    'settings.failingResetDone': 'عادت القنوات المخفية إلى الدليل.',
    'settings.playlists': 'قوائمي — عنوان M3U',
    'settings.add': 'إضافة',
    'settings.loading': 'جارٍ التحميل…',
    'settings.channels': '{n} قناة',
    'settings.remove': 'إزالة',
    'settings.playlistAdded': 'أُضيفت القائمة: {n} قناة ضمن «قوائمي».',
    'settings.playlistRemoved': 'أُزيلت القائمة.',
    'settings.sync': 'تحديث قائمة القنوات الآن',
    'settings.syncing': 'جارٍ التحديث…',
    'settings.syncDone': 'تم تحديث {n} قناة.',
    'settings.syncCurrent': 'قائمة القنوات محدثة.',
    'settings.syncFailed': 'تعذر التحديث. تحقق من الشبكة.',
    'settings.clearHistory': 'مسح السجل',
    'settings.historyCleared': 'تم مسح السجل.',
    'settings.resetFavs': 'إعادة ضبط المفضلة',
    'settings.favsReset': 'تمت إعادة ضبط المفضلة.',
    'settings.reloading': 'جارٍ تغيير اللغة…',

    'settings.sportsTitle': 'القنوات الرياضية',
    'settings.sportsStatus': '{total} قناة ({playlist} قائمتك، {iptv} بث مجاني، {curated} مختارة)',
    'settings.sportsEmpty': 'لم تُحمَّل قنوات رياضية بعد. افتح شاشة الرياضة لتحميلها.',

    'playlist.err.invalid': 'أدخل عنوانًا كاملًا يبدأ بـ http:// أو https://',
    'playlist.err.duplicate': 'هذه القائمة مضافة مسبقًا.',
    'playlist.err.failed': 'تعذر تحميل القائمة: {detail}.',

    'vod.featured': 'عمل مميز',
    'vod.watchNow': 'شاهد الآن',
    'vod.details': 'التفاصيل',
    'vod.titles': '{n} عنوان',
    'vod.emptyTitle': 'لا يوجد محتوى بعد',
    'vod.emptyText': 'يمتلئ هذا الرف بعد تنزيل الفهرس اليومي.',
    'vod.episodes': '{n} حلقة',
    'vod.playlist': 'قائمة تشغيل',
    'vod.director': 'إخراج:',
    'vod.cast': 'بطولة:',
    'vod.length': 'المدة:',
    'vod.openYouTube': 'افتح في يوتيوب',
    'vod.playHere': 'شغّل داخل TV_Abdul',
    'vod.infoHint': 'خيارات إضافية',
    'vod.episode': 'الحلقة {n}',
    'vod.watched': 'شوهد {n}٪',
    'vod.hours': '{h} س {m} د',
    'vod.minutes': '{m} دقيقة',

    'files.title': 'ملفاتي',
    'files.items': '{n} عنصر',
    'files.tvOnlyTitle': 'تعمل «ملفاتي» على التلفزيون',
    'files.tvOnlyText': 'صِل وحدة USB بالتلفزيون أو أضف مجلدًا على الشبكة لتصفح الفيديوهات والصور هنا.',
    'files.errorTitle': 'تعذر فتح هذا المجلد',
    'files.noDriveTitle': 'لا توجد وحدة USB ولا مجلد شبكة',
    'files.noDriveText': 'صِل وحدة التخزين بمنفذ USB في التلفزيون (ستظهر هنا تلقائيًا)، أو أضف مجلدًا على الشبكة.',
    'files.formats': 'يقرأ التلفزيون وحدات exFAT وFAT32 وNTFS.',
    'files.emptyFolder': 'لا توجد فيديوهات أو صور في هذا المجلد',
    'files.addNetwork': 'إضافة مجلد شبكة',
    'files.network': 'مجلد الشبكة',
    'files.pictureError': 'تعذر عرض هذه الصورة.',
    'files.cantPlayTitle': 'تعذر تشغيل هذا الفيديو',
    'files.cantPlayText': 'لا يدعم التلفزيون صيغة هذا الملف أو تعذرت قراءته.',
    'files.back': 'رجوع',
    'files.subtitles': 'الترجمة',
    'files.audio': 'الصوت',
    'files.off': 'إيقاف',
    'files.builtIn': 'مدمجة {label}',
    'files.track': 'مسار {label}',

    'net.title': 'مجلد على الشبكة',
    'net.text': 'شغّل خادم الوسائط الخاص بـ TV_Abdul على الكمبيوتر الذي يحتوي المجلد، ثم أدخل العنوان الذي يظهر فيه.',
    'net.placeholder': 'http://192.168.1.20:8090',
    'net.add': 'إضافة',
    'net.remove': 'إزالة',
    'net.cancel': 'إلغاء',
    'net.checking': 'جارٍ التحقق من العنوان…',
    'net.err.invalid': 'أدخل عنوانًا مثل http://192.168.1.20:8090',
    'net.err.unreachable': 'لم يستجب خادم وسائط TV_Abdul على هذا العنوان. هل هو قيد التشغيل والكمبيوتر غير نائم؟',

    'yt.handoffTitle': 'جارٍ الفتح في تطبيق يوتيوب…',
    'yt.handoffReason': 'التشغيل داخل التطبيق غير متاح: {reason}.',
    'yt.reason.invalid': 'فيديو غير صالح',
    'yt.reason.player': 'خطأ في المشغّل',
    'yt.reason.notFound': 'الفيديو غير موجود أو خاص',
    'yt.reason.embedBlocked': 'صاحب القناة لا يسمح بالتشغيل المدمج',
    'yt.reason.rejected': 'رفض المشغّل المدمج هذا التطبيق',
    'yt.reason.noStart': 'لم يبدأ التشغيل',
    'yt.reason.pageFailed': 'لم يتم تحميل صفحة المشغّل',
    'yt.reason.error': 'خطأ في المشغّل {code}',
    'yt.advert': 'إعلان يوتيوب — يبدأ البرنامج بعده',
    'yt.advertRed': 'افتحه في تطبيق يوتيوب بدلًا من ذلك',
    'yt.episodesTitle': 'الحلقات',

    'epg.title': 'دليل البرامج',
    'epg.channel': 'القناة',
    'epg.watch': 'مشاهدة',
    'epg.close': 'إغلاق',
    'epg.emptyTitle': 'لا يتوفر دليل برامج',
    'epg.emptyText': 'يُنزَّل الدليل مرة يوميًا ويشمل فقط القنوات التي تنشر جدولها.',
    'epg.withGuide': '{n} قناة لها دليل',
    'epg.now': 'يعرض الآن:',
    'epg.okWatch': 'OK • مشاهدة القناة',
    'epg.minutes': '{n} دقيقة',

    'mv.title': 'العرض المتعدد',
    'mv.hintSound': 'تبديل الصوت',
    'mv.hintFull': 'ملء الشاشة',
    'mv.hintBack': 'رجوع',
    'mv.dual': 'شاشتان (1×2)',
    'mv.quad': 'أربع شاشات (2×2)',
    'mv.feed': 'القناة {n}',
    'mv.soundOn': 'الصوت مفعّل'
  }
};

export const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'ar', label: 'العربية' }
];

function initialLanguage() {
  // "?lang=ar" in the address overrides the saved choice for one page load (used for layout checks).
  try {
    const requested = new URLSearchParams(window.location.search).get('lang');
    if (requested === 'ar' || requested === 'en') return requested;
  } catch (e) {}
  return storageService.getSettings().language === 'ar' ? 'ar' : 'en';
}

let language = initialLanguage();

export function getLanguage() {
  return language;
}

export function isRtl() {
  return language === 'ar';
}

/** Label for `key`, with {placeholders} filled from `vars`. Falls back to English, then the key. */
export function t(key, vars = {}) {
  const text = STRINGS[language][key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] !== undefined ? String(vars[name]) : ''));
}

/** The variant of a two-language field that matches the interface: pick(item.title, item.titleAr). */
export function pick(english, arabic) {
  return language === 'ar' ? arabic || english : english || arabic;
}

let regionNames = null;
/** Country name in the interface language, from its two-letter code. */
export function countryName(code, fallback = '') {
  if (!code || code === 'all') return fallback;
  if (language !== 'ar') return fallback || code;
  try {
    if (!regionNames && typeof Intl !== 'undefined' && Intl.DisplayNames) {
      regionNames = new Intl.DisplayNames(['ar'], { type: 'region' });
    }
    return (regionNames && regionNames.of(String(code).toUpperCase())) || fallback || code;
  } catch (e) {
    return fallback || code;
  }
}

/** Set the page language and direction. Called once at start-up. */
export function applyLanguage() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
}

/** Save a new language and reload so every screen uses it. */
export function setLanguage(next) {
  if (next !== 'en' && next !== 'ar') return;
  storageService.saveSettings({ language: next });
  language = next;
  if (typeof window !== 'undefined' && window.location) window.location.reload();
}

/** Clock time in the interface language, with Western digits: "11:12 PM" / "11:12 م". */
export function formatClock(date) {
  const locale = language === 'ar' ? 'ar-u-nu-latn' : undefined;
  try {
    return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

export const __testing = { STRINGS };
