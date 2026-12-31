import { api } from "../client";
import type { HosterChoice, PlaybackControl, PlaybackSession, PlayerWindow } from "../types";

/*
 * Playback: the episode's videos (`fetchEpisodeVideos`, one hoster with `fetchHosterVideos`), and the backend's mpv session (`playEpisode`,
 * `stopPlayback`, `playbackSession`). The backend owns mpv: it resolves the video right before the launch and sends
 * its headers, so the UI never needs a video's headers or tracks, only what to choose between.
 */

export const PLAYBACK_SESSION_FIELDS = /* GraphQL */ `
  fragment PlaybackSessionFields on PlaybackSessionType {
    id
    episodeId
    animeId
    title
    videoTitle
    state
    startedAt
    endedAt
    exitCode
    positionSeconds
    durationSeconds
    paused
    window
    windowFallback
    volume
    muted
    speed
    subtitleDelay
    subtitleTrackId
    audioTrackId
    chapter
    chapters {
      title
      timeSeconds
    }
    tracks {
      id
      type
      title
      lang
      selected
      external
    }
    buffering
  }
`;

/** What the picker shows of a hoster and its videos (never a URL or a header: the backend keeps those). */
const HOSTER_CHOICE_FIELDS = /* GraphQL */ `
  fragment HosterChoiceFields on EpisodeHosterType {
    index
    sourceIndex
    name
    lazy
    state
    errorCode
    errorMessage
    videos {
      index
      videoTitle
      resolution
      bitrate
      preferred
      sourceIndex
      matchesPreference
      initialized
      subtitleTracks {
        lang
      }
      audioTracks {
        lang
      }
    }
  }
`;

export const EPISODE_VIDEOS_MUTATION = /* GraphQL */ `
  mutation EpisodeVideos($episodeId: Int!) {
    fetchEpisodeVideos(input: { episodeId: $episodeId }) {
      hosters {
        ...HosterChoiceFields
      }
    }
  }
  ${HOSTER_CHOICE_FIELDS}
`;

/** One hoster of the episode's last `fetchEpisodeVideos`: a lazy one loaded, or a failed one retried. */
export const HOSTER_VIDEOS_MUTATION = /* GraphQL */ `
  mutation HosterVideos($episodeId: Int!, $hosterIndex: Int!) {
    fetchHosterVideos(input: { episodeId: $episodeId, hosterIndex: $hosterIndex }) {
      hoster {
        ...HosterChoiceFields
      }
    }
  }
  ${HOSTER_CHOICE_FIELDS}
`;

export const PLAY_EPISODE_MUTATION = /* GraphQL */ `
  mutation PlayEpisode(
    $episodeId: Int!
    $hosterIndex: Int!
    $videoIndex: Int!
    $startSeconds: Float
    $allowAddresses: [String!]
    $skipOtherTracks: Boolean
  ) {
    playEpisode(
      input: {
        episodeId: $episodeId
        hosterIndex: $hosterIndex
        videoIndex: $videoIndex
        startSeconds: $startSeconds
        allowAddresses: $allowAddresses
        skipOtherTracks: $skipOtherTracks
      }
    ) {
      session {
        ...PlaybackSessionFields
      }
    }
  }
  ${PLAYBACK_SESSION_FIELDS}
`;

export const STOP_PLAYBACK_MUTATION = /* GraphQL */ `
  mutation StopPlayback($sessionId: String) {
    stopPlayback(input: { sessionId: $sessionId }) {
      session {
        ...PlaybackSessionFields
      }
    }
  }
  ${PLAYBACK_SESSION_FIELDS}
`;

export const PLAYBACK_CONTROL_MUTATION = /* GraphQL */ `
  mutation PlaybackControl(
    $sessionId: String!
    $pause: Boolean
    $seekTo: Float
    $seekBy: Float
    $volume: Float
    $mute: Boolean
    $speed: Float
    $subtitleTrack: Int
    $subtitlesOff: Boolean
    $audioTrack: Int
    $subtitleDelay: Float
    $chapter: Int
    $chapterStep: Int
  ) {
    playbackControl(
      input: {
        sessionId: $sessionId
        pause: $pause
        seekTo: $seekTo
        seekBy: $seekBy
        volume: $volume
        mute: $mute
        speed: $speed
        subtitleTrack: $subtitleTrack
        subtitlesOff: $subtitlesOff
        audioTrack: $audioTrack
        subtitleDelay: $subtitleDelay
        chapter: $chapter
        chapterStep: $chapterStep
      }
    ) {
      session {
        ...PlaybackSessionFields
      }
    }
  }
  ${PLAYBACK_SESSION_FIELDS}
`;

