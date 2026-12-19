import React, { useEffect, useRef, useState } from 'react';
import { CallSession } from '../types';
import {
  addIceCandidate,
  subscribeCallSession,
  subscribeIceCandidates,
  updateCallStatus,
} from '../chatService';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface CallOverlayProps {
  call: CallSession;
  currentUid: string;
  isIncoming: boolean;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  call: initialCall,
  currentUid,
  isIncoming,
  onClose,
}) => {
  const [call, setCall] = useState<CallSession>(initialCall);
  const [phase, setPhase] = useState<'ringing' | 'connecting' | 'connected' | 'ended'>(
    isIncoming ? 'ringing' : 'connecting'
  );
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(initialCall.callType === 'video');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [duration, setDuration] = useState(0);
  const [mediaError, setMediaError] = useState('');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const startedRef = useRef(false);

  const cleanup = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
  };

  // Subscribe to live call document updates
  useEffect(() => {
    const unsub = subscribeCallSession(initialCall.id, (updated) => {
      if (!updated) {
        cleanup();
        onClose();
        return;
      }
      setCall(updated);
      if (updated.status === 'ended' || updated.status === 'rejected' || updated.status === 'missed') {
        setPhase('ended');
        cleanup();
        setTimeout(onClose, 900);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCall.id]);

  // Call duration timer once connected
  useEffect(() => {
    if (phase !== 'connected') return;
    const id = window.setInterval(() => setDuration((d) => d + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const initPeer = async (role: 'caller' | 'callee') => {
    if (startedRef.current) return;
    startedRef.current = true;
    setMediaError('');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: initialCall.callType === 'video',
      });
    } catch (err: any) {
      setMediaError(
        err?.name === 'NotAllowedError'
          ? 'Microphone/camera permission denied. Please grant access in Android Settings or your browser.'
          : err?.message || 'Unable to access microphone/camera.'
      );
      return;
    }

    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (evt) => {
      if (remoteVideoRef.current && evt.streams[0]) {
        remoteVideoRef.current.srcObject = evt.streams[0];
        setPhase('connected');
      }
    };

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        addIceCandidate(initialCall.id, role, evt.candidate.toJSON()).catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setPhase('connected');
    };

    const unsubIce = subscribeIceCandidates(
      initialCall.id,
      role === 'caller' ? 'callee' : 'caller',
      async (candidate) => {
        try {
          if (pcRef.current?.remoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
          }
        } catch {
          // Ignore stale candidates
        }
      }
    );

    if (role === 'caller') {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await updateCallStatus(initialCall.id, {
        offer: { type: offer.type, sdp: offer.sdp || '' },
      });

      const unsubAnswer = subscribeCallSession(initialCall.id, async (latest) => {
        if (latest?.answer && pcRef.current && !pcRef.current.remoteDescription) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(latest.answer));
          setPhase('connected');
          unsubAnswer();
        }
      });
    } else {
      const offer = call.offer || initialCall.offer;
      if (offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await updateCallStatus(initialCall.id, {
        status: 'active',
        acceptedNow: true,
        joinUid: currentUid,
        answer: { type: answer.type, sdp: answer.sdp || '' },
      });
      setPhase('connected');
    }

    return () => unsubIce();
  };

  // Auto-start caller side
  useEffect(() => {
    if (!isIncoming) {
      initPeer('caller');
    }
    return () => {
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAccept = async () => {
    setPhase('connecting');
    await initPeer('callee');
  };

  const handleReject = async () => {
    await updateCallStatus(call.id, {
      status: 'rejected',
      endedBy: currentUid,
      endedNow: true,
    }).catch(() => {});
    cleanup();
    onClose();
  };

  const handleEnd = async () => {
    await updateCallStatus(call.id, {
      status: 'ended',
      endedBy: currentUid,
      endedNow: true,
    }).catch(() => {});
    cleanup();
    onClose();
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = !next;
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#0b0b0c',
        color: '#fff',
        zIndex: 200,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 24,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* Top Info */}
      <div style={{ textAlign: 'center', marginTop: 12 }}>
        <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#a1a1aa' }}>
          {call.callType === 'video' ? 'Video Call' : 'Audio Call'} {call.isGroup ? '· Group' : ''}
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 4px' }}>{call.title || call.callerName}</h2>
        <div style={{ fontSize: 14, color: phase === 'connected' ? '#4ade80' : '#d4d4d8' }}>
          {phase === 'ringing' && 'Incoming call...'}
          {phase === 'connecting' && 'Connecting...'}
          {phase === 'connected' && formatDuration(duration)}
          {phase === 'ended' && 'Call ended'}
        </div>
      </div>

      {/* Video Stage */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          margin: '20px 0',
          borderRadius: 16,
          overflow: 'hidden',
          background: '#18181b',
        }}
      >
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: call.callType === 'video' ? 'block' : 'none',
          }}
        />
        {call.callType === 'audio' && (
          <div
            style={{
              width: 108,
              height: 108,
              borderRadius: 999,
              background: '#c81e24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            {(call.title || call.callerName || 'A').slice(0, 1).toUpperCase()}
          </div>
        )}

        {call.callType === 'video' && (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{
              position: 'absolute',
              bottom: 14,
              right: 14,
              width: 112,
              height: 150,
              objectFit: 'cover',
              borderRadius: 10,
              border: '2px solid rgba(255,255,255,0.25)',
              background: '#000',
            }}
          />
        )}

        {mediaError && (
          <div
            style={{
              position: 'absolute',
              bottom: 18,
              left: 18,
              right: 18,
              background: 'rgba(185,28,28,0.92)',
              color: '#fff',
              padding: '10px 14px',
              borderRadius: 8,
              fontSize: 13,
              textAlign: 'center',
            }}
          >
            {mediaError}
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
        {phase === 'ringing' && isIncoming ? (
          <>
            <button
              type="button"
              onClick={handleReject}
              style={{
                padding: '14px 28px',
                borderRadius: 999,
                border: 'none',
                background: '#dc2626',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Reject
            </button>
            <button
              type="button"
              onClick={handleAccept}
              style={{
                padding: '14px 28px',
                borderRadius: 999,
                border: 'none',
                background: '#16a34a',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Accept
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMic}
              style={{
                padding: '12px 18px',
                borderRadius: 999,
                border: '1px solid #3f3f46',
                background: micOn ? '#27272a' : '#dc2626',
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {micOn ? 'Mute' : 'Unmute'}
            </button>

            {call.callType === 'video' && (
              <button
                type="button"
                onClick={toggleCam}
                style={{
                  padding: '12px 18px',
                  borderRadius: 999,
                  border: '1px solid #3f3f46',
                  background: camOn ? '#27272a' : '#dc2626',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {camOn ? 'Camera Off' : 'Camera On'}
              </button>
            )}

            <button
              type="button"
              onClick={toggleSpeaker}
              style={{
                padding: '12px 18px',
                borderRadius: 999,
                border: '1px solid #3f3f46',
                background: speakerOn ? '#27272a' : '#52525b',
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {speakerOn ? 'Speaker On' : 'Muted Spk'}
            </button>

            <button
              type="button"
              onClick={handleEnd}
              style={{
                padding: '12px 26px',
                borderRadius: 999,
                border: 'none',
                background: '#dc2626',
                color: '#fff',
                fontWeight: 700,
                fontSize: 13.5,
                cursor: 'pointer',
              }}
            >
              End Call
            </button>
          </>
        )}
      </div>
    </div>
  );
};
