import { useEffect, useRef, useState } from "react";
import {
  formatVideoInputError,
  resolveVideoInputOpacityTransition
} from "../lib/videoInputConfig";

function stopMediaStream(stream) {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch (_) {}
    });
  } catch (_) {}
}

/**
 * Instant-standby Live Input layer (capture card from switcher).
 * Keeps the video stream warm once configured and fades opacity in/out following
 * ProPresenter's Live Input layer + Look screen override + GlobalBackground transition.
 */
export function VideoInputLayer({
  deviceId = "",
  label = "",
  visible = false,
  transition = null,
  onStatusChange = null
}) {
  const videoRef = useRef(null);
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  const labelRef = useRef(label);
  labelRef.current = label;
  const [hasStream, setHasStream] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);
  const statusStateRef = useRef("idle");

  useEffect(() => {
    const cleanId = String(deviceId || "").trim();
    const emitStatus = (next) => {
      statusStateRef.current = next.state;
      onStatusChangeRef.current?.({
        ...next,
        deviceId: cleanId,
        label: labelRef.current || "",
        updatedAt: Date.now()
      });
    };

    if (!cleanId) {
      setHasStream(false);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      emitStatus({ state: "idle", errorCode: "", message: "" });
      return undefined;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setHasStream(false);
      emitStatus({
        state: "error",
        errorCode: "Unsupported",
        message: "Browser/runtime ini tidak mendukung akses capture card."
      });
      return undefined;
    }

    let cancelled = false;
    let activeStream = null;
    emitStatus({ state: "connecting", errorCode: "", message: "" });

    navigator.mediaDevices
      .getUserMedia({
        video: {
          deviceId: { exact: cleanId },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      })
      .then((stream) => {
        if (cancelled) {
          stopMediaStream(stream);
          return;
        }
        activeStream = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          const p = vid.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
        setHasStream(true);
        const videoTrack = stream.getVideoTracks?.()[0] || null;
        if (videoTrack) {
          videoTrack.onended = () => {
            if (!cancelled) {
              setHasStream(false);
              emitStatus({
                state: "error",
                errorCode: "TrackEnded",
                message: "Sinyal capture card terputus. Cek kabel atau tunggu perangkat tersambung ulang."
              });
            }
          };
        }
        emitStatus({
          state: "ready",
          errorCode: "",
          message: ""
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setHasStream(false);
        emitStatus({
          state: "error",
          errorCode: String(err?.name || "Error"),
          message: formatVideoInputError(err)
        });
      });

    return () => {
      cancelled = true;
      if (videoRef.current) {
        try {
          videoRef.current.srcObject = null;
        } catch (_) {}
      }
      stopMediaStream(activeStream);
    };
  }, [deviceId, retrySeq]);

  // Retry automatically when a capture card is plugged back in while in error state
  useEffect(() => {
    const cleanId = String(deviceId || "").trim();
    if (!cleanId || typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) {
      return undefined;
    }
    const onDeviceChange = () => {
      if (statusStateRef.current === "error") {
        setRetrySeq((n) => n + 1);
      }
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", onDeviceChange);
    };
  }, [deviceId]);

  if (!String(deviceId || "").trim()) return null;

  const isShown = Boolean(visible && hasStream);
  const opacityTransition = resolveVideoInputOpacityTransition(transition);

  return (
    <div
      className={`pro-video-input-layer ${isShown ? "visible" : "standby"}`}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 1,
        overflow: "hidden",
        pointerEvents: "none",
        opacity: isShown ? 1 : 0,
        transition: opacityTransition,
        transform: "translateZ(0)",
        backfaceVisibility: "hidden"
      }}
      aria-hidden={!isShown}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
          pointerEvents: "none"
        }}
      />
    </div>
  );
}
