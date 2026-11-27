import Hls from 'hls.js';
import type { RadioStation } from '../types/radio';

export type StreamStatus = 'idle' | 'loading' | 'playing' | 'error';

export interface StreamHandlers {
  onStatusChange?: (status: StreamStatus, message?: string) => void;
  onNextStation?: () => void;
  onPrevStation?: () => void;
  onTogglePlay?: () => void;
}

class StreamPlayer {
  private audio: HTMLAudioElement | null = null;
  private hls: Hls | null = null;
  private currentUrl = '';
  private targetVolume = 0.72;
  private handlers: StreamHandlers = {};

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;

    // IMPORTANT: Never set audio.crossOrigin or createMediaElementSource on external radio streams
    // because most Icecast/Shoutcast servers omit Access-Control-Allow-Origin headers.
    const el = new Audio();
    el.preload = 'none';

    el.addEventListener('playing', () => {
      this.handlers.onStatusChange?.('playing');
    });
    el.addEventListener('waiting', () => {
      if (this.currentUrl) {
        this.handlers.onStatusChange?.('loading');
      }
    });
    el.addEventListener('canplay', () => {
      if (this.currentUrl && !el.paused) {
        this.handlers.onStatusChange?.('playing');
      }
    });
    el.addEventListener('error', () => {
      if (this.currentUrl) {
        this.handlers.onStatusChange?.('error', 'Signal weak or stream offline');
      }
    });

    this.audio = el;
    return el;
  }

  public setHandlers(handlers: StreamHandlers): void {
    this.handlers = handlers;
    this.bindMediaSessionActions();
  }

  private destroyHls(): void {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
  }

  public setVolume(volume: number): void {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (this.audio) {
      this.audio.volume = this.targetVolume;
    }
  }

  public async playStation(station: RadioStation): Promise<void> {
    const audio = this.ensureAudio();
    if (!audio) return;

    this.updateMediaSession(station);

    if (this.currentUrl === station.url && !audio.paused) {
      return;
    }

    this.currentUrl = station.url;
    this.handlers.onStatusChange?.('loading');
    this.destroyHls();

    audio.pause();
    audio.volume = this.targetVolume;

    const isHls = station.url.toLowerCase().includes('.m3u8');
    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      this.hls = hls;
      hls.loadSource(station.url);
      hls.attachMedia(audio);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void audio.play().catch((err) => {
          this.handlers.onStatusChange?.('error', err instanceof Error ? err.message : 'Playback blocked');
        });
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          this.handlers.onStatusChange?.('error', 'HLS stream unavailable');
        }
      });
      return;
    }

    audio.src = station.url;
    audio.load();
    try {
      await audio.play();
    } catch (err) {
      if (this.currentUrl === station.url) {
        this.handlers.onStatusChange?.('error', err instanceof Error ? err.message : 'Tap to resume audio');
      }
    }
  }

  public stop(): void {
    this.currentUrl = '';
    this.destroyHls();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.handlers.onStatusChange?.('idle');
  }

  private updateMediaSession(station: RadioStation): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: `${station.tags.slice(0, 2).join(' · ') || 'Live Radio'} (${station.country})`,
        album: 'ChromeDial Vintage Car Radio',
        artwork: station.favicon
          ? [{ src: station.favicon, sizes: '192x192', type: 'image/png' }]
          : [{ src: './icon-192.png', sizes: '192x192', type: 'image/png' }],
      });
      navigator.mediaSession.playbackState = 'playing';
    } catch {
      // Ignore MediaMetadata errors on partial implementations
    }
  }

  private bindMediaSessionActions(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.handlers.onTogglePlay?.());
      navigator.mediaSession.setActionHandler('pause', () => this.handlers.onTogglePlay?.());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.handlers.onNextStation?.());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.handlers.onPrevStation?.());
    } catch {
      // Ignore unsupported media session actions
    }
  }
}

export const streamPlayer = new StreamPlayer();
