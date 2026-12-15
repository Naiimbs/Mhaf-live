"use client";

import * as React from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  PhoneOff,
  Users,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Radio,
  Send,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
  CircleDot,
  Pin,
  PinOff,
  Maximize2,
  Minimize2,
  Bot,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { useLanguage } from "@/lib/i18n/language-context";
import { aiProfileFromAttributes } from "@/lib/ai-team/config";
import { MeetingRecorder, type RecorderState } from "@/lib/recording/meeting-recorder";
import { isInRoomRecordingEnabled } from "@/lib/recording/feature";

import {
  playUserJoinSound,
  playUserLeaveSound,
  playScreenShareStartSound,
  playScreenShareStopSound,
  playMessageSentSound,
  playMessageReceivedSound,
  playToggleMuteSound,
  isSoundEffectsEnabled,
  setSoundEffectsEnabled,
} from "@/lib/audio/sound-effects";
import {
  Room,
  RoomEvent,
  VideoPresets,
  AudioPresets,
  createLocalTracks,
  LocalTrack,
  RemoteParticipant,
  ParticipantEvent,
  Track,
} from "livekit-client";

const inRoomRecordingEnabled = isInRoomRecordingEnabled(process.env.NEXT_PUBLIC_MEETING_RECORDING_ENABLED);

interface ActiveRoomProps {
  serverUrl: string;
  token: string;
  roomName: string;
  displayName: string;
  isHost: boolean;
  /** Server says the AI Team feature is on and this user is the host. */
  aiTeamEnabled?: boolean;
  expectedInviteeName?: string;
  initialAudioEnabled: boolean;
  initialVideoEnabled: boolean;
  onLeaveRoom: () => void;
  onRetryRoom: () => void;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: string;
}

function RemoteParticipantTile({
  participant,
  isTwoPersonLayout,
  isPinned,
  onTogglePin,
}: {
  participant: RemoteParticipant;
  isTwoPersonLayout?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [hasVideo, setHasVideo] = React.useState(false);
  const [isAudioMuted, setIsAudioMuted] = React.useState(false);
  const [isSpeaking, setIsSpeaking] = React.useState(participant.isSpeaking || false);
  const [fitMode, setFitMode] = React.useState<"fill" | "fit">("fill");
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  React.useEffect(() => {
    let attachedVideoTrack: any = null;
    let attachedAudioTrack: any = null;

    const syncTracks = () => {
      // Prioritize camera track for participant tile
      const videoPubs = Array.from(participant.videoTrackPublications.values());
      const cameraPub = videoPubs.find((p) => p.source === Track.Source.Camera && p.isSubscribed && p.track);
      const activeVideoPub = cameraPub || videoPubs.find((p) => p.source !== Track.Source.ScreenShare && p.isSubscribed && p.track);

      if (activeVideoPub?.track && videoRef.current) {
        if (attachedVideoTrack !== activeVideoPub.track) {
          if (attachedVideoTrack) attachedVideoTrack.detach(videoRef.current);
          activeVideoPub.track.attach(videoRef.current);
          attachedVideoTrack = activeVideoPub.track;
        }
        setHasVideo(!activeVideoPub.isMuted);
      } else {
        if (attachedVideoTrack && videoRef.current) {
          attachedVideoTrack.detach(videoRef.current);
          attachedVideoTrack = null;
        }
        setHasVideo(false);
      }

      // Find subscribed audio track
      const audioPub = Array.from(participant.audioTrackPublications.values()).find(
        (p) => p.isSubscribed && p.track
      );
      if (audioPub?.track && audioRef.current) {
        if (attachedAudioTrack !== audioPub.track) {
          if (attachedAudioTrack) attachedAudioTrack.detach(audioRef.current);
          audioPub.track.attach(audioRef.current);
          attachedAudioTrack = audioPub.track;
        }
        setIsAudioMuted(audioPub.isMuted);
      } else {
        if (attachedAudioTrack && audioRef.current) {
          attachedAudioTrack.detach(audioRef.current);
          attachedAudioTrack = null;
        }
        setIsAudioMuted(true);
      }
    };

    syncTracks();

    const handleUpdate = () => {
      syncTracks();
      forceUpdate();
    };

    const handleSpeaking = (speaking: boolean) => {
      setIsSpeaking(speaking);
    };

    participant.on(ParticipantEvent.TrackSubscribed, handleUpdate);
    participant.on(ParticipantEvent.TrackUnsubscribed, handleUpdate);
    participant.on(ParticipantEvent.TrackMuted, handleUpdate);
    participant.on(ParticipantEvent.TrackUnmuted, handleUpdate);
    participant.on(ParticipantEvent.IsSpeakingChanged, handleSpeaking);

    return () => {
      participant.off(ParticipantEvent.TrackSubscribed, handleUpdate);
      participant.off(ParticipantEvent.TrackUnsubscribed, handleUpdate);
      participant.off(ParticipantEvent.TrackMuted, handleUpdate);
      participant.off(ParticipantEvent.TrackUnmuted, handleUpdate);
      participant.off(ParticipantEvent.IsSpeakingChanged, handleSpeaking);
      if (attachedVideoTrack && videoRef.current) {
        attachedVideoTrack.detach(videoRef.current);
      }
      if (attachedAudioTrack && audioRef.current) {
        attachedAudioTrack.detach(audioRef.current);
      }
    };
  }, [participant]);

  const { isFr: tileIsFr } = useLanguage();
  const aiProfile = aiProfileFromAttributes(participant.attributes, tileIsFr ? "fr" : "en");
  const pName = aiProfile?.name || participant.name || participant.identity || "Guest";
  const isAiAgent = participant.isAgent || Boolean(participant.attributes?.["mhaf.ai.role"]);

  return (
    <div
      className={`group relative h-full w-full min-h-0 min-w-0 flex-1 rounded-2xl border transition-all duration-200 overflow-hidden shadow-md flex items-center justify-center ${
        isPinned
          ? "border-emerald-500 ring-2 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.35)]"
          : isSpeaking
          ? "border-blue-500 ring-2 ring-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.4)]"
          : "border-zinc-800/80 hover:border-zinc-700 bg-zinc-900"
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`h-full w-full transition-opacity duration-300 ${
          fitMode === "fit" ? "object-contain bg-zinc-950" : "object-cover"
        } ${hasVideo ? "opacity-100" : "opacity-0"}`}
      />
      <audio ref={audioRef} autoPlay />

      {!hasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-2 bg-gradient-to-b from-zinc-900 to-zinc-950">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-800/90 text-white font-bold text-xl border border-zinc-700/80 shadow-md">
            {pName.charAt(0).toUpperCase()}
          </div>
          <span className="text-xs font-semibold text-zinc-200">{pName}</span>
          {aiProfile ? (
            <span className="text-[11px] font-medium text-violet-300">{aiProfile.title}</span>
          ) : (
            <span className="text-[11px] text-zinc-500 font-mono">Camera Off</span>
          )}
        </div>
      )}

      {/* Participant Name Badge (Teams Style) */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-mono text-zinc-200 border border-white/10 shadow-md">
        {isAiAgent && (
          <span
            className="flex items-center gap-1 rounded bg-violet-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white"
            title="AI participant"
          >
            <Bot className="h-3 w-3" aria-hidden="true" />
            AI
          </span>
        )}
        <span className="flex flex-col leading-tight">
          <span>{pName}</span>
          {aiProfile && <span className="font-sans text-[10px] text-violet-200">{aiProfile.title}</span>}
        </span>
        {isAudioMuted ? (
          <MicOff className="h-3 w-3 text-red-400" />
        ) : isSpeaking ? (
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" title="Speaking" />
        ) : null}
      </div>

      {/* Top-Right Floating Controls (Teams Style) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => setFitMode(fitMode === "fill" ? "fit" : "fill")}
          className="p-1.5 rounded-lg border border-white/10 bg-black/60 text-zinc-300 hover:text-white hover:bg-black/80 backdrop-blur-md text-xs transition-colors shadow-sm"
          title={fitMode === "fill" ? "Fit to frame (show entire video)" : "Fill frame (crop borders)"}
          aria-label={fitMode === "fill" ? "Fit to frame" : "Fill frame"}
        >
          {fitMode === "fill" ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
        </button>

        {onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            className={`p-1.5 rounded-lg border text-xs backdrop-blur-md transition-colors shadow-sm ${
              isPinned
                ? "bg-emerald-600/90 text-white border-emerald-400"
                : "bg-black/60 text-zinc-300 hover:text-white border-white/10 hover:bg-black/80"
            }`}
            title={isPinned ? "Détacher" : "Épingler en vue principale"}
            aria-label={isPinned ? "Unpin participant" : "Pin participant"}
          >
            {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
    </div>
  );
}

interface ClickRipple {
  id: string;
  xPercent: number;
  yPercent: number;
  label?: string;
}

interface ActivePointer {
  identity: string;
  name: string;
  xPercent: number;
  yPercent: number;
}

function ScreenShareStage({
  track,
  presenterName,
  isLocal,
  onStopShare,
  onBroadcastClick,
  onBroadcastPointerMove,
  onBroadcastPointerLeave,
  externalRipples,
  externalPointers,
}: {
  track: any;
  presenterName: string;
  isLocal: boolean;
  onStopShare?: () => void;
  onBroadcastClick?: (xPercent: number, yPercent: number) => void;
  onBroadcastPointerMove?: (xPercent: number, yPercent: number) => void;
  onBroadcastPointerLeave?: () => void;
  externalRipples?: ClickRipple[];
  externalPointers?: ActivePointer[];
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [localRipples, setLocalRipples] = React.useState<ClickRipple[]>([]);
  const [isTrackMuted, setIsTrackMuted] = React.useState(false);
  const lastMoveRef = React.useRef<number>(0);

  React.useEffect(() => {
    let attachedTrack: any = null;
    if (track && videoRef.current) {
      track.attach(videoRef.current);
      attachedTrack = track;
      setIsTrackMuted(Boolean(track.isMuted));

      const onMuted = () => setIsTrackMuted(true);
      const onUnmuted = () => setIsTrackMuted(false);

      track.on?.("muted", onMuted);
      track.on?.("unmuted", onUnmuted);

      return () => {
        track.off?.("muted", onMuted);
        track.off?.("unmuted", onUnmuted);
        if (attachedTrack && videoRef.current) {
          attachedTrack.detach(videoRef.current);
        }
      };
    }
  }, [track]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPercent = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    const newRipple: ClickRipple = {
      id: `ripple-${Date.now()}-${Math.random()}`,
      xPercent,
      yPercent,
      label: isLocal ? "You" : presenterName,
    };

    setLocalRipples((prev) => [...prev.slice(-10), newRipple]);
    setTimeout(() => {
      setLocalRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
    }, 1500);

    onBroadcastClick?.(xPercent, yPercent);
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const now = Date.now();
    if (now - lastMoveRef.current < 40) return; // ~25 fps throttle
    lastMoveRef.current = now;

    const rect = containerRef.current.getBoundingClientRect();
    const xPercent = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    onBroadcastPointerMove?.(xPercent, yPercent);
  };

  const handleStageMouseLeave = () => {
    onBroadcastPointerLeave?.();
  };

  const allRipples = [...localRipples, ...(externalRipples || [])];

  return (
    <div
      ref={containerRef}
      onClick={handleStageClick}
      onMouseMove={handleStageMouseMove}
      onMouseLeave={handleStageMouseLeave}
      className="relative h-full w-full bg-zinc-950 flex items-center justify-center overflow-hidden cursor-crosshair select-none"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg shadow-2xl pointer-events-none"
      />

      {/* Mobile background / paused overlay */}
      {isTrackMuted && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-zinc-950/85 backdrop-blur-sm text-center p-6 space-y-2">
          <div className="h-10 w-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <ScreenShare className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-zinc-200">Partage d&apos;écran mobile en pause</p>
          <p className="text-xs text-zinc-400 max-w-sm">Le présentateur navigue sur son téléphone. La diffusion reprendra dès son retour dans la salle.</p>
        </div>
      )}

      {/* Live Remote Pointers (Laser pointer + name tag as in Image 3) */}
      {(externalPointers || []).map((ptr) => (
        <div
          key={ptr.identity}
          className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-75 ease-out"
          style={{ left: `${ptr.xPercent}%`, top: `${ptr.yPercent}%` }}
        >
          <div className="relative flex h-6 w-6 items-center justify-center">
            <span className="absolute -inset-2 rounded-full bg-emerald-400/30 animate-ping opacity-60" />
            <span className="h-3 w-3 rounded-full bg-emerald-400 border-2 border-white shadow-[0_0_15px_rgba(52,211,153,1)]" />
          </div>
          <span className="absolute top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-950/90 border border-zinc-700 px-2 py-0.5 text-[10px] font-mono font-medium text-emerald-300 shadow-xl">
            {ptr.name}
          </span>
        </div>
      ))}

      {/* Ripple click animations */}
      {allRipples.map((ripple) => (
        <div
          key={ripple.id}
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${ripple.xPercent}%`, top: `${ripple.yPercent}%` }}
        >
          <span className="absolute -inset-4 rounded-full border-2 border-emerald-400 bg-emerald-400/20 animate-ping opacity-75" />
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500/40 shadow-[0_0_15px_rgba(52,211,153,0.9)] animate-pulse">
            <span className="h-2 w-2 rounded-full bg-emerald-300" />
          </span>
          {ripple.label && (
            <span className="absolute top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900/90 border border-zinc-700 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300 shadow">
              {ripple.label}
            </span>
          )}
        </div>
      ))}

      {/* Top Banner / Indicator */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900/90 backdrop-blur-md px-3 py-1.5 text-xs font-mono text-zinc-200 shadow-xl pointer-events-auto max-w-[calc(100%-24px)]">
        <div className="flex items-center gap-2">
          <ScreenShare className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="font-medium">
            {isLocal ? "Vous partagez votre écran" : `Écran partagé par ${presenterName}`}
          </span>
        </div>
        {isLocal && (
          <span className="text-[10px] text-zinc-400 border-l border-zinc-700 pl-2 hidden md:inline">
            Curseur visible en mode « Tout l&apos;écran »
          </span>
        )}
        {isLocal && onStopShare && (
          <Button
            size="sm"
            variant="destructive"
            onClick={onStopShare}
            className="ml-auto h-6 px-2.5 text-[10px] rounded-full"
          >
            Arrêter le partage
          </Button>
        )}
      </div>
    </div>
  );
}

