import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";

/**
 * Kamera direkt i appen. Attributet capture="environment" på en filväljare
 * öppnar bara en mapp på Chromebook, så vi använder getUserMedia i stället.
 * Den tagna bilden går vidare till beskärningsdialogen som en vanlig uppgift.
 */
export function CameraDialog({ onFallback }: { onFallback: () => void }) {
  const open = useStore((s) => s.cameraOpen);
  return open ? <Camera onFallback={onFallback} /> : null;
}

function Camera({ onFallback }: { onFallback: () => void }) {
  const close = () => useStore.getState().setCameraOpen(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const devicesRef = useRef<MediaDeviceInfo[]>([]);
  const [deviceIndex, setDeviceIndex] = useState(-1); // -1 = låt webbläsaren välja (bakre kameran om den finns)
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    const device = devicesRef.current[deviceIndex];
    navigator.mediaDevices
      .getUserMedia({
        video: device
          ? { deviceId: { exact: device.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then(async (s) => {
        if (!alive) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        if (alive) {
          devicesRef.current = all;
          setDevices(all);
          setReady(true);
        }
      })
      .catch((e: DOMException) => {
        if (!alive) return;
        setError(
          e.name === "NotAllowedError"
            ? "Appen fick inte använda kameran. Tillåt kameran i webbläsaren (ikonen i adressfältet), eller välj en bild i stället."
            : e.name === "NotFoundError"
              ? "Hittade ingen kamera."
              : `Kameran gick inte att starta (${e.name}).`,
        );
      });
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceIndex]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    const s = useStore.getState();
    s.setCameraOpen(false);
    s.setPendingImage({ src: canvas.toDataURL("image/jpeg", 0.92), pageIndex: s.activePage });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Kamera">
      <div className="modal crop">
        <h2>Fota uppgiften</h2>
        {error ? (
          <p className="camera-error">{error}</p>
        ) : (
          <video ref={videoRef} className="camera-video" playsInline muted />
        )}
        <div className="modal-actions">
          <button
            onClick={() => {
              close();
              onFallback();
            }}
          >
            Välj bild i stället
          </button>
          {devices.length > 1 && !error && (
            <button
              onClick={() => {
                setReady(false);
                setDeviceIndex((i) => (i + 1) % devices.length);
              }}
            >
              Byt kamera
            </button>
          )}
          <span className="spacer" />
          <button onClick={close}>Avbryt</button>
          <button className="primary" onClick={capture} disabled={!ready || !!error}>
            Ta bild
          </button>
        </div>
      </div>
    </div>
  );
}