export const MOVE_PLAYBACK_MUTATION = /* GraphQL */ `
  mutation MovePlayback($sessionId: String!, $window: PlayerWindow!) {
    movePlayback(input: { sessionId: $sessionId, window: $window }) {
      session {
        ...PlaybackSessionFields
      }
    }
  }
  ${PLAYBACK_SESSION_FIELDS}
`;

export const PLAYBACK_SESSION_QUERY = /* GraphQL */ `
  query PlaybackSession {
    playbackSession {
      ...PlaybackSessionFields
    }
  }
  ${PLAYBACK_SESSION_FIELDS}
`;

/** The episode's hosters, each with its videos (a lazy hoster is IDLE and has none yet). */
export async function fetchEpisodeVideos(episodeId: number): Promise<HosterChoice[]> {
  return (
    await api.gql<{ fetchEpisodeVideos: { hosters: HosterChoice[] } }>(EPISODE_VIDEOS_MUTATION, {
      episodeId,
    })
  ).fetchEpisodeVideos.hosters;
}

/** Loads one hoster of the episode (lazy, or failed before) and returns it with its videos, or its error. */
export async function fetchHosterVideos(
  episodeId: number,
  hosterIndex: number,
): Promise<HosterChoice> {
  return (
    await api.gql<{ fetchHosterVideos: { hoster: HosterChoice } }>(HOSTER_VIDEOS_MUTATION, {
      episodeId,
      hosterIndex,
    })
  ).fetchHosterVideos.hoster;
}

export interface PlayRequest {
  episodeId: number;
  hosterIndex: number;
  videoIndex: number;
  /** Seconds; omitted or 0 starts at the beginning. */
  startSeconds?: number | null;
  /** The addresses that aren't web addresses (`NOT_A_WEB_ADDRESS`) the user agreed to open. */
  allowAddresses?: string[];
  /** Play without the subtitles and audio that aren't at a web address. */
  skipOtherTracks?: boolean;
}

/** Starts the video in mpv (the backend resolves it first) and replaces the session that was playing. */
export async function playEpisode(request: PlayRequest): Promise<PlaybackSession> {
  return (
    await api.gql<{ playEpisode: { session: PlaybackSession } }>(PLAY_EPISODE_MUTATION, {
      ...request,
      startSeconds: request.startSeconds ?? null,
    })
  ).playEpisode.session;
}

/**
 * Closes mpv; returns the session that was stopped, or null if nothing was playing. With `sessionId`, only if that
 * session is the one playing (the player view stops its own session, never one that replaced it).
 */
export async function stopPlayback(sessionId?: string | null): Promise<PlaybackSession | null> {
  return (
    await api.gql<{ stopPlayback: { session: PlaybackSession | null } }>(STOP_PLAYBACK_MUTATION, {
      sessionId: sessionId ?? null,
    })
  ).stopPlayback.session;
}

/** The player's controls: typed changes for the running session's mpv (the backend sends them over IPC). */
export async function playbackControl(
  sessionId: string,
  control: PlaybackControl,
): Promise<PlaybackSession> {
  return (
    await api.gql<{ playbackControl: { session: PlaybackSession } }>(PLAYBACK_CONTROL_MUTATION, {
      sessionId,
      ...control,
    })
  ).playbackControl.session;
}

/** Plays the running session on in the other window, from its position; returns the new session. */
export async function movePlayback(
  sessionId: string,
  window: PlayerWindow,
): Promise<PlaybackSession> {
  return (
    await api.gql<{ movePlayback: { session: PlaybackSession } }>(MOVE_PLAYBACK_MUTATION, {
      sessionId,
      window,
    })
  ).movePlayback.session;
}

/** The session that is playing, else the last one, else null. */
export async function fetchPlaybackSession(signal?: AbortSignal): Promise<PlaybackSession | null> {
  return (
    await api.gql<{ playbackSession: PlaybackSession | null }>(PLAYBACK_SESSION_QUERY, undefined, {
      signal,
    })
  ).playbackSession;
}