function RemoteCameraPiPTile({
  participant,
  isPinned,
  onTogglePin,
}: {
  participant: RemoteParticipant;
  isPinned?: boolean;
  onTogglePin?: () => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [hasVideo, setHasVideo] = React.useState(false);
  const [isAudioMuted, setIsAudioMuted] = React.useState(false);
  const [isPortrait, setIsPortrait] = React.useState(false);

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setIsPortrait(videoRef.current.videoHeight > videoRef.current.videoWidth);
    }
  };

  React.useEffect(() => {
    let attachedVideoTrack: any = null;
    let attachedAudioTrack: any = null;

    const syncTracks = () => {
      const videoPubs = Array.from(participant.videoTrackPublications.values());
      const cameraPub = videoPubs.find((p) => p.source === Track.Source.Camera && p.isSubscribed && p.track);
      const activeVideoPub = cameraPub || videoPubs.find((p) => p.source !== Track.Source.ScreenShare && p.isSubscribed && p.track);

      if (activeVideoPub?.track && videoRef.current) {
        if (attachedVideoTrack !== activeVideoPub.track) {
          if (attachedVideoTrack) attachedVideoTrack.detach(videoRef.current);
          activeVideoPub.track.attach(videoRef.current);
          attachedVideoTrack = activeVideoPub.track;
        }
        setHasVideo(!activeVideoPub.isMuted);
      } else {
        if (attachedVideoTrack && videoRef.current) {
          attachedVideoTrack.detach(videoRef.current);
          attachedVideoTrack = null;
        }
        setHasVideo(false);
      }

      const audioPub = Array.from(participant.audioTrackPublications.values()).find(
        (p) => p.isSubscribed && p.track
      );
      if (audioPub?.track && audioRef.current) {
        if (attachedAudioTrack !== audioPub.track) {
          if (attachedAudioTrack) attachedAudioTrack.detach(audioRef.current);
          audioPub.track.attach(audioRef.current);
          attachedAudioTrack = audioPub.track;
        }
        setIsAudioMuted(audioPub.isMuted);
      } else {
        if (attachedAudioTrack && audioRef.current) {
          attachedAudioTrack.detach(audioRef.current);
          attachedAudioTrack = null;
        }
        setIsAudioMuted(true);
      }
    };

    syncTracks();
    participant.on(ParticipantEvent.TrackSubscribed, syncTracks);
    participant.on(ParticipantEvent.TrackUnsubscribed, syncTracks);
    participant.on(ParticipantEvent.TrackMuted, syncTracks);
    participant.on(ParticipantEvent.TrackUnmuted, syncTracks);

    return () => {
      participant.off(ParticipantEvent.TrackSubscribed, syncTracks);
      participant.off(ParticipantEvent.TrackUnsubscribed, syncTracks);
      participant.off(ParticipantEvent.TrackMuted, syncTracks);
      participant.off(ParticipantEvent.TrackUnmuted, syncTracks);
      if (attachedVideoTrack && videoRef.current) attachedVideoTrack.detach(videoRef.current);
      if (attachedAudioTrack && audioRef.current) attachedAudioTrack.detach(audioRef.current);
    };
  }, [participant]);

  const { isFr: smallTileIsFr } = useLanguage();
  const smallAiProfile = aiProfileFromAttributes(participant.attributes, smallTileIsFr ? "fr" : "en");
  const pName = smallAiProfile
    ? `${smallAiProfile.name} · ${smallAiProfile.title}`
    : participant.name || participant.identity || "Guest";

  return (
    <div
      className={`relative w-full ${
        isPortrait ? "aspect-[9/16]" : "aspect-video"
      } shrink-0 rounded-xl border ${
        isPinned ? "border-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.3)]" : "border-zinc-700/80"
      } bg-zinc-900/95 overflow-hidden shadow-md flex items-center justify-center backdrop-blur-md transition-all`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        onLoadedMetadata={handleLoadedMetadata}
        className={`h-full w-full ${
          isPortrait ? "object-contain bg-zinc-950" : "object-cover"
        } transition-opacity ${hasVideo ? "opacity-100" : "opacity-0"}`}
      />
      <audio ref={audioRef} autoPlay />
      {!hasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-400 border border-zinc-700">
            <Users className="h-3.5 w-3.5 text-primary" />
          </div>
          <span className="text-[9px] font-semibold text-zinc-300 truncate max-w-[90%]">{pName}</span>
        </div>
      )}
      <div className="absolute bottom-1 left-1 flex items-center gap-1 bg-zinc-950/80 backdrop-blur-md px-1.5 py-0.5 rounded text-[9px] font-mono text-zinc-300 border border-zinc-800">
        <span className="truncate max-w-[85px]">{pName}</span>
        {isAudioMuted && <MicOff className="h-2 w-2 text-destructive" />}
      </div>
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className={`absolute top-1 right-1 p-1 rounded-md text-[10px] border backdrop-blur-md transition-colors ${
            isPinned
              ? "bg-emerald-600 text-white border-emerald-400"
              : "bg-zinc-950/80 text-zinc-400 hover:text-white border-zinc-800"
          }`}
          title={isPinned ? "Détacher" : "Épingler en haut"}
        >
          {isPinned ? <PinOff className="h-2.5 w-2.5" /> : <Pin className="h-2.5 w-2.5" />}
        </button>
      )}
    </div>
  );
}

