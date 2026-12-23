import { Profile } from '../types';

export interface VideoUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
  warning?: string;
}

export interface ProfileVideoConfig {
  url: string;
  enabled: boolean;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
}

const MAX_VIDEO_URL_LENGTH = 2000;

const BLOCKED_EMBED_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'vimeo.com',
  'www.vimeo.com',
  'tiktok.com',
  'www.tiktok.com',
  'instagram.com',
  'www.instagram.com',
  'facebook.com',
  'www.facebook.com',
  'drive.google.com',
];

const UNSUPPORTED_MEDIA_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.svg',
  '.avif',
  '.html',
  '.htm',
  '.pdf',
  '.php',
  '.mov',
  '.avi',
  '.mkv',
  '.wmv',
  '.flv',
  '.m3u8',
  '.mpd',
  '.webm',
  '.ogg',
  '.ogv',
];

const MP4_EXTENSIONS = ['.mp4', '.m4v'];

/**
 * Validates a profile video URL without downloading or fetching the remote file.
 * Strictly enforces HTTPS and rejects temporary/local protocols, malformed URLs,
 * and non-MP4 embed/document links.
 */
export function validateProfileVideoUrl(rawUrl: string): VideoUrlValidationResult {
  const trimmed = (rawUrl || '').trim();

  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }

  if (trimmed.length > MAX_VIDEO_URL_LENGTH) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: `Video URL is too long (maximum ${MAX_VIDEO_URL_LENGTH} characters).`,
    };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('javascript:')
  ) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Temporary or local preview URLs cannot be saved. Please enter a permanent HTTPS MP4 URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Invalid URL format. Please enter a full HTTPS MP4 URL (e.g., https://cdn.example.com/video.mp4).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Only HTTPS video URLs are supported. Please change the protocol to https://.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_EMBED_HOSTS.some(
      (blocked) => hostname === blocked || hostname.endsWith(`.${blocked}`)
    )
  ) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Web page video links (YouTube, Vimeo, Drive, etc.) are not supported. Paste a direct HTTPS MP4 file URL.',
    };
  }

  const pathname = parsed.pathname.toLowerCase();
  const hasMp4Extension = MP4_EXTENSIONS.some((ext) => pathname.endsWith(ext));

  if (!hasMp4Extension) {
    const unsupportedExt = UNSUPPORTED_MEDIA_EXTENSIONS.find((ext) => pathname.endsWith(ext));
    if (unsupportedExt) {
      return {
        valid: false,
        normalizedUrl: trimmed,
        error: `Unsupported file type (${unsupportedExt}). Please provide a direct MP4 video URL.`,
      };
    }

    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      warning:
        'This HTTPS URL does not end in .mp4. Make sure it serves a direct MP4 video stream and verify with Preview Video.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

/**
 * Resolves video-first profile media configuration.
 * Presence of a valid HTTPS videoUrl alone enables video playback; legacy toggle
 * fields (videoEnabled, videoAutoplay, videoMuted, videoLoop) no longer gate playback.
 */
export function getProfileVideoConfig(profile?: Profile | null): ProfileVideoConfig {
  const rawUrl = profile?.videoUrl?.trim() || '';
  const validation = validateProfileVideoUrl(rawUrl);
  const validUrl = validation.valid && validation.normalizedUrl ? validation.normalizedUrl : '';

  return {
    url: validUrl,
    enabled: Boolean(validUrl),
    autoplay: true,
    muted: true,
    loop: true,
  };
}

export function hasActiveProfileVideo(profile?: Profile | null): boolean {
  return getProfileVideoConfig(profile).enabled;
}
