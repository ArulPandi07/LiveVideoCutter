/**
 * Live Video Cutter Studio - Master Frontend Controller
 * Supports HLS (.m3u8), MPEG-DASH (.mpd), Direct MP4/WebM, and YouTube Live.
 * Provides frame-accurate scrubbing, in/out trimming, live recording, and lossless FFmpeg cuts.
 */

(function () {
    'use strict';

    // State
    const state = {
        video: null,
        hls: null,
        dashPlayer: null,
        ytPlayer: null,
        isYtReady: false,
        ytTimeInterval: null,
        currentUrl: '',
        resolvedStreamUrl: '',
        streamType: 'hls', // 'hls', 'dash', 'direct', 'youtube'
        isLive: true,
        duration: 0,
        currentTime: 0,
        inPoint: null,
        outPoint: null,
        isRecording: false,
        recSessionId: null,
        recTimerInterval: null,
        recStartTime: null,
        fps: 30, // Default frame rate for frame step calculations
        destinationFolder: '',
        serverDefaultFolder: '',
        localDirHandle: null,
        isRemoteHost: !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname),
        isScrubbing: false,
        watchdogTimer: null,
        hasTriedProxy: false
    };

    // DOM Elements Cache
    const el = {};

    function initElements() {
        el.video = document.getElementById('studioVideoPlayer');
        el.videoContainer = document.getElementById('videoContainer');
        el.youtubeEmbedContainer = document.getElementById('youtubeEmbedContainer');
        el.videoLoaderOverlay = document.getElementById('videoLoaderOverlay');
        el.loaderMessage = document.getElementById('loaderMessage');
        el.videoErrorOverlay = document.getElementById('videoErrorOverlay');
        el.errorTitle = document.getElementById('errorTitle');
        el.errorDescription = document.getElementById('errorDescription');
        el.btnRetryProxy = document.getElementById('btnRetryProxy');
        el.btnDismissError = document.getElementById('btnDismissError');
        el.btnCenterPlay = document.getElementById('btnCenterPlay');

        // Inputs
        el.streamUrlInput = document.getElementById('streamUrlInput');
        el.btnPasteUrl = document.getElementById('btnPasteUrl');
        el.btnLoadStream = document.getElementById('btnLoadStream');
        el.btnPresets = document.getElementById('btnPresets');
        el.presetsMenu = document.getElementById('presetsMenu');
        el.destFolderInput = document.getElementById('destFolderInput');
        el.btnPickLocalFolder = document.getElementById('btnPickLocalFolder');
        el.btnVerifyFolder = document.getElementById('btnVerifyFolder');
        el.btnOpenFolder = document.getElementById('btnOpenFolder');
        if (el.destFolderInput) {
            state.serverDefaultFolder = el.destFolderInput.getAttribute('data-server-default') || el.destFolderInput.value.trim();
        }
        el.folderStatusBar = document.getElementById('folderStatusBar');
        el.folderStatusText = document.getElementById('folderStatusText');
        el.folderSpaceBadge = document.getElementById('folderSpaceBadge');
        el.folderQuickLinks = document.getElementById('folderQuickLinks');

        // Theme and Palette controls
        el.btnThemeDropdown = document.getElementById('btnThemeDropdown');
        el.themeMenu = document.getElementById('themeMenu');
        el.themeCurrentLabel = document.getElementById('themeCurrentLabel');

        // Video Header Info
        el.streamTitleDisplay = document.getElementById('streamTitleDisplay');
        el.streamTypeBadge = document.getElementById('streamTypeBadge');
        el.streamResolutionBadge = document.getElementById('streamResolutionBadge');
        el.streamLiveBadge = document.getElementById('streamLiveBadge');
        el.liveStatusLabel = document.getElementById('liveStatusLabel');

        // Player Controls
        el.btnPlayPause = document.getElementById('btnPlayPause');
        el.iconPlay = document.getElementById('iconPlay');
        el.iconPause = document.getElementById('iconPause');
        el.btnSeekMinus10 = document.getElementById('btnSeekMinus10');
        el.btnSeekMinus5 = document.getElementById('btnSeekMinus5');
        el.btnSeekMinus1 = document.getElementById('btnSeekMinus1');
        el.btnPrevFrame = document.getElementById('btnPrevFrame');
        el.btnNextFrame = document.getElementById('btnNextFrame');
        el.btnSeekPlus1 = document.getElementById('btnSeekPlus1');
        el.btnSeekPlus5 = document.getElementById('btnSeekPlus5');
        el.btnSeekPlus10 = document.getElementById('btnSeekPlus10');
        el.btnGoLive = document.getElementById('btnGoLive');

        // Scrubber
        el.timelineTrack = document.getElementById('timelineTrack');
        el.timelineBuffer = document.getElementById('timelineBuffer');
        el.timelineCutRange = document.getElementById('timelineCutRange');
        el.timelineProgress = document.getElementById('timelineProgress');
        el.timelineInMarker = document.getElementById('timelineInMarker');
        el.timelineOutMarker = document.getElementById('timelineOutMarker');
        el.timelineHandle = document.getElementById('timelineHandle');
        el.timelineTooltip = document.getElementById('timelineTooltip');

        // Timecode & Extras
        el.currentTimecode = document.getElementById('currentTimecode');
        el.durationTimecode = document.getElementById('durationTimecode');
        el.btnSpeed = document.getElementById('btnSpeed');
        el.speedLabel = document.getElementById('speedLabel');
        el.speedMenu = document.getElementById('speedMenu');
        el.btnVolume = document.getElementById('btnVolume');
        el.iconVolumeHigh = document.getElementById('iconVolumeHigh');
        el.iconVolumeMute = document.getElementById('iconVolumeMute');
        el.volumeSlider = document.getElementById('volumeSlider');
        el.btnFullscreen = document.getElementById('btnFullscreen');
        el.iconEnterFs = document.getElementById('iconEnterFs');
        el.iconExitFs = document.getElementById('iconExitFs');

        // Cutting Tab
        el.tabMarkCut = document.getElementById('tabMarkCut');
        el.tabLiveRecord = document.getElementById('tabLiveRecord');
        el.contentMarkCut = document.getElementById('contentMarkCut');
        el.contentLiveRecord = document.getElementById('contentLiveRecord');

        el.markStartDisplay = document.getElementById('markStartDisplay');
        el.markEndDisplay = document.getElementById('markEndDisplay');
        el.btnSetStart = document.getElementById('btnSetStart');
        el.btnSetEnd = document.getElementById('btnSetEnd');
        el.cutDurationValue = document.getElementById('cutDurationValue');
        el.btnPreviewCut = document.getElementById('btnPreviewCut');
        el.btnClearMarks = document.getElementById('btnClearMarks');
        el.customFileNameInput = document.getElementById('customFileNameInput');
        el.chkAccurateCut = document.getElementById('chkAccurateCut');
        el.btnExecuteCut = document.getElementById('btnExecuteCut');
        el.btnCutText = document.getElementById('btnCutText');

        // Live Record Tab
        el.recStatusBadge = document.getElementById('recStatusBadge');
        el.recStatusText = document.getElementById('recStatusText');
        el.recTimerDisplay = document.getElementById('recTimerDisplay');
        el.btnStartRecord = document.getElementById('btnStartRecord');
        el.btnStopRecord = document.getElementById('btnStopRecord');

        // Progress & History
        el.cutProgressCard = document.getElementById('cutProgressCard');
        el.progressStatusLabel = document.getElementById('progressStatusLabel');
        el.progressPercentLabel = document.getElementById('progressPercentLabel');
        el.progressDetailText = document.getElementById('progressDetailText');
        el.cutsListContainer = document.getElementById('cutsListContainer');
        el.emptyCutsPlaceholder = document.getElementById('emptyCutsPlaceholder');
        el.btnClearHistory = document.getElementById('btnClearHistory');

        // Modals
        el.btnShortcutsModal = document.getElementById('btnShortcutsModal');
        el.shortcutsModal = document.getElementById('shortcutsModal');
        el.closeShortcutsBtn = document.getElementById('closeShortcutsBtn');
        el.clipPreviewModal = document.getElementById('clipPreviewModal');
        el.closeClipPreviewBtn = document.getElementById('closeClipPreviewBtn');
        el.previewVideoElement = document.getElementById('previewVideoElement');
        el.previewClipTitle = document.getElementById('previewClipTitle');
        el.previewClipDetails = document.getElementById('previewClipDetails');
        el.toastContainer = document.getElementById('toastContainer');

        state.video = el.video;
    }

    // ---------------- Video Playback Engine ---------------- //

    async function loadStream(url, customTitle = null) {
        if (!url || !url.trim()) {
            showToast('Please enter a valid video stream URL', 'error');
            return;
        }

        url = url.trim();
        state.currentUrl = url;
        state.hasTriedProxy = false;

        // Reset previous player state immediately
        destroyPlayers();
        clearMarks();
        hideError();
        showLoader('Checking stream source...');

        // Watchdog: If nothing plays within 10s, avoid hanging forever
        clearTimeout(state.watchdogTimer);
        state.watchdogTimer = setTimeout(() => {
            if (el.videoLoaderOverlay.style.display !== 'none') {
                hideLoader();
                showError('Stream Connection Timeout', 'Stream source took too long to respond. The stream may be offline, rate-limited, or geo-blocked.');
            }
        }, 10000);

        try {
            // Call backend API to resolve stream format & validate
            const resp = await fetch('/api/stream/resolve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: url })
            });

            if (!resp.ok) {
                throw new Error(`Server returned ${resp.status}: ${resp.statusText}`);
            }

            const data = await resp.json();
            if (!data.success && !data.streamUrl) {
                throw new Error(data.errorMessage || 'Unable to resolve live stream URL.');
            }

            state.resolvedStreamUrl = data.streamUrl || url;
            state.streamType = data.streamType || 'hls';
            state.isLive = data.isLive !== false;

            const displayTitle = customTitle || data.title || 'Live Stream';
            el.streamTitleDisplay.textContent = displayTitle;
            el.streamTypeBadge.textContent = state.streamType.toUpperCase();

            // Route to appropriate player engine
            // If the stream was resolved to a direct stream or HLS (even from a YouTube URL), play it cleanly in HTML5 video player!
            if (state.resolvedStreamUrl && state.resolvedStreamUrl.startsWith('http') && !state.resolvedStreamUrl.includes('youtube.com/watch') && !state.resolvedStreamUrl.includes('youtu.be/')) {
                if (state.streamType === 'dash' || state.resolvedStreamUrl.includes('.mpd')) {
                    initDashPlayer(state.resolvedStreamUrl);
                } else {
                    initHlsOrNativePlayer(state.resolvedStreamUrl);
                }
            } else if (state.streamType === 'youtube' || url.includes('youtube.com') || url.includes('youtu.be')) {
                initYouTubePlayer(url);
            } else if (state.streamType === 'dash') {
                initDashPlayer(state.resolvedStreamUrl);
            } else {
                initHlsOrNativePlayer(state.resolvedStreamUrl);
            }
        } catch (err) {
            console.error('Stream load error:', err);
            clearTimeout(state.watchdogTimer);
            hideLoader();
            showError('Unable to Load Live Stream', err.message);
        }
    }

    function initHlsOrNativePlayer(streamUrl) {
        destroyPlayers();
        el.youtubeEmbedContainer.style.display = 'none';
        el.video.style.display = 'block';

        showLoader('Connecting to Live HLS stream...');

        if (window.Hls && Hls.isSupported()) {
            const hls = new Hls({
                enableWorker: true,
                lowLatencyMode: true,
                backBufferLength: 90,
                liveSyncDurationCount: 3,
                liveMaxLatencyDurationCount: 10,
                fragLoadingTimeOut: 12000,
                manifestLoadingTimeOut: 12000
            });

            hls.loadSource(streamUrl);
            hls.attachMedia(el.video);

            hls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
                clearTimeout(state.watchdogTimer);
                hideLoader();
                el.video.play().catch(() => showCenterPlay());
                if (data.levels && data.levels.length > 0) {
                    const highest = data.levels[data.levels.length - 1];
                    if (highest.height) {
                        el.streamResolutionBadge.textContent = `${highest.height}p`;
                    }
                }
                showToast('Live HLS stream connected', 'success');
            });

            hls.on(Hls.Events.ERROR, (event, data) => {
                console.warn('HLS Event:', data);
                if (data.fatal) {
                    clearTimeout(state.watchdogTimer);
                    hideLoader();
                    switch (data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                            if (!state.hasTriedProxy) {
                                state.hasTriedProxy = true;
                                console.log('CORS/Network error: Automatically trying built-in stream proxy...');
                                showToast('Connecting via Stream Proxy (Bypassing CORS)...', 'info');
                                hls.destroy();
                                const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(streamUrl)}`;
                                initHlsOrNativePlayer(proxyUrl);
                            } else {
                                let errorMsg = 'Failed to fetch stream segments. The broadcaster may be offline, rate-limited, or geoblocked.';
                                if (streamUrl.includes('fancode.com') || streamUrl.includes('hotstar.com') || (data.response && data.response.status === 403)) {
                                    errorMsg = 'This stream is protected by Cloud CDN token signing (Google Edge Cache: Unsigned request rejected / 403 Forbidden). You must copy the FULL .m3u8 URL with its ?token=... or ?hdnts=... parameter from DevTools (F12 > Network).';
                                }
                                showError('Stream Access Denied (Token Required)', errorMsg);
                                hls.destroy();
                            }
                            break;
                        case Hls.ErrorTypes.MEDIA_ERROR:
                            hls.recoverMediaError();
                            break;
                        default:
                            showError('Stream Error', 'Could not decode stream format. Please verify the URL.');
                            hls.destroy();
                            break;
                    }
                }
            });

            state.hls = hls;
        } else if (el.video.canPlayType('application/vnd.apple.mpegurl')) {
            // Native Safari / iOS HLS
            el.video.src = streamUrl;
            el.video.addEventListener('loadedmetadata', () => {
                clearTimeout(state.watchdogTimer);
                hideLoader();
                el.video.play().catch(showCenterPlay);
                showToast('Playing stream natively', 'success');
            }, { once: true });
        } else {
            // Direct MP4 or standard HTML5 video
            el.video.src = streamUrl;
            el.video.addEventListener('loadedmetadata', () => {
                clearTimeout(state.watchdogTimer);
                hideLoader();
                el.video.play().catch(showCenterPlay);
            }, { once: true });
        }
    }

    function initDashPlayer(streamUrl) {
        destroyPlayers();
        el.youtubeEmbedContainer.style.display = 'none';
        el.video.style.display = 'block';

        showLoader('Connecting to MPEG-DASH stream...');

        if (window.dashjs) {
            const player = dashjs.MediaPlayer().create();
            player.initialize(el.video, streamUrl, true);
            player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
                clearTimeout(state.watchdogTimer);
                hideLoader();
                showToast('MPEG-DASH stream initialized', 'success');
            });
            player.on(dashjs.MediaPlayer.events.ERROR, (e) => {
                clearTimeout(state.watchdogTimer);
                hideLoader();
                showError('DASH Playback Error', e.error ? e.error.message : 'Failed to decode DASH stream.');
            });
            state.dashPlayer = player;
        } else {
            initHlsOrNativePlayer(streamUrl);
        }
    }

    // ---------------- YouTube Official IFrame Player ---------------- //

    function initYouTubePlayer(url) {
        destroyPlayers();
        el.video.style.display = 'none';
        el.youtubeEmbedContainer.style.display = 'block';

        const videoId = extractYouTubeId(url);
        if (!videoId) {
            clearTimeout(state.watchdogTimer);
            hideLoader();
            showError('Invalid YouTube Link', 'Could not parse a valid YouTube video ID from the provided URL.');
            return;
        }

        showLoader('Loading YouTube Live Player...');

        // Ensure YouTube IFrame API script is available
        if (!window.YT) {
            const tag = document.createElement('script');
            tag.src = 'https://www.youtube.com/iframe_api';
            const firstScriptTag = document.getElementsByTagName('script')[0];
            firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

            window.onYouTubeIframeAPIReady = () => {
                createYTInstance(videoId);
            };
        } else {
            createYTInstance(videoId);
        }
    }

    function createYTInstance(videoId) {
        el.youtubeEmbedContainer.innerHTML = '<div id="ytPlayerDiv"></div>';

        state.ytPlayer = new YT.Player('ytPlayerDiv', {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                autoplay: 1,
                controls: 1,
                modestbranding: 1,
                rel: 0,
                enablejsapi: 1,
                origin: window.location.origin
            },
            events: {
                onReady: (event) => {
                    clearTimeout(state.watchdogTimer);
                    hideLoader();
                    state.isYtReady = true;
                    event.target.playVideo();
                    showToast('YouTube stream loaded', 'success');
                    startYtTimeTracking();
                },
                onError: (event) => {
                    clearTimeout(state.watchdogTimer);
                    hideLoader();
                    let errMsg = 'YouTube video is unavailable or cannot be embedded.';
                    if (event.data === 100 || event.data === 2) {
                        errMsg = 'This YouTube video or live stream does not exist or has been removed (404 Not Found).';
                    } else if (event.data === 101 || event.data === 150) {
                        errMsg = 'The owner of this live stream does not allow embedding outside YouTube.';
                    }
                    showError('YouTube Stream Unavailable', errMsg);
                },
                onStateChange: (event) => {
                    if (event.data === YT.PlayerState.PLAYING) {
                        hideLoader();
                        hideCenterPlay();
                        updateLiveBadge(true);
                    } else if (event.data === YT.PlayerState.PAUSED) {
                        showCenterPlay();
                    }
                }
            }
        });
    }

    function startYtTimeTracking() {
        clearInterval(state.ytTimeInterval);
        state.ytTimeInterval = setInterval(() => {
            if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.getCurrentTime === 'function') {
                const cur = state.ytPlayer.getCurrentTime() || 0;
                const dur = state.ytPlayer.getDuration() || 0;
                state.currentTime = cur;
                state.duration = dur;

                el.currentTimecode.textContent = formatTimecode(cur);
                el.durationTimecode.textContent = dur > 0 ? formatTimecode(dur) : 'LIVE';

                if (dur > 0 && !state.isScrubbing) {
                    const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
                    el.timelineProgress.style.width = `${pct}%`;
                    el.timelineHandle.style.left = `${pct}%`;
                }
            }
        }, 250);
    }

    function extractYouTubeId(url) {
        const reg = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
        const match = url.match(reg);
        return (match && match[2].length === 11) ? match[2] : null;
    }

    function destroyPlayers() {
        clearTimeout(state.watchdogTimer);
        clearInterval(state.ytTimeInterval);

        if (state.hls) {
            state.hls.destroy();
            state.hls = null;
        }
        if (state.dashPlayer) {
            state.dashPlayer.reset();
            state.dashPlayer = null;
        }
        if (state.ytPlayer && typeof state.ytPlayer.destroy === 'function') {
            try { state.ytPlayer.destroy(); } catch { }
            state.ytPlayer = null;
            state.isYtReady = false;
        }

        el.youtubeEmbedContainer.innerHTML = '';
        el.youtubeEmbedContainer.style.display = 'none';
        el.video.pause();
        el.video.removeAttribute('src');
        el.video.load();
    }

    // ---------------- Video Controls & Time Navigation ---------------- //

    function getCurrentTime() {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.getCurrentTime === 'function') {
            return state.ytPlayer.getCurrentTime() || 0;
        }
        return el.video.currentTime || 0;
    }

    function setCurrentTime(time) {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.seekTo === 'function') {
            state.ytPlayer.seekTo(time, true);
        } else if (el.video) {
            el.video.currentTime = time;
        }
    }

    function togglePlay() {
        if (state.ytPlayer && state.isYtReady) {
            const ytState = state.ytPlayer.getPlayerState();
            if (ytState === YT.PlayerState.PLAYING) {
                state.ytPlayer.pauseVideo();
                showCenterPlay();
            } else {
                state.ytPlayer.playVideo();
                hideCenterPlay();
            }
            return;
        }

        if (el.video.paused || el.video.ended) {
            el.video.play().then(hideCenterPlay).catch(console.warn);
        } else {
            el.video.pause();
            showCenterPlay();
        }
    }

    function seekRelative(seconds) {
        const cur = getCurrentTime();
        const total = getEffectiveDuration();
        const target = Math.max(0, total > 0 ? Math.min(total, cur + seconds) : cur + seconds);
        setCurrentTime(target);
        updateScrubberUI();
        showToast(`Seek ${seconds > 0 ? '+' : ''}${seconds}s`, 'info', 1000);
    }

    function stepFrame(frames) {
        if (state.ytPlayer && state.isYtReady) {
            state.ytPlayer.pauseVideo();
            showCenterPlay();
        } else if (el.video && !el.video.paused) {
            el.video.pause();
            showCenterPlay();
        }
        const delta = (1 / state.fps) * frames;
        const cur = getCurrentTime();
        const total = getEffectiveDuration();
        const target = Math.max(0, total > 0 ? Math.min(total, cur + delta) : cur + delta);
        setCurrentTime(target);
        updateScrubberUI();
        showToast(`Frame ${frames > 0 ? '+' : ''}${frames}`, 'info', 800);
    }

    function goToLive() {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.getDuration === 'function') {
            const dur = state.ytPlayer.getDuration();
            if (dur > 0) state.ytPlayer.seekTo(dur - 1, true);
            state.ytPlayer.playVideo();
            updateLiveBadge(true);
            showToast('Jumped to Live Edge', 'success');
            return;
        }

        if (!el.video) return;

        if (state.hls && state.hls.liveSyncPosition) {
            el.video.currentTime = state.hls.liveSyncPosition;
        } else if (el.video.seekable && el.video.seekable.length > 0) {
            el.video.currentTime = el.video.seekable.end(el.video.seekable.length - 1) - 0.5;
        } else if (el.video.duration && isFinite(el.video.duration)) {
            el.video.currentTime = el.video.duration - 1;
        }

        if (el.video.paused) {
            el.video.play().catch(() => {});
        }

        updateLiveBadge(true);
        showToast('Jumped to Live Edge', 'success');
    }

    function getEffectiveDuration() {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.getDuration === 'function') {
            return state.ytPlayer.getDuration() || 0;
        }
        if (el.video.seekable && el.video.seekable.length > 0) {
            return el.video.seekable.end(el.video.seekable.length - 1);
        }
        return isFinite(el.video.duration) ? el.video.duration : 0;
    }

    function updateLiveBadge(isAtLive) {
        if (isAtLive) {
            el.streamLiveBadge.className = 'live-status-pill live';
            el.liveStatusLabel.textContent = 'LIVE';
            el.btnGoLive.classList.add('active-live');
        } else {
            el.streamLiveBadge.className = 'live-status-pill behind';
            const behind = Math.round(getEffectiveDuration() - getCurrentTime());
            el.liveStatusLabel.textContent = behind > 0 ? `-${formatDurationShort(behind)}` : 'REWOUND';
            el.btnGoLive.classList.remove('active-live');
        }
    }

    function updateScrubberUI() {
        const current = getCurrentTime();
        const total = getEffectiveDuration();

        el.currentTimecode.textContent = formatTimecode(current);
        el.durationTimecode.textContent = total > 0 ? formatTimecode(total) : 'LIVE';

        if (total > 0 && !state.isScrubbing) {
            const pct = Math.min(100, Math.max(0, (current / total) * 100));
            el.timelineProgress.style.width = `${pct}%`;
            el.timelineHandle.style.left = `${pct}%`;
        }

        // Buffer bar
        if (el.video.buffered && el.video.buffered.length > 0 && total > 0) {
            const bufferedEnd = el.video.buffered.end(el.video.buffered.length - 1);
            const bufPct = Math.min(100, Math.max(0, (bufferedEnd / total) * 100));
            el.timelineBuffer.style.width = `${bufPct}%`;
        }

        // Live edge sync check
        const behind = total - current;
        updateLiveBadge(behind <= 3.5);
    }

    function setSpeed(rate) {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.setPlaybackRate === 'function') {
            state.ytPlayer.setPlaybackRate(rate);
        } else if (el.video) {
            el.video.playbackRate = rate;
        }
        el.speedLabel.textContent = `${rate}x`;
        el.speedMenu.style.display = 'none';
        showToast(`Speed set to ${rate}x`, 'info');
    }

    function toggleMute() {
        if (state.ytPlayer && state.isYtReady) {
            if (state.ytPlayer.isMuted()) {
                state.ytPlayer.unMute();
                el.iconVolumeHigh.style.display = 'block';
                el.iconVolumeMute.style.display = 'none';
            } else {
                state.ytPlayer.mute();
                el.iconVolumeHigh.style.display = 'none';
                el.iconVolumeMute.style.display = 'block';
            }
            return;
        }

        if (!el.video) return;
        el.video.muted = !el.video.muted;
        if (el.video.muted) {
            el.iconVolumeHigh.style.display = 'none';
            el.iconVolumeMute.style.display = 'block';
            el.volumeSlider.value = 0;
        } else {
            el.iconVolumeHigh.style.display = 'block';
            el.iconVolumeMute.style.display = 'none';
            el.volumeSlider.value = el.video.volume || 1;
        }
    }

    function setVolume(val) {
        if (state.ytPlayer && state.isYtReady && typeof state.ytPlayer.setVolume === 'function') {
            state.ytPlayer.setVolume(val * 100);
            return;
        }
        if (!el.video) return;
        el.video.volume = val;
        el.video.muted = val <= 0;
        if (el.video.muted) {
            el.iconVolumeHigh.style.display = 'none';
            el.iconVolumeMute.style.display = 'block';
        } else {
            el.iconVolumeHigh.style.display = 'block';
            el.iconVolumeMute.style.display = 'none';
        }
    }

    function toggleFullscreen() {
        const container = el.videoContainer;
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
            if (container.requestFullscreen) {
                container.requestFullscreen();
            } else if (container.webkitRequestFullscreen) {
                container.webkitRequestFullscreen();
            } else if (el.video.webkitEnterFullscreen) {
                el.video.webkitEnterFullscreen();
            }
            el.iconEnterFs.style.display = 'none';
            el.iconExitFs.style.display = 'block';
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            }
            el.iconEnterFs.style.display = 'block';
            el.iconExitFs.style.display = 'none';
        }
    }

    // ---------------- Cutting Studio & Marks (In / Out) ---------------- //

    function setStartMark() {
        const cur = getCurrentTime();
        state.inPoint = cur;
        el.markStartDisplay.textContent = formatTimecode(cur);

        if (state.outPoint !== null && state.outPoint <= state.inPoint) {
            state.outPoint = null;
            el.markEndDisplay.textContent = '--:--:--.---';
        }

        updateCutRangeUI();
        showToast(`Start Mark Set: ${formatTimecode(cur)}`, 'success');
    }

    function setEndMark() {
        const cur = getCurrentTime();
        if (state.inPoint !== null && cur <= state.inPoint) {
            showToast('End Mark must be after Start Mark', 'error');
            return;
        }

        state.outPoint = cur;
        el.markEndDisplay.textContent = formatTimecode(cur);
        updateCutRangeUI();
        showToast(`End Mark Set: ${formatTimecode(cur)}`, 'success');
    }

    function clearMarks() {
        state.inPoint = null;
        state.outPoint = null;
        el.markStartDisplay.textContent = '--:--:--.---';
        el.markEndDisplay.textContent = '--:--:--.---';
        el.cutDurationValue.textContent = '00:00:00.000 (0s)';
        el.timelineCutRange.style.display = 'none';
        el.timelineInMarker.style.display = 'none';
        el.timelineOutMarker.style.display = 'none';
        el.btnPreviewCut.disabled = true;
        el.btnExecuteCut.disabled = true;
        el.btnCutText.textContent = 'Cut & Save to Destination Folder';
    }

    function updateCutRangeUI() {
        const total = getEffectiveDuration();
        if (state.inPoint !== null && total > 0) {
            const inPct = (state.inPoint / total) * 100;
            el.timelineInMarker.style.left = `${inPct}%`;
            el.timelineInMarker.style.display = 'block';

            if (state.outPoint !== null) {
                const outPct = (state.outPoint / total) * 100;
                el.timelineOutMarker.style.left = `${outPct}%`;
                el.timelineOutMarker.style.display = 'block';

                el.timelineCutRange.style.left = `${inPct}%`;
                el.timelineCutRange.style.width = `${outPct - inPct}%`;
                el.timelineCutRange.style.display = 'block';

                const dur = state.outPoint - state.inPoint;
                el.cutDurationValue.textContent = `${formatTimecode(dur)} (${dur.toFixed(1)}s)`;
                el.btnPreviewCut.disabled = false;
                el.btnExecuteCut.disabled = false;
                el.btnCutText.textContent = `Cut & Save (${dur.toFixed(1)}s) to Destination Folder`;
            } else {
                el.timelineOutMarker.style.display = 'none';
                el.timelineCutRange.style.display = 'none';
                el.btnPreviewCut.disabled = true;
                el.btnExecuteCut.disabled = true;
            }
        }
    }

    function previewCut() {
        if (state.inPoint === null || state.outPoint === null) return;
        setCurrentTime(state.inPoint);
        togglePlay();

        const checkInterval = setInterval(() => {
            const cur = getCurrentTime();
            if (cur >= state.outPoint) {
                clearInterval(checkInterval);
                if (state.ytPlayer && state.isYtReady) {
                    state.ytPlayer.pauseVideo();
                } else if (el.video) {
                    el.video.pause();
                }
                showCenterPlay();
                showToast('Cut preview complete', 'info');
            }
        }, 150);
    }

    async function executeCut() {
        if (state.inPoint === null || state.outPoint === null) {
            showToast('Please set both Start and End marks first', 'error');
            return;
        }

        const destFolder = getServerDestinationFolder();
        if (!destFolder) {
            showToast('Please specify a destination folder', 'error');
            el.destFolderInput.focus();
            return;
        }

        const customName = el.customFileNameInput.value.trim();
        const accurate = el.chkAccurateCut.checked;

        // Visual feedback
        el.btnExecuteCut.disabled = true;
        el.cutProgressCard.style.display = 'flex';
        el.progressStatusLabel.textContent = 'Trimming video segment...';
        el.progressDetailText.textContent = accurate ? 'Re-encoding frame-accurate cut...' : 'Losslessly cutting stream with FFmpeg...';

        try {
            const reqBody = {
                streamUrl: state.currentUrl,
                startSeconds: state.inPoint,
                endSeconds: state.outPoint,
                destinationFolder: destFolder,
                outputFileName: customName || null,
                accurateCut: accurate
            };

            const resp = await fetch('/api/stream/cut', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reqBody)
            });

            const data = await resp.json();
            el.cutProgressCard.style.display = 'none';
            el.btnExecuteCut.disabled = false;

            if (data.success) {
                loadHistory();
                await deliverClipToLocalDevice(data.outputFilePath, data.outputFileName);
            } else {
                showToast(`Cut failed: ${data.errorMessage}`, 'error', 6000);
            }
        } catch (err) {
            el.cutProgressCard.style.display = 'none';
            el.btnExecuteCut.disabled = false;
            showToast(`Cutting error: ${err.message}`, 'error', 6000);
        }
    }

    // ---------------- Live Stream Recorder ---------------- //

    async function startLiveRecord() {
        const destFolder = getServerDestinationFolder();
        const streamUrl = state.resolvedStreamUrl || state.currentUrl;

        if (!streamUrl) {
            showToast('Load a live stream before recording', 'error');
            return;
        }

        try {
            const resp = await fetch('/api/stream/live-record/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    streamUrl: streamUrl,
                    destinationFolder: destFolder
                })
            });

            const data = await resp.json();
            if (data.isRecording) {
                state.isRecording = true;
                state.recSessionId = data.sessionId;
                state.recStartTime = Date.now();

                el.recStatusBadge.className = 'rec-badge recording';
                el.recStatusText.textContent = 'RECORDING LIVE';
                el.btnStartRecord.style.display = 'none';
                el.btnStopRecord.style.display = 'flex';

                state.recTimerInterval = setInterval(updateRecordTimer, 1000);
                showToast('Live stream recording started', 'success');
            } else {
                showToast(`Could not start recording: ${data.errorMessage}`, 'error');
            }
        } catch (err) {
            showToast(`Recording error: ${err.message}`, 'error');
        }
    }

    async function stopLiveRecord() {
        if (!state.recSessionId) return;

        clearInterval(state.recTimerInterval);
        state.recTimerInterval = null;

        try {
            const resp = await fetch('/api/stream/live-record/stop', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId: state.recSessionId })
            });

            const data = await resp.json();
            state.isRecording = false;
            state.recSessionId = null;

            el.recStatusBadge.className = 'rec-badge';
            el.recStatusText.textContent = 'STANDBY';
            el.btnStartRecord.style.display = 'flex';
            el.btnStopRecord.style.display = 'none';
            el.recTimerDisplay.textContent = '00:00:00';

            if (!data.errorMessage && data.fileSizeBytes > 1024) {
                loadHistory();
                await deliverClipToLocalDevice(data.outputFilePath, data.outputFileName);
            } else {
                showToast(data.errorMessage || 'Recording failed to save video data', 'error', 5000);
            }
        } catch (err) {
            showToast(`Error stopping recording: ${err.message}`, 'error');
        }
    }

    function updateRecordTimer() {
        if (!state.recStartTime) return;
        const elapsedSec = Math.floor((Date.now() - state.recStartTime) / 1000);
        el.recTimerDisplay.textContent = formatDuration(elapsedSec);
    }

    // ---------------- Destination Folder & Local PC Folder Delivery ---------------- //

    function getServerDestinationFolder() {
        const typed = el.destFolderInput ? el.destFolderInput.value.trim() : '';
        if (state.localDirHandle || typed.startsWith('Local PC:')) {
            return state.serverDefaultFolder || '/app/CapturedVideos';
        }
        // If hosted remotely on Linux cloud and user typed a Windows C:\ path, redirect safely to server buffer
        if (state.isRemoteHost && /^[A-Za-z]:[\\/]/.test(typed)) {
            return state.serverDefaultFolder || '/app/CapturedVideos';
        }
        return typed || state.serverDefaultFolder;
    }

    async function pickLocalPcFolder() {
        if (!('showDirectoryPicker' in window)) {
            showToast('Direct folder selection requires Chrome/Edge on desktop. Cut videos will auto-download to your Downloads folder!', 'info', 6000);
            return;
        }
        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
            state.localDirHandle = dirHandle;
            el.destFolderInput.value = `Local PC: ${dirHandle.name}`;
            el.destFolderInput.readOnly = true;
            if (el.folderSpaceBadge) el.folderSpaceBadge.textContent = 'PC Linked';
            showToast(`Linked local PC folder: "${dirHandle.name}". Cuts will save straight to your computer!`, 'success', 5000);
        } catch (err) {
            if (err && err.name !== 'AbortError') {
                showToast(`Could not open folder picker: ${err.message}`, 'error');
            }
        }
    }

    function triggerBrowserDownload(serverFilePath, fileName) {
        const url = `/api/video/download?filePath=${encodeURIComponent(serverFilePath)}`;
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'cut_video.mp4';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    async function deliverClipToLocalDevice(serverFilePath, fileName) {
        if (state.localDirHandle) {
            try {
                let perm = await state.localDirHandle.queryPermission({ mode: 'readwrite' });
                if (perm !== 'granted') {
                    perm = await state.localDirHandle.requestPermission({ mode: 'readwrite' });
                }
                if (perm === 'granted') {
                    showToast(`Saving "${fileName}" directly to "${state.localDirHandle.name}"...`, 'info', 3000);
                    const dlResp = await fetch(`/api/video/download?filePath=${encodeURIComponent(serverFilePath)}`);
                    if (!dlResp.ok) throw new Error(`HTTP ${dlResp.status}`);

                    const fileHandle = await state.localDirHandle.getFileHandle(fileName, { create: true });
                    const writable = await fileHandle.createWritable();
                    if (dlResp.body && dlResp.body.pipeTo) {
                        await dlResp.body.pipeTo(writable);
                    } else {
                        const blob = await dlResp.blob();
                        await writable.write(blob);
                        await writable.close();
                    }
                    showToast(`Saved directly to PC folder "${state.localDirHandle.name}\\${fileName}"!`, 'success', 6000);
                    return;
                }
            } catch (err) {
                showToast(`Local folder write failed (${err.message}). Downloading via browser instead...`, 'warning', 5000);
            }
        }

        if (state.isRemoteHost) {
            triggerBrowserDownload(serverFilePath, fileName);
            showToast(`Cut ready & downloading to your device: ${fileName}`, 'success', 5000);
        } else {
            showToast(`Video cut saved successfully: ${fileName}`, 'success', 5000);
        }
    }

    async function verifyDestinationFolder() {
        if (state.localDirHandle) {
            try {
                const perm = await state.localDirHandle.requestPermission({ mode: 'readwrite' });
                if (perm === 'granted') {
                    showToast(`Local PC folder "${state.localDirHandle.name}" is active and writable!`, 'success');
                } else {
                    showToast('Write permission to local PC folder was denied.', 'warning');
                }
            } catch (err) {
                showToast(`Folder permission error: ${err.message}`, 'error');
            }
            return;
        }

        const typed = el.destFolderInput.value.trim();
        if (state.isRemoteHost && /^[A-Za-z]:[\\/]/.test(typed)) {
            showToast('Cloud server cannot access C:\\ paths directly. Click "Pick PC" to save to your computer folder!', 'warning', 6000);
            el.destFolderInput.value = state.serverDefaultFolder || '/app/CapturedVideos';
            return;
        }

        const folder = typed;
        try {
            const resp = await fetch('/api/folder/validate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folderPath: folder })
            });
            const data = await resp.json();
            if (data.isValid) {
                el.destFolderInput.value = data.resolvedPath;
                if (el.folderStatusText) {
                    el.folderStatusText.textContent = data.created ? 'Created & verified destination directory' : 'Valid & ready destination directory';
                }
                if (data.freeSpaceBytes > 0 && el.folderSpaceBadge) {
                    const freeGb = (data.freeSpaceBytes / (1024 * 1024 * 1024)).toFixed(1);
                    el.folderSpaceBadge.textContent = `${freeGb} GB Free`;
                }
                showToast('Destination folder verified', 'success');
            } else {
                if (el.folderStatusText) {
                    el.folderStatusText.textContent = data.errorMessage || 'Invalid folder';
                }
                showToast(data.errorMessage || 'Invalid folder path', 'error');
            }
        } catch (err) {
            showToast(`Verification error: ${err.message}`, 'error');
        }
    }

    async function openDestinationFolder() {
        if (state.localDirHandle) {
            showToast(`Files are saving directly into your selected PC folder: "${state.localDirHandle.name}"`, 'info', 4000);
            return;
        }
        if (state.isRemoteHost) {
            showToast('Running on cloud host — use "Pick PC" to choose a local folder or click Download on any Saved Clip.', 'info', 5000);
            return;
        }
        const folder = el.destFolderInput.value.trim();
        try {
            const resp = await fetch('/api/video/open-folder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folderPath: folder })
            });
            const data = await resp.json();
            if (data.success) {
                showToast('Opened destination folder in File Explorer', 'info');
            } else {
                showToast(data.message || 'Could not open folder on host machine', 'error');
            }
        } catch (err) {
            showToast(`Error opening folder: ${err.message}`, 'error');
        }
    }

    async function loadFolderDefaults() {
        try {
            const resp = await fetch('/api/folder/defaults');
            const list = await resp.json();
            el.folderQuickLinks.innerHTML = '';
            list.forEach(item => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'preset-badge hls';
                btn.style.cursor = 'pointer';
                btn.textContent = item.label;
                btn.addEventListener('click', () => {
                    el.destFolderInput.value = item.path;
                    verifyDestinationFolder();
                });
                el.folderQuickLinks.appendChild(btn);
            });
        } catch { }
    }

    // ---------------- Saved Video History & Modals ---------------- //

    async function loadHistory() {
        try {
            const resp = await fetch('/api/history');
            const items = await resp.json();
            renderHistory(items);
        } catch { }
    }

    function renderHistory(items) {
        if (!items || items.length === 0) {
            el.cutsListContainer.innerHTML = '';
            el.cutsListContainer.appendChild(el.emptyCutsPlaceholder);
            return;
        }

        el.cutsListContainer.innerHTML = '';
        items.forEach(item => {
            const card = document.createElement('div');
            card.className = 'cut-item-card';

            const sizeMb = (item.fileSizeBytes / (1024 * 1024)).toFixed(1);
            const dur = formatDurationShort(Math.round(item.durationSeconds));

            card.innerHTML = `
                <div class="cut-item-top">
                    <span class="cut-item-name" title="${item.fileName}">${item.fileName}</span>
                    <div class="cut-item-meta">
                        <span>${dur}</span>
                        <span>•</span>
                        <span>${sizeMb} MB</span>
                    </div>
                </div>
                <div class="cut-item-actions">
                    <button type="button" class="btn-cut-tool btn-play-cut">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                        <span>Preview</span>
                    </button>
                    <a href="/api/video/download?filePath=${encodeURIComponent(item.filePath)}" class="btn-cut-tool" download="${item.fileName}">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                        <span>Download</span>
                    </a>
                </div>
            `;

            card.querySelector('.btn-play-cut').addEventListener('click', () => {
                openClipPreview(item);
            });

            el.cutsListContainer.appendChild(card);
        });
    }

    function openClipPreview(item) {
        el.previewClipTitle.textContent = item.fileName;
        el.previewVideoElement.src = `/api/video/download?filePath=${encodeURIComponent(item.filePath)}`;
        el.previewClipDetails.innerHTML = `
            <div style="margin-top: 0.75rem; font-size: 0.8rem; color: #94a3b8; display: flex; justify-content: space-between;">
                <span>Saved path: <code style="color: #cbd5e1;">${item.filePath}</code></span>
                <span>Size: ${(item.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
            </div>`;
        el.clipPreviewModal.style.display = 'flex';
        el.previewVideoElement.play().catch(() => {});
    }

    async function clearHistory() {
        try {
            await fetch('/api/history/clear', { method: 'POST' });
            loadHistory();
            showToast('Cut history cleared', 'info');
        } catch { }
    }

    // ---------------- Utility & Formatting Helpers ---------------- //

    function formatTimecode(seconds) {
        if (!isFinite(seconds) || seconds < 0) seconds = 0;
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        const ms = Math.floor((seconds - Math.floor(seconds)) * 1000);
        return `${pad(hrs, 2)}:${pad(mins, 2)}:${pad(secs, 2)}.${pad(ms, 3)}`;
    }

    function formatDuration(seconds) {
        if (!isFinite(seconds) || seconds < 0) seconds = 0;
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        return `${pad(hrs, 2)}:${pad(mins, 2)}:${pad(secs, 2)}`;
    }

    function formatDurationShort(seconds) {
        if (!isFinite(seconds) || seconds < 0) seconds = 0;
        if (seconds < 60) return `${seconds}s`;
        const mins = Math.floor(seconds / 60);
        const rem = seconds % 60;
        return `${mins}m ${rem}s`;
    }

    function pad(num, size) {
        let s = num + '';
        while (s.length < size) s = '0' + s;
        return s;
    }

    function showCenterPlay() {
        el.btnCenterPlay.classList.add('paused');
        el.iconPlay.style.display = 'block';
        el.iconPause.style.display = 'none';
    }

    function hideCenterPlay() {
        el.btnCenterPlay.classList.remove('paused');
        el.iconPlay.style.display = 'none';
        el.iconPause.style.display = 'block';
    }

    function showLoader(msg) {
        el.loaderMessage.textContent = msg || 'Loading...';
        el.videoLoaderOverlay.style.display = 'flex';
    }

    function hideLoader() {
        el.videoLoaderOverlay.style.display = 'none';
    }

    function showError(title, desc) {
        el.errorTitle.textContent = title;
        el.errorDescription.textContent = desc;
        el.videoErrorOverlay.style.display = 'flex';
    }

    function hideError() {
        el.videoErrorOverlay.style.display = 'none';
    }

    function showToast(message, type = 'info', duration = 3500) {
        const toast = document.createElement('div');
        toast.className = `toast-item ${type}`;

        const iconSvg = type === 'success' 
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>'
            : (type === 'error'
                ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>'
                : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>');

        toast.innerHTML = `${iconSvg}<span>${message}</span>`;
        el.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            toast.style.transition = 'all 0.25s ease';
            setTimeout(() => toast.remove(), 250);
        }, duration);
    }

    // ---------------- Event Listeners & Binding ---------------- //

    function bindEvents() {
        // Theme & Palette Switching
        function initTheme() {
            const savedTheme = localStorage.getItem('lvc_theme') || 'dark';
            const savedPalette = localStorage.getItem('lvc_palette') || 'cyber-blue';
            applyTheme(savedTheme);
            applyPalette(savedPalette);

            if (el.btnThemeDropdown && el.themeMenu) {
                el.btnThemeDropdown.addEventListener('click', (e) => {
                    e.stopPropagation();
                    el.themeMenu.style.display = el.themeMenu.style.display === 'none' ? 'block' : 'none';
                });

                document.addEventListener('click', (e) => {
                    if (el.themeMenu && !el.themeMenu.contains(e.target) && e.target !== el.btnThemeDropdown) {
                        el.themeMenu.style.display = 'none';
                    }
                });
            }

            document.querySelectorAll('.theme-mode-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const mode = btn.getAttribute('data-mode');
                    applyTheme(mode);
                    document.querySelectorAll('.theme-mode-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                });
            });

            document.querySelectorAll('.palette-swatch').forEach(swatch => {
                swatch.addEventListener('click', () => {
                    const pal = swatch.getAttribute('data-palette');
                    applyPalette(pal);
                    document.querySelectorAll('.palette-swatch').forEach(s => s.classList.remove('active'));
                    swatch.classList.add('active');
                });
            });
        }

        function applyTheme(theme) {
            document.documentElement.setAttribute('data-theme', theme);
            localStorage.setItem('lvc_theme', theme);
            if (el.themeCurrentLabel) {
                el.themeCurrentLabel.textContent = theme.charAt(0).toUpperCase() + theme.slice(1);
            }
            document.querySelectorAll('.theme-mode-btn').forEach(btn => {
                if (btn.getAttribute('data-mode') === theme) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });
        }

        function applyPalette(pal) {
            document.documentElement.setAttribute('data-palette', pal);
            localStorage.setItem('lvc_palette', pal);
            document.querySelectorAll('.palette-swatch').forEach(s => {
                if (s.getAttribute('data-palette') === pal) {
                    s.classList.add('active');
                } else {
                    s.classList.remove('active');
                }
            });
        }

        initTheme();

        // Paste URL Button
        if (el.btnPasteUrl) {
            el.btnPasteUrl.addEventListener('click', async () => {
                try {
                    const text = await navigator.clipboard.readText();
                    if (text && text.trim().startsWith('http')) {
                        el.streamUrlInput.value = text.trim();
                        showToast('Stream URL pasted from clipboard!', 'success');
                        loadStream(el.streamUrlInput.value);
                    } else if (text) {
                        el.streamUrlInput.value = text.trim();
                        showToast('Pasted from clipboard', 'info');
                    } else {
                        showToast('Clipboard is empty', 'warning');
                    }
                } catch (err) {
                    showToast('Clipboard permission denied or not available. Please press Ctrl+V inside the box.', 'warning');
                }
            });
        }

        // Load Stream Button
        el.btnLoadStream.addEventListener('click', () => {
            loadStream(el.streamUrlInput.value);
        });

        el.streamUrlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') loadStream(el.streamUrlInput.value);
        });

        // Presets Menu
        el.btnPresets.addEventListener('click', (e) => {
            e.stopPropagation();
            el.presetsMenu.style.display = el.presetsMenu.style.display === 'none' ? 'block' : 'none';
        });

        document.querySelectorAll('.preset-item').forEach(item => {
            item.addEventListener('click', () => {
                const url = item.getAttribute('data-url');
                const title = item.getAttribute('data-title');
                el.streamUrlInput.value = url;
                el.presetsMenu.style.display = 'none';
                loadStream(url, title);
            });
        });

        document.addEventListener('click', () => {
            if (el.presetsMenu) el.presetsMenu.style.display = 'none';
            if (el.speedMenu) el.speedMenu.style.display = 'none';
        });

        // Video Events
        el.video.addEventListener('play', hideCenterPlay);
        el.video.addEventListener('pause', showCenterPlay);
        el.video.addEventListener('timeupdate', updateScrubberUI);
        el.video.addEventListener('progress', updateScrubberUI);
        el.video.addEventListener('waiting', () => showLoader('Buffering...'));
        el.video.addEventListener('playing', hideLoader);

        el.btnPlayPause.addEventListener('click', togglePlay);
        el.btnCenterPlay.addEventListener('click', togglePlay);
        el.video.addEventListener('click', togglePlay);

        // Navigation Steps
        el.btnSeekMinus10.addEventListener('click', () => seekRelative(-10));
        el.btnSeekMinus5.addEventListener('click', () => seekRelative(-5));
        el.btnSeekMinus1.addEventListener('click', () => seekRelative(-1));
        el.btnPrevFrame.addEventListener('click', () => stepFrame(-1));
        el.btnNextFrame.addEventListener('click', () => stepFrame(1));
        el.btnSeekPlus1.addEventListener('click', () => seekRelative(1));
        el.btnSeekPlus5.addEventListener('click', () => seekRelative(5));
        el.btnSeekPlus10.addEventListener('click', () => seekRelative(10));
        el.btnGoLive.addEventListener('click', goToLive);

        // Timeline Scrubber Click & Drag
        function onScrub(e) {
            const rect = el.timelineTrack.getBoundingClientRect();
            const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const total = getEffectiveDuration();
            if (total > 0) {
                setCurrentTime(pos * total);
                updateScrubberUI();
            }
        }

        el.timelineTrack.addEventListener('mousedown', (e) => {
            state.isScrubbing = true;
            onScrub(e);
            const onMouseMove = (ev) => {
                if (state.isScrubbing) onScrub(ev);
            };
            const onMouseUp = () => {
                state.isScrubbing = false;
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
        });

        // Hover tooltip
        el.timelineTrack.addEventListener('mousemove', (e) => {
            const rect = el.timelineTrack.getBoundingClientRect();
            const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const total = getEffectiveDuration();
            const hoverTime = pos * total;
            el.timelineTooltip.textContent = formatTimecode(hoverTime);
            el.timelineTooltip.style.left = `${pos * 100}%`;
            el.timelineTooltip.style.display = 'block';
        });

        el.timelineTrack.addEventListener('mouseleave', () => {
            el.timelineTooltip.style.display = 'none';
        });

        // Speed Menu
        el.btnSpeed.addEventListener('click', (e) => {
            e.stopPropagation();
            el.speedMenu.style.display = el.speedMenu.style.display === 'none' ? 'block' : 'none';
        });

        document.querySelectorAll('.speed-opt').forEach(opt => {
            opt.addEventListener('click', () => {
                const s = parseFloat(opt.getAttribute('data-speed'));
                document.querySelectorAll('.speed-opt').forEach(o => o.classList.remove('active'));
                opt.classList.add('active');
                setSpeed(s);
            });
        });

        // Volume & Mute
        el.btnVolume.addEventListener('click', toggleMute);
        el.volumeSlider.addEventListener('input', (e) => setVolume(parseFloat(e.target.value)));

        // Fullscreen
        el.btnFullscreen.addEventListener('click', toggleFullscreen);

        // Destination Folder Actions
        if (el.btnPickLocalFolder) {
            el.btnPickLocalFolder.addEventListener('click', pickLocalPcFolder);
        }
        el.btnVerifyFolder.addEventListener('click', verifyDestinationFolder);
        el.btnOpenFolder.addEventListener('click', openDestinationFolder);

        // Tab Switching
        el.tabMarkCut.addEventListener('click', () => {
            el.tabMarkCut.classList.add('active');
            el.tabLiveRecord.classList.remove('active');
            el.contentMarkCut.style.display = 'block';
            el.contentLiveRecord.style.display = 'none';
        });

        el.tabLiveRecord.addEventListener('click', () => {
            el.tabLiveRecord.classList.add('active');
            el.tabMarkCut.classList.remove('active');
            el.contentLiveRecord.style.display = 'block';
            el.contentMarkCut.style.display = 'none';
        });

        // Marks (In / Out)
        el.btnSetStart.addEventListener('click', setStartMark);
        el.btnSetEnd.addEventListener('click', setEndMark);
        el.btnPreviewCut.addEventListener('click', previewCut);
        el.btnClearMarks.addEventListener('click', clearMarks);
        el.btnExecuteCut.addEventListener('click', executeCut);

        // Live Record
        el.btnStartRecord.addEventListener('click', startLiveRecord);
        el.btnStopRecord.addEventListener('click', stopLiveRecord);

        // History
        el.btnClearHistory.addEventListener('click', clearHistory);

        // Error Retry with Proxy
        el.btnRetryProxy.addEventListener('click', () => {
            const rawUrl = state.currentUrl;
            const proxiedUrl = `/api/stream/proxy?url=${encodeURIComponent(rawUrl)}`;
            initHlsOrNativePlayer(proxiedUrl);
            hideError();
        });
        el.btnDismissError.addEventListener('click', hideError);

        // Modals
        el.btnShortcutsModal.addEventListener('click', () => {
            el.shortcutsModal.style.display = 'flex';
        });
        el.closeShortcutsBtn.addEventListener('click', () => {
            el.shortcutsModal.style.display = 'none';
        });
        el.shortcutsModal.addEventListener('click', (e) => {
            if (e.target === el.shortcutsModal) el.shortcutsModal.style.display = 'none';
        });

        el.closeClipPreviewBtn.addEventListener('click', () => {
            el.clipPreviewModal.style.display = 'none';
            el.previewVideoElement.pause();
        });
        el.clipPreviewModal.addEventListener('click', (e) => {
            if (e.target === el.clipPreviewModal) {
                el.clipPreviewModal.style.display = 'none';
                el.previewVideoElement.pause();
            }
        });

        // Keyboard Shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            switch (e.key) {
                case ' ':
                    e.preventDefault();
                    togglePlay();
                    break;
                case 'l':
                case 'L':
                    e.preventDefault();
                    goToLive();
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    if (e.shiftKey) seekRelative(-10);
                    else if (e.ctrlKey) seekRelative(-1);
                    else seekRelative(-5);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    if (e.shiftKey) seekRelative(10);
                    else if (e.ctrlKey) seekRelative(1);
                    else seekRelative(5);
                    break;
                case ',':
                case '<':
                    e.preventDefault();
                    stepFrame(-1);
                    break;
                case '.':
                case '>':
                    e.preventDefault();
                    stepFrame(1);
                    break;
                case '[':
                case 'i':
                case 'I':
                    e.preventDefault();
                    setStartMark();
                    break;
                case ']':
                case 'o':
                case 'O':
                    e.preventDefault();
                    setEndMark();
                    break;
                case 'f':
                case 'F':
                    e.preventDefault();
                    toggleFullscreen();
                    break;
                case 'm':
                case 'M':
                    e.preventDefault();
                    toggleMute();
                    break;
                case 'Escape':
                    el.shortcutsModal.style.display = 'none';
                    el.clipPreviewModal.style.display = 'none';
                    break;
            }
        });
    }

    // ---------------- App Bootstrap ---------------- //
    window.addEventListener('DOMContentLoaded', () => {
        initElements();
        bindEvents();
        loadFolderDefaults();
        loadHistory();

        // Auto load initial demo stream for immediate verification
        if (el.streamUrlInput.value) {
            loadStream(el.streamUrlInput.value, 'Big Buck Bunny HD Stream (HLS)');
        }
    });

})();