export function ActiveRoom({
  serverUrl,
  token,
  roomName,
  displayName,
  isHost,
  aiTeamEnabled = false,
  expectedInviteeName,
  initialAudioEnabled,
  initialVideoEnabled,
  onLeaveRoom,
  onRetryRoom,
}: ActiveRoomProps) {
  const { t, isFr } = useLanguage();
  const [connectionState, setConnectionState] = React.useState<string>("connecting");
  const [connectionError, setConnectionError] = React.useState<string | null>(null);
  const [inviteLinkStatus, setInviteLinkStatus] = React.useState("");
  const [audioEnabled, setAudioEnabled] = React.useState(initialAudioEnabled);
  const [videoEnabled, setVideoEnabled] = React.useState(initialVideoEnabled);
  const [screenSharing, setScreenSharing] = React.useState(false);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [participantsCount, setParticipantsCount] = React.useState(1);
  const [remoteParticipants, setRemoteParticipants] = React.useState<RemoteParticipant[]>([]);
  const [isLocked, setIsLocked] = React.useState(false);
  const [aiTeamBusy, setAiTeamBusy] = React.useState(false);
  const [aiTeamError, setAiTeamError] = React.useState<string | null>(null);
  // Visible on phones too (a title tooltip is not): "requested" until an agent joins.
  const [aiTeamRequestedAt, setAiTeamRequestedAt] = React.useState<number | null>(null);
  const [aiTeamPreset, setAiTeamPreset] = React.useState<"personal" | "product" | "all">("personal");
  const aiParticipants = remoteParticipants.filter(
    (p) => p.isAgent || Boolean(p.attributes?.["mhaf.ai.role"])
  );
  const aiTeamActive = aiParticipants.length > 0;

  React.useEffect(() => {
    if (!aiTeamRequestedAt) return;
    if (aiTeamActive) {
      setAiTeamRequestedAt(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setAiTeamRequestedAt(null);
      setAiTeamError(
        isFr
          ? "aucun agent n'a rejoint après 45 s. Le serveur des agents ne répond pas."
          : "no agent joined after 45 s. The agent server did not respond."
      );
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [aiTeamRequestedAt, aiTeamActive, isFr]);

  const [chatMessages, setChatMessages] = React.useState<ChatMessage[]>([
    {
      id: "sys-1",
      sender: "System",
      text: `Connected to LiveKit Room: ${roomName}. Token verified with ${
        isHost ? "Host / Room Admin" : "Attendee"
      } privileges.`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [messageInput, setMessageInput] = React.useState("");

  const localVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const localPipVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const carouselVerticalRef = React.useRef<HTMLDivElement | null>(null);
  const [participantsSidebarOpen, setParticipantsSidebarOpen] = React.useState(true);
  const roomRef = React.useRef<Room | null>(null);
  const localTracksRef = React.useRef<LocalTrack[]>([]);

  // Ensure browser getDisplayMedia requests continuous cursor capture
  React.useEffect(() => {
    if (typeof window !== "undefined" && navigator.mediaDevices?.getDisplayMedia) {
      const origGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getDisplayMedia = async (constraints?: DisplayMediaStreamOptions) => {
        const merged: any = { ...constraints };
        merged.cursor = "always";
        if (typeof merged.video === "object") {
          merged.video = {
            ...merged.video,
            cursor: "always",
          };
        } else if (merged.video === true || merged.video === undefined) {
          merged.video = { cursor: "always" };
        }
        return origGetDisplayMedia(merged);
      };
    }
  }, []);

  const [pinnedParticipantId, setPinnedParticipantId] = React.useState<string | null>(null);
  const [localIsPortrait, setLocalIsPortrait] = React.useState(false);
  const [localFitMode, setLocalFitMode] = React.useState<"fill" | "fit">("fill");
  const [localIsSpeaking, setLocalIsSpeaking] = React.useState(false);
  const recorderRef = React.useRef<MeetingRecorder | null>(null);
  const [recorderState, setRecorderState] = React.useState<RecorderState>({
    isRecording: false,
    durationSeconds: 0,
    formattedDuration: "00:00",
  });

  const handleLocalVideoMetadata = () => {
    if (localVideoRef.current) {
      setLocalIsPortrait(localVideoRef.current.videoHeight > localVideoRef.current.videoWidth);
    }
  };

  React.useEffect(() => {
    recorderRef.current = new MeetingRecorder((state) => {
      setRecorderState(state);
    });
    return () => {
      if (recorderRef.current) {
        recorderRef.current.stopRecording();
      }
    };
  }, []);

  const toggleRecording = async () => {
    if (!recorderRef.current) return;
    if (recorderState.isRecording) {
      recorderRef.current.stopRecording(`meet-${roomName}`);
    } else {
      const audioStreams: MediaStream[] = [];
      // 1. Host local active microphone (check localParticipant first, fallback to localTracksRef)
      const localMicPub = roomRef.current?.localParticipant?.getTrackPublication(Track.Source.Microphone);
      const hostMicTrack =
        localMicPub?.track?.mediaStreamTrack ||
        localTracksRef.current?.find((t) => t.kind === "audio")?.mediaStreamTrack;

      if (hostMicTrack && hostMicTrack.readyState === "live") {
        audioStreams.push(new MediaStream([hostMicTrack]));
      }

      // 2. All remote participants' audio
      remoteParticipants.forEach((p) => {
        p.audioTrackPublications.forEach((pub) => {
          if (pub.isSubscribed && pub.track?.mediaStreamTrack && pub.track.mediaStreamTrack.readyState === "live") {
            audioStreams.push(new MediaStream([pub.track.mediaStreamTrack]));
          }
        });
      });
      await recorderRef.current.startRecording(null, audioStreams);
    }
  };

  const pinnedParticipant = React.useMemo(() => {
    if (!pinnedParticipantId) return null;
    return remoteParticipants.find((p) => p.identity === pinnedParticipantId) || null;
  }, [pinnedParticipantId, remoteParticipants]);

  const [soundEffectsOn, setSoundEffectsOn] = React.useState(isSoundEffectsEnabled());
  const [externalRipples, setExternalRipples] = React.useState<ClickRipple[]>([]);
  const [externalPointers, setExternalPointers] = React.useState<ActivePointer[]>([]);

  const broadcastClickRipple = (xPercent: number, yPercent: number) => {
    if (roomRef.current?.localParticipant) {
      const payload = new TextEncoder().encode(
        JSON.stringify({
          type: "CLICK_RIPPLE",
          xPercent,
          yPercent,
        })
      );
      roomRef.current.localParticipant.publishData(payload, { reliable: true }).catch(() => {});
    }
  };

  const broadcastPointerMove = (xPercent: number, yPercent: number) => {
    if (roomRef.current?.localParticipant) {
      const payload = new TextEncoder().encode(
        JSON.stringify({
          type: "POINTER_MOVE",
          xPercent,
          yPercent,
          name: displayName,
        })
      );
      roomRef.current.localParticipant.publishData(payload, { reliable: false }).catch(() => {});
    }
  };

  const broadcastPointerLeave = () => {
    if (roomRef.current?.localParticipant) {
      const payload = new TextEncoder().encode(
        JSON.stringify({
          type: "POINTER_LEAVE",
        })
      );
      roomRef.current.localParticipant.publishData(payload, { reliable: false }).catch(() => {});
    }
  };

  const remoteScreenShare = React.useMemo(() => {
    for (const p of remoteParticipants) {
      for (const pub of p.videoTrackPublications.values()) {
        if (pub.source === Track.Source.ScreenShare && pub.isSubscribed && pub.track) {
          return {
            track: pub.track,
            presenterName: p.name || p.identity || "Guest",
            isLocal: false,
          };
        }
      }
    }
    return null;
  }, [remoteParticipants]);

  const localScreenTrack = React.useMemo(() => {
    if (!screenSharing || !roomRef.current?.localParticipant) return null;
    const pub = roomRef.current.localParticipant.getTrackPublication(Track.Source.ScreenShare);
    return pub?.track || null;
  }, [screenSharing, remoteParticipants]);

  const activeScreenShare = remoteScreenShare || (localScreenTrack ? {
    track: localScreenTrack,
    presenterName: `${displayName} (You)`,
    isLocal: true,
  } : null);

  React.useEffect(() => {
    const videoTrack = localTracksRef.current.find((t) => t.kind === "video");
    if (!videoTrack) return;

    if (activeScreenShare && localPipVideoRef.current) {
      videoTrack.attach(localPipVideoRef.current);
    } else if (!activeScreenShare && localVideoRef.current) {
      videoTrack.attach(localVideoRef.current);
    }
  }, [activeScreenShare, videoEnabled, connectionState]);

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setInviteLinkStatus("Invite link copied");
    } catch {
      setInviteLinkStatus("Copy failed — copy the URL from your address bar");
    }
    window.setTimeout(() => setInviteLinkStatus(""), 2500);
  };

  React.useEffect(() => {
    let mounted = true;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: VideoPresets.h720.resolution,
      },
      publishDefaults: {
        simulcast: true,
        videoCodec: "vp8",
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
        audioPreset: AudioPresets.speech,
        screenShareEncoding: {
          maxBitrate: 1_500_000, // 1.5 Mbps max (crystal-clear text without upload bufferbloat)
          maxFramerate: 15, // 15 fps gives ultra smooth presentations while saving 75% bandwidth
        },
        screenShareSimulcastLayers: [VideoPresets.h720],
      },
    });
    roomRef.current = room;

    const connectLiveKit = async () => {
      try {
        setConnectionState("connecting");
        setConnectionError(null);

        const updateRemoteParticipants = () => {
          if (!mounted) return;
          const remotes = Array.from(room.remoteParticipants.values());
          setRemoteParticipants(remotes);
          setParticipantsCount(1 + remotes.length);
        };

        // Set up event listeners
        room.on(RoomEvent.Connected, () => {
          if (!mounted) return;
          setConnectionState("connected");
          setConnectionError(null);
          updateRemoteParticipants();
        });

        room.on(RoomEvent.Disconnected, () => {
          if (!mounted) return;
          setConnectionState("disconnected");
          setConnectionError("The LiveKit connection ended. Check the network and reconnect to the room.");
        });

        room.on(RoomEvent.Reconnecting, () => {
          if (!mounted) return;
          setConnectionState("reconnecting");
        });

        room.on(RoomEvent.ParticipantConnected, () => {
          updateRemoteParticipants();
          playUserJoinSound();
        });
        room.on(RoomEvent.ParticipantAttributesChanged, () => {
          updateRemoteParticipants();
        });

        room.on(RoomEvent.ParticipantDisconnected, () => {
          updateRemoteParticipants();
          playUserLeaveSound();
        });
        room.on(RoomEvent.TrackSubscribed, updateRemoteParticipants);
        room.on(RoomEvent.TrackUnsubscribed, updateRemoteParticipants);
        room.on(RoomEvent.TrackMuted, updateRemoteParticipants);
        room.on(RoomEvent.TrackUnmuted, updateRemoteParticipants);

        room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant: any) => {
          if (!mounted) return;
          try {
            const decoded = new TextDecoder().decode(payload);
            const parsed = JSON.parse(decoded);

            if (parsed.type === "CLICK_RIPPLE") {
              const rippleId = `ext-${Date.now()}-${Math.random()}`;
              setExternalRipples((prev) => [
                ...prev.slice(-10),
                {
                  id: rippleId,
                  xPercent: parsed.xPercent,
                  yPercent: parsed.yPercent,
                  label: participant?.name || participant?.identity || "Presenter",
                },
              ]);
              setTimeout(() => {
                setExternalRipples((prev) => prev.filter((r) => r.id !== rippleId));
              }, 1600);
              return;
            }

            if (parsed.type === "POINTER_MOVE") {
              const peerIdentity = participant?.identity || "unknown";
              const peerName = parsed.name || participant?.name || participant?.identity || "Guest";
              setExternalPointers((prev) => {
                const filtered = prev.filter((p) => p.identity !== peerIdentity);
                return [
                  ...filtered,
                  {
                    identity: peerIdentity,
                    name: peerName,
                    xPercent: parsed.xPercent,
                    yPercent: parsed.yPercent,
                  },
                ];
              });
              return;
            }

            if (parsed.type === "POINTER_LEAVE") {
              const peerIdentity = participant?.identity || "unknown";
              setExternalPointers((prev) => prev.filter((p) => p.identity !== peerIdentity));
              return;
            }

            setChatMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-${Math.random()}`,
                sender: participant?.name || participant?.identity || "Peer",
                text: parsed.text || decoded,
                timestamp: new Date().toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              },
            ]);
            playMessageReceivedSound();
          } catch {
            // plain text fallback
          }
        });

        // Acquire local tracks with noise suppression, echo cancellation, and balanced frame rate
        try {
          const tracks = await createLocalTracks({
            audio: initialAudioEnabled
              ? {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                }
              : false,
            video: initialVideoEnabled
              ? {
                  resolution: VideoPresets.h720.resolution,
                  facingMode: "user",
                }
              : false,
          });
          localTracksRef.current = tracks;

          const videoTrack = tracks.find((t) => t.kind === "video");
          if (videoTrack && localVideoRef.current) {
            videoTrack.attach(localVideoRef.current);
          }
        } catch (mediaErr) {
          console.warn("[ActiveRoom] Local media capture skipped:", mediaErr);
        }

        // Connect to LiveKit server
        await room.connect(serverUrl, token);

        // Publish acquired tracks with simulcast and dtx
        for (const track of localTracksRef.current) {
          if (track.kind === "video") {
            await room.localParticipant.publishTrack(track, {
              simulcast: true,
              source: Track.Source.Camera,
              videoCodec: "vp8",
            });
          } else if (track.kind === "audio") {
            await room.localParticipant.publishTrack(track, {
              source: Track.Source.Microphone,
            });
          } else {
            await room.localParticipant.publishTrack(track);
          }
        }

        // Listen to local speaking events for Microsoft Teams-style active speaker ring
        room.localParticipant.on(ParticipantEvent.IsSpeakingChanged, (speaking: boolean) => {
          if (mounted) setLocalIsSpeaking(speaking);
        });
      } catch (err: any) {
        console.warn("[ActiveRoom] LiveKit connection failed:", err.message);
        localTracksRef.current.forEach((track) => track.stop());
        localTracksRef.current = [];
        if (mounted) {
          setConnectionState("error");
          setConnectionError(err.message || "Unable to connect to the meeting server.");
        }
      }
    };

    connectLiveKit();

    return () => {
      mounted = false;
      localTracksRef.current.forEach((track) => track.stop());
      room.disconnect();
    };
  }, [serverUrl, token, roomName, initialAudioEnabled, initialVideoEnabled]);

  const toggleAudio = async () => {
    const nextState = !audioEnabled;
    playToggleMuteSound(audioEnabled);
    setAudioEnabled(nextState);
    if (roomRef.current?.localParticipant) {
      await roomRef.current.localParticipant.setMicrophoneEnabled(nextState).catch(() => {});
    }
  };

  const toggleVideo = async () => {
    const nextState = !videoEnabled;
    setVideoEnabled(nextState);
    if (roomRef.current?.localParticipant) {
      await roomRef.current.localParticipant.setCameraEnabled(nextState).catch(() => {});
    }
  };

  const toggleScreenShare = async () => {
    const nextState = !screenSharing;
    try {
      if (roomRef.current?.localParticipant) {
        if (nextState) {
          const pub = await roomRef.current.localParticipant.setScreenShareEnabled(true, {
            audio: true,
            selfBrowserSurface: "include",
            surfaceSwitching: "include",
            systemAudio: "include",
            video: {
              cursor: "always",
              displaySurface: "monitor",
              frameRate: { ideal: 15, max: 20 },
            } as any,
            contentHint: "detail",
            resolution: VideoPresets.h1080.resolution,
          });
          const mediaStreamTrack = (pub?.track as any)?.mediaStreamTrack;
          if (mediaStreamTrack) {
            mediaStreamTrack.addEventListener(
              "ended",
              () => {
                setScreenSharing(false);
                playScreenShareStopSound();
              },
              { once: true }
            );
          }
          setScreenSharing(true);
          playScreenShareStartSound();
        } else {
          await roomRef.current.localParticipant.setScreenShareEnabled(false);
          setScreenSharing(false);
          playScreenShareStopSound();
        }
      } else {
        setScreenSharing(nextState);
      }
    } catch (err) {
      console.warn("Screen share error:", err);
      setScreenSharing(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: displayName,
      text: messageInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, newMsg]);
    playMessageSentSound();

    // Send across LiveKit data channel
    if (roomRef.current?.localParticipant) {
      const payload = new TextEncoder().encode(JSON.stringify({ text: newMsg.text }));
      roomRef.current.localParticipant.publishData(payload, { reliable: true }).catch(() => {});
    }

    setMessageInput("");
  };

  const toggleAiTeam = async () => {
    const localIdentity = roomRef.current?.localParticipant?.identity;
    if (!localIdentity || aiTeamBusy) return;
    setAiTeamBusy(true);
    setAiTeamError(null);
    try {
      const res = await fetch(`/api/meetings/${encodeURIComponent(roomName)}/ai-team`, {
        method: aiTeamActive ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: aiTeamActive ? undefined : JSON.stringify({ hostIdentity: localIdentity, team: aiTeamPreset }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `AI Team request failed (HTTP ${res.status}).`);
      }
      setAiTeamRequestedAt(aiTeamActive ? null : Date.now());
    } catch (err) {
      setAiTeamRequestedAt(null);
      setAiTeamError(err instanceof Error ? err.message : "AI Team request failed.");
    } finally {
      setAiTeamBusy(false);
    }
  };

  const handleLeave = () => {
    localTracksRef.current.forEach((track) => track.stop());
    roomRef.current?.disconnect();
    onLeaveRoom();
  };

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col overflow-hidden font-sans select-none">
      {/* Top Session Bar */}
      <header className="h-14 border-b border-zinc-800 bg-zinc-900/90 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <BrandLogo size="small" variant="white" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded">
                {roomName}
              </span>
            </div>
            <span className="text-[10px] text-zinc-400">
              {isFr ? "Rôle : " : "Role: "}
              <strong className={isHost ? "text-primary" : "text-zinc-300"}>
                {isHost ? (isFr ? "Hôte (Admin)" : "Host (Admin)") : (isFr ? "Invité" : "Guest")}
              </strong>
            </span>
          </div>
        </div>

        {/* Live Status Pill & Header Actions */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const next = !soundEffectsOn;
              setSoundEffectsOn(next);
              setSoundEffectsEnabled(next);
            }}
            className="h-8 w-8 p-0 border-zinc-700 text-zinc-300 hover:text-zinc-100"
            title={soundEffectsOn ? (isFr ? "Désactiver les effets sonores" : "Mute sound effects") : (isFr ? "Activer les effets sonores" : "Enable sound effects")}
            aria-label={soundEffectsOn ? (isFr ? "Désactiver les effets sonores" : "Mute sound effects") : (isFr ? "Activer les effets sonores" : "Enable sound effects")}
          >
            {soundEffectsOn ? <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> : <VolumeX className="h-3.5 w-3.5 text-zinc-500" />}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copyInviteLink}
            className="h-8 gap-1.5 border-zinc-700 px-2.5 text-zinc-300"
            aria-label={isFr ? "Copier le lien d'invitation" : "Copy meeting invite link"}
          >
            {inviteLinkStatus === "Invite link copied" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {inviteLinkStatus === "Invite link copied"
                ? (isFr ? "Lien copié !" : "Invite link copied")
                : (isFr ? "Inviter" : "Copy invite link")}
            </span>
          </Button>
          <span className="sr-only" role="status" aria-live="polite">{inviteLinkStatus}</span>

          <LanguageToggle variant="compact" />

          {/* In-Browser Recording Indicator */}
          {recorderState.isRecording && (
            <div
              className="flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-1 font-mono text-[11px] text-red-400 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.3)]"
              role="status"
              aria-live="polite"
            >
              <CircleDot className="h-3 w-3 text-red-500" />
              <span>REC {recorderState.formattedDuration}</span>
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              connectionState === "connected"
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                : connectionState === "error" || connectionState === "disconnected"
                  ? "bg-red-500/10 text-red-400 border-red-500/20"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/20"
            }`}
            role="status"
            aria-live="polite"
          >
            <Radio className={`h-3 w-3 ${connectionState === "connected" ? "animate-pulse" : ""}`} />
            <span>
              {connectionState === "connected"
                ? (isFr ? "SESSION EN DIRECT" : "SESSION LIVE")
                : connectionState === "error"
                  ? (isFr ? "ÉCHEC DE CONNEXION" : "CONNECTION FAILED")
                  : connectionState.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-1 text-zinc-400 font-mono text-[11px]">
            <Users className="h-3.5 w-3.5" />
            <span>{participantsCount}</span>
          </div>
        </div>
      </header>

      {/* Main Video Viewport & Sidebars */}
      <main className="flex-1 flex overflow-hidden relative">
        {connectionError && (
          <div className="absolute left-4 right-4 top-4 z-20 rounded-lg border border-red-500/30 bg-red-950/90 p-3 text-sm text-red-100 sm:left-6 sm:right-auto sm:max-w-lg" role="alert">
            <p>Could not stay connected to the meeting server. <span className="text-red-200/80">{connectionError}</span></p>
            <Button type="button" size="sm" variant="outline" onClick={onRetryRoom} className="mt-2 h-8 border-red-300/30 text-red-50 hover:bg-red-900">
              Return to pre-join and reconnect
            </Button>
          </div>
        )}
        {/* Main Stage: Screen Share with Right Vertical Participant Rail or Regular Grid */}
        {activeScreenShare ? (
          <div className="relative flex-1 h-full w-full bg-zinc-950 overflow-hidden flex flex-col md:flex-row">
            {/* Mobile-only Top Camera Spotlight (Pinned Participant or Host/You) */}
            <div className="md:hidden w-full shrink-0 bg-zinc-900/90 border-b border-zinc-800/80 px-3 py-1.5 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase text-zinc-300">
                  {pinnedParticipant
                    ? `Épinglé: ${pinnedParticipant.name || pinnedParticipant.identity}`
                    : "Caméra Hôte"}
                </span>
                {pinnedParticipant && (
                  <button
                    type="button"
                    onClick={() => setPinnedParticipantId(null)}
                    className="text-[10px] text-zinc-400 hover:text-white flex items-center gap-0.5 underline"
                  >
                    <PinOff className="h-2.5 w-2.5" /> Revenir à l&apos;hôte
                  </button>
                )}
              </div>

              {/* Mobile button to toggle participant drawer to choose who to pin */}
              <button
                type="button"
                onClick={() => setParticipantsSidebarOpen((prev) => !prev)}
                className="flex items-center gap-1 text-[11px] font-mono text-zinc-300 bg-zinc-800 px-2 py-0.5 rounded border border-zinc-700"
              >
                <Users className="h-3 w-3" />
                <span>Changer ({participantsCount})</span>
              </button>
            </div>

            {/* Mobile Spotlight Video Feed (Above ScreenShare on small screens) */}
            <div className="md:hidden w-full shrink-0 bg-zinc-950 flex justify-center py-1.5 px-2 border-b border-zinc-800/60 max-h-36">
              {pinnedParticipant ? (
                <div className="h-28 w-auto aspect-video max-w-full rounded-xl overflow-hidden border border-emerald-500/80 bg-zinc-900 shadow relative">
                  <RemoteCameraPiPTile
                    participant={pinnedParticipant}
                    isPinned={true}
                    onTogglePin={() => setPinnedParticipantId(null)}
                  />
                </div>
              ) : (
                <div className="h-28 w-auto aspect-video max-w-full rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900 shadow relative">
                  <video
                    ref={localPipVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover transform -scale-x-100 transition-opacity ${
                      videoEnabled ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  {!videoEnabled && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 text-[10px]">
                      <VideoOff className="h-4 w-4 mb-1" />
                      <span>{displayName} (Off)</span>
                    </div>
                  )}
                  <div className="absolute bottom-1 left-1 bg-zinc-950/80 px-1 py-0.5 rounded text-[8px] font-mono text-zinc-300">
                    {displayName} (Hôte)
                  </div>
                </div>
              )}
            </div>

            {/* Presentation Stage - Fits entirely without any overlap */}
            <div className="relative flex-1 h-full min-w-0 min-h-0 flex items-center justify-center p-1.5 sm:p-2 overflow-hidden">
              <ScreenShareStage
                track={activeScreenShare.track}
                presenterName={activeScreenShare.presenterName}
                isLocal={activeScreenShare.isLocal}
                onStopShare={activeScreenShare.isLocal ? toggleScreenShare : undefined}
                onBroadcastClick={broadcastClickRipple}
                onBroadcastPointerMove={broadcastPointerMove}
                onBroadcastPointerLeave={broadcastPointerLeave}
                externalRipples={externalRipples}
                externalPointers={externalPointers}
              />
            </div>

            {/* Right Vertical Participants Rail (Docked on right side, never masks screen share) */}
            <aside
              className={`${
                participantsSidebarOpen ? "w-48 sm:w-52 md:w-56" : "w-0 border-l-0 p-0 hidden md:flex"
              } shrink-0 h-full border-l border-zinc-800/90 bg-zinc-950/95 flex flex-col items-center py-2 px-2 z-20 transition-all duration-200 select-none overflow-hidden ${
                participantsSidebarOpen ? "absolute right-0 top-0 bottom-0 md:relative" : ""
              }`}
            >
              {/* Header / Toggle */}
              <div className="w-full flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-zinc-800/60 text-[11px] font-mono text-zinc-400 shrink-0">
                <span className="flex items-center gap-1.5 truncate">
                  <Users className="h-3 w-3 text-zinc-400" />
                  <span>Participants ({participantsCount})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setParticipantsSidebarOpen(false)}
                  className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded transition-colors"
                  title="Masquer la liste"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Scroll Up Button (^) */}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => carouselVerticalRef.current?.scrollBy({ top: -160, behavior: "smooth" })}
                className="h-7 w-full rounded-lg bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800 hover:text-white shrink-0 mb-1 border border-zinc-800/80 shadow-sm"
                aria-label="Faire défiler vers le haut"
              >
                <ChevronUp className="h-4 w-4" />
              </Button>

              {/* Vertical scrollable participants list */}
              <div
                ref={carouselVerticalRef}
                className="flex-1 w-full overflow-y-auto scrollbar-none scroll-smooth space-y-2 py-1 px-0.5"
              >
                {/* Local User Card */}
                <div className="relative w-full aspect-video rounded-xl border border-zinc-700/80 bg-zinc-900/95 overflow-hidden shadow-md flex items-center justify-center shrink-0">
                  <video
                    ref={localPipVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover transform -scale-x-100 transition-opacity ${
                      videoEnabled ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  {!videoEnabled && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-1">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-400 border border-zinc-700">
                        <VideoOff className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-[9px] font-medium text-zinc-300 truncate max-w-[90%]">
                        {displayName} (Camera Off)
                      </span>
                    </div>
                  )}
                  <div className="absolute bottom-1 left-1 flex items-center gap-1 bg-zinc-950/80 backdrop-blur-md px-1.5 py-0.5 rounded text-[9px] font-mono text-zinc-300 border border-zinc-800">
                    <span className="truncate max-w-[85px]">{displayName} (You)</span>
                    {!audioEnabled && <MicOff className="h-2 w-2 text-destructive" />}
                  </div>
                </div>

                {/* Remote Participants Cards with Pin Spotlight controls */}
                {remoteParticipants.map((p) => (
                  <RemoteCameraPiPTile
                    key={p.identity}
                    participant={p}
                    isPinned={pinnedParticipantId === p.identity}
                    onTogglePin={() =>
                      setPinnedParticipantId(pinnedParticipantId === p.identity ? null : p.identity)
                    }
                  />
                ))}
              </div>

              {/* Scroll Down Button (v) */}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => carouselVerticalRef.current?.scrollBy({ top: 160, behavior: "smooth" })}
                className="h-7 w-full rounded-lg bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800 hover:text-white shrink-0 mt-1 border border-zinc-800/80 shadow-sm"
                aria-label="Faire défiler vers le bas"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            </aside>

            {/* Floating button to reopen sidebar if collapsed */}
            {!participantsSidebarOpen && (
              <button
                type="button"
                onClick={() => setParticipantsSidebarOpen(true)}
                className="absolute right-3 top-3 z-30 flex items-center gap-1 bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 hover:text-white px-2.5 py-1.5 rounded-lg text-xs font-mono shadow-xl backdrop-blur-md transition-colors"
                title="Afficher les participants"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <Users className="h-3.5 w-3.5" />
                <span>{participantsCount}</span>
              </button>
            )}
          </div>
        ) : remoteParticipants.length === 1 ? (
          /* Optimized 2-Participant Layout: 100% viewport space, zero wasted black bars */
          <div className="flex-1 h-full w-full min-h-0 min-w-0 p-2 sm:p-3 flex flex-col md:flex-row gap-2 sm:gap-3 items-stretch justify-stretch overflow-hidden bg-zinc-950">
            {/* Local User Tile */}
            <div
              className={`group relative flex-1 h-full w-full min-h-0 min-w-0 rounded-2xl border transition-all duration-200 overflow-hidden shadow-md flex items-center justify-center ${
                localIsSpeaking
                  ? "border-blue-500 ring-2 ring-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.4)]"
                  : "border-zinc-800 hover:border-zinc-700 bg-zinc-900"
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={handleLocalVideoMetadata}
                className={`h-full w-full transition-opacity duration-300 ${
                  localFitMode === "fit" ? "object-contain bg-zinc-950" : "object-cover"
                } transform -scale-x-100 ${videoEnabled ? "opacity-100" : "opacity-0"}`}
              />

              {!videoEnabled && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-2 bg-gradient-to-b from-zinc-900 to-zinc-950">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-800/90 text-white font-bold text-xl border border-zinc-700/80 shadow-md">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold text-zinc-200">{displayName} (You)</span>
                  <span className="text-[11px] text-zinc-500 font-mono">Camera Off</span>
                </div>
              )}

              {/* Participant Name Badge (Teams Style) */}
              <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-mono text-zinc-200 border border-white/10 shadow-md">
                <span>{displayName} (You)</span>
                {!audioEnabled ? (
                  <MicOff className="h-3 w-3 text-red-400" />
                ) : localIsSpeaking ? (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" title="Speaking" />
                ) : null}
              </div>

              {/* Top-Right Fit/Fill Toggle (Teams Style) */}
              <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => setLocalFitMode(localFitMode === "fill" ? "fit" : "fill")}
                  className="p-1.5 rounded-lg border border-white/10 bg-black/60 text-zinc-300 hover:text-white hover:bg-black/80 backdrop-blur-md text-xs transition-colors shadow-sm"
                  title={localFitMode === "fill" ? "Fit to frame (show entire video)" : "Fill frame (crop borders)"}
                  aria-label={localFitMode === "fill" ? "Fit to frame" : "Fill frame"}
                >
                  {localFitMode === "fill" ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Remote Participant Tile (takes the remaining 50% space seamlessly) */}
            <RemoteParticipantTile
              participant={remoteParticipants[0]}
              isTwoPersonLayout={true}
              isPinned={pinnedParticipantId === remoteParticipants[0].identity}
              onTogglePin={() =>
                setPinnedParticipantId(
                  pinnedParticipantId === remoteParticipants[0].identity ? null : remoteParticipants[0].identity
                )
              }
            />
          </div>
        ) : (
          /* Main Stage Multi-Video Grid (3+ participants or waiting room, Teams-inspired gallery) */
          <div className="flex-1 h-full w-full min-h-0 min-w-0 p-2 sm:p-3 overflow-hidden bg-zinc-950 flex flex-col justify-center">
            {remoteParticipants.length === 0 ? (
              /* Waiting state: local user + invite card */
              <div className="h-full w-full grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-stretch justify-stretch">
                <div
                  className={`group relative h-full w-full min-h-0 min-w-0 rounded-2xl border transition-all duration-200 overflow-hidden shadow-md flex items-center justify-center ${
                    localIsSpeaking
                      ? "border-blue-500 ring-2 ring-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.4)]"
                      : "border-zinc-800 bg-zinc-900"
                  }`}
                >
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={handleLocalVideoMetadata}
                    className={`h-full w-full transition-opacity duration-300 ${
                      localFitMode === "fit" ? "object-contain bg-zinc-950" : "object-cover"
                    } transform -scale-x-100 ${videoEnabled ? "opacity-100" : "opacity-0"}`}
                  />
                  {!videoEnabled && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-2 bg-gradient-to-b from-zinc-900 to-zinc-950">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-800/90 text-white font-bold text-xl border border-zinc-700/80 shadow-md">
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-zinc-200">{displayName} (You)</span>
                      <span className="text-[11px] text-zinc-500 font-mono">Camera Off</span>
                    </div>
                  )}
                  <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-mono text-zinc-200 border border-white/10 shadow-md">
                    <span>{displayName} (You)</span>
                    {!audioEnabled && <MicOff className="h-3 w-3 text-red-400" />}
                  </div>
                </div>

                <div className="relative h-full w-full min-h-0 min-w-0 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 backdrop-blur-md overflow-hidden shadow-md flex flex-col items-center justify-center text-zinc-400 p-6 text-center space-y-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-800/80 text-zinc-400 border border-zinc-700 shadow-inner">
                    <Users className="h-7 w-7 text-primary" />
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <p className="text-sm font-semibold text-zinc-200">
                      {expectedInviteeName
                        ? isFr
                          ? `En attente de ${expectedInviteeName}...`
                          : `Waiting for ${expectedInviteeName} to join`
                        : isFr
                          ? "En attente d'autres participants..."
                          : "Waiting for other participants"}
                    </p>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {isFr
                        ? "Partagez le lien d'invitation avec le bouton ci-dessus. Les participants connectés s'afficheront en galerie style Teams."
                        : "Share the invite link using the button above. Connected participants will appear in Microsoft Teams-style Gallery view."}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* 3 or more participants: Adaptive Microsoft Teams Gallery Grid */
              <div
                className={`h-full w-full min-h-0 min-w-0 grid gap-2 sm:gap-3 items-stretch justify-stretch ${
                  remoteParticipants.length === 2
                    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:[&>*:nth-child(3):last-child]:col-span-2 sm:[&>*:nth-child(3):last-child]:max-w-[65%] sm:[&>*:nth-child(3):last-child]:mx-auto lg:[&>*:nth-child(3):last-child]:col-span-1 lg:[&>*:nth-child(3):last-child]:max-w-none"
                    : remoteParticipants.length === 3
                    ? "grid-cols-1 sm:grid-cols-2 sm:grid-rows-2"
                    : remoteParticipants.length <= 5
                    ? "grid-cols-2 lg:grid-cols-3"
                    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
                }`}
              >
                {/* Local User Tile */}
                <div
                  className={`group relative h-full w-full min-h-0 min-w-0 flex-1 rounded-2xl border transition-all duration-200 overflow-hidden shadow-md flex items-center justify-center ${
                    localIsSpeaking
                      ? "border-blue-500 ring-2 ring-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.4)]"
                      : "border-zinc-800 hover:border-zinc-700 bg-zinc-900"
                  }`}
                >
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={handleLocalVideoMetadata}
                    className={`h-full w-full transition-opacity duration-300 ${
                      localFitMode === "fit" ? "object-contain bg-zinc-950" : "object-cover"
                    } transform -scale-x-100 ${videoEnabled ? "opacity-100" : "opacity-0"}`}
                  />

                  {!videoEnabled && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 space-y-2 bg-gradient-to-b from-zinc-900 to-zinc-950">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-800/90 text-white font-bold text-xl border border-zinc-700/80 shadow-md">
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-zinc-200">{displayName} (You)</span>
                      <span className="text-[11px] text-zinc-500 font-mono">Camera Off</span>
                    </div>
                  )}

                  {/* Participant Name Badge (Teams Style) */}
                  <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-mono text-zinc-200 border border-white/10 shadow-md">
                    <span>{displayName} (You)</span>
                    {!audioEnabled ? (
                      <MicOff className="h-3 w-3 text-red-400" />
                    ) : localIsSpeaking ? (
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" title="Speaking" />
                    ) : null}
                  </div>

                  {/* Top-Right Fit/Fill Toggle (Teams Style) */}
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => setLocalFitMode(localFitMode === "fill" ? "fit" : "fill")}
                      className="p-1.5 rounded-lg border border-white/10 bg-black/60 text-zinc-300 hover:text-white hover:bg-black/80 backdrop-blur-md text-xs transition-colors shadow-sm"
                      title={localFitMode === "fill" ? "Fit to frame (show entire video)" : "Fill frame (crop borders)"}
                      aria-label={localFitMode === "fill" ? "Fit to frame" : "Fill frame"}
                    >
                      {localFitMode === "fill" ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Remote Participants */}
                {remoteParticipants.map((p) => (
                  <RemoteParticipantTile
                    key={p.identity}
                    participant={p}
                    isPinned={pinnedParticipantId === p.identity}
                    onTogglePin={() =>
                      setPinnedParticipantId(pinnedParticipantId === p.identity ? null : p.identity)
                    }
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Slide-out In-Meeting Chat Drawer */}
        {chatOpen && (
          <aside className="w-80 border-l border-zinc-800 bg-zinc-900 flex flex-col shrink-0 animate-in slide-in-from-right duration-200">
            <div className="h-12 border-b border-zinc-800 px-4 flex items-center justify-between text-xs font-bold text-zinc-200">
              <span>In-Meeting WebRTC Chat</span>
              <button
                onClick={() => setChatOpen(false)}
                className="text-zinc-400 hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 p-3 overflow-y-auto space-y-3 text-xs">
              {chatMessages.map((msg) => (
                <div key={msg.id} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span className="font-semibold text-zinc-300">{msg.sender}</span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <p className="bg-zinc-800/60 border border-zinc-700/40 rounded-lg p-2 text-zinc-200 break-words">
                    {msg.text}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="p-3 border-t border-zinc-800 flex gap-2">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={isFr ? "Écrivez un message..." : "Type a message..."}
                className="flex-1 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <Button type="submit" size="sm" className="h-8 px-2.5">
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </aside>
        )}
      </main>

      {isHost && !aiTeamActive && (aiTeamError || aiTeamRequestedAt) && (
        <div
          role={aiTeamError ? "alert" : "status"}
          className={`shrink-0 border-t px-4 py-1.5 text-center text-[11px] ${
            aiTeamError
              ? "border-red-500/40 bg-red-950/60 text-red-200"
              : "border-violet-500/30 bg-violet-950/60 text-violet-200"
          }`}
        >
          <Bot className="mr-1 inline h-3 w-3" aria-hidden="true" />
          {aiTeamError
            ? `${isFr ? "Équipe IA" : "AI Team"}: ${aiTeamError}`
            : isFr
            ? "Équipe IA demandée. Les agents arrivent dans quelques secondes..."
            : "AI Team requested. Agents are joining in a few seconds..."}
        </div>
      )}

      {aiTeamActive && (
        <div
          role="status"
          className="shrink-0 border-t border-violet-500/30 bg-violet-950/60 px-4 py-1.5 text-center text-[11px] text-violet-200"
        >
          <Bot className="mr-1 inline h-3 w-3" aria-hidden="true" />
          {isFr
            ? `${aiParticipants.length} participant(s) IA dans la réunion. Ils écoutent uniquement l'hôte et ne sont pas des humains.`
            : `${aiParticipants.length} AI participant(s) in this meeting. They listen to the host only and are not humans.`}
        </div>
      )}

      {/* Bottom Floating Control Bar */}
      <footer className="h-18 border-t border-zinc-800 bg-zinc-900 px-4 py-3 flex items-center justify-between shrink-0">
        {/* Host Moderation Controls */}
        <div className="flex items-center gap-2">
          {isHost && aiTeamEnabled && !aiTeamActive && (
            <select
              value={aiTeamPreset}
              onChange={(e) => setAiTeamPreset(e.target.value as "personal" | "product" | "all")}
              disabled={aiTeamBusy}
              aria-label={isFr ? "Choisir l'équipe IA" : "Choose AI team"}
              className="h-9 rounded-md border border-zinc-500 bg-zinc-800 px-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-violet-400"
            >
              <option value="personal">{isFr ? "Mon équipe (4)" : "My team (4)"}</option>
              <option value="product">{isFr ? "Équipe produit (3)" : "Product team (3)"}</option>
              <option value="all">{isFr ? "Tous (7)" : "Everyone (7)"}</option>
            </select>
          )}
          {isHost && aiTeamEnabled && (
            <Button
              variant="outline"
              size="sm"
              onClick={toggleAiTeam}
              disabled={aiTeamBusy}
              aria-pressed={aiTeamActive}
              title={
                aiTeamError ||
                (aiTeamPreset === "product"
                  ? "Nour (research), Yasmine (UX/UI), Karim (dev)"
                  : aiTeamPreset === "personal"
                  ? "Amine (advisor), Lina (brand), Hédi (talent manager), Rim (opportunities)"
                  : "Amine, Nour, Yasmine, Karim, Lina, Hédi, Rim")
              }
              className={`h-9 text-xs font-semibold gap-1.5 focus-visible:ring-2 focus-visible:ring-violet-300 ${
                aiTeamActive
                  ? "bg-zinc-800 text-white border-violet-400 hover:bg-zinc-700 hover:text-white"
                  : "bg-violet-700 text-white border-violet-700 hover:bg-violet-600 hover:text-white"
              } ${aiTeamError ? "!border-red-400" : ""}`}
            >
              {aiTeamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
              <span>
                {aiTeamActive
                  ? isFr ? "Retirer l'équipe IA" : "Remove AI Team"
                  : isFr ? "Ajouter l'équipe IA" : "Add AI Team"}
              </span>
            </Button>
          )}
          {isHost && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsLocked(!isLocked)}
              className={`h-9 text-xs gap-1.5 border-zinc-700 ${
                isLocked ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "text-zinc-300"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{isLocked ? (isFr ? "Salle verrouillée" : "Room Locked") : (isFr ? "Verrouiller" : "Lock Room")}</span>
            </Button>
          )}
        </div>

        {/* Central Media Controls */}
        <div className="flex items-center gap-3">
          {/* Mic */}
          <button
            type="button"
            id="room-mic-btn"
            onClick={toggleAudio}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
              audioEnabled
                ? "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            }`}
            aria-label={audioEnabled ? (isFr ? "Couper le micro" : "Mute microphone") : (isFr ? "Activer le micro" : "Unmute microphone")}
          >
            {audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          {/* Camera */}
          <button
            type="button"
            id="room-cam-btn"
            onClick={toggleVideo}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
              videoEnabled
                ? "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            }`}
            aria-label={videoEnabled ? (isFr ? "Couper la caméra" : "Turn off camera") : (isFr ? "Activer la caméra" : "Turn on camera")}
          >
            {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>

          {/* Screen Share */}
          <button
            type="button"
            id="room-screen-btn"
            onClick={toggleScreenShare}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
              screenSharing
                ? "bg-primary text-primary-foreground"
                : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            }`}
            aria-label={screenSharing ? (isFr ? "Arrêter le partage" : "Stop sharing screen") : (isFr ? "Partager l'écran" : "Share screen")}
          >
            <ScreenShare className="h-5 w-5" />
          </button>

          {/* Record Meeting (Option 1 - In-Browser): hidden until consent + room-wide indicator exist */}
          {inRoomRecordingEnabled && (
          <button
            type="button"
            id="room-record-btn"
            onClick={toggleRecording}
            className={`flex h-11 px-3.5 items-center gap-1.5 rounded-full transition-all text-xs font-semibold ${
              recorderState.isRecording
                ? "bg-red-600 text-white shadow-[0_0_15px_rgba(239,68,68,0.5)] animate-pulse"
                : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700 hover:text-white"
            }`}
            aria-label={recorderState.isRecording ? (isFr ? "Arrêter l'enregistrement" : "Stop recording") : (isFr ? "Enregistrer" : "Record")}
            title={
              recorderState.isRecording
                ? (isFr ? "Arrêter l'enregistrement (téléchargement direct WebM)" : "Stop recording (direct browser download)")
                : (isFr ? "Enregistrer la réunion (direct navigateur)" : "Record meeting (in-browser direct capture)")
            }
          >
            <CircleDot className={`h-4 w-4 ${recorderState.isRecording ? "text-white" : "text-red-500"}`} />
            <span>{recorderState.isRecording ? recorderState.formattedDuration : "REC"}</span>
          </button>
          )}

          {/* End / Leave Call */}
          <button
            type="button"
            id="room-leave-btn"
            onClick={handleLeave}
            className="flex h-11 px-4 items-center gap-2 justify-center rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold text-xs transition-colors"
          >
            <PhoneOff className="h-4 w-4" />
            <span>{isFr ? "Quitter" : "Leave Call"}</span>
          </button>
        </div>

        {/* Right Chat Toggle */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChatOpen(!chatOpen)}
            className="h-9 text-xs gap-1.5 border-zinc-700 text-zinc-300"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{isFr ? "Messagerie" : "Chat"}</span>
          </Button>
        </div>
      </footer>
    </div>
  );
}
