import { useEffect, useRef, useState } from "react";
import { cropAndCompress, loadImage, type Crop } from "../images";
import { useStore, type PendingImage } from "../store";

/**
 * Visas när en bild klistras in. Eleven drar en ruta runt den uppgift det gäller
 * (eller väljer hela bilden). Bilden komprimeras innan den läggs på sidan.
 */
export function CropDialog() {
  const pending = useStore((s) => s.pendingImage);
  // key: ny bild ger ett nytt, nollställt formulär.
  return pending ? <CropForm key={pending.src} pending={pending} /> : null;
}

function CropForm({ pending }: { pending: PendingImage }) {
  const setPending = useStore((s) => s.setPendingImage);
  const addImage = useStore((s) => s.addImage);
  const imgRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [rect, setRect] = useState<Crop | null>(null); // i visningspixlar
  const start = useRef<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadImage(pending.src).then((i) => alive && setNatural({ w: i.naturalWidth, h: i.naturalHeight }));
    return () => {
      alive = false;
    };
  }, [pending.src]);

  const local = (e: React.PointerEvent): [number, number] => {
    const r = imgRef.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(e.clientX - r.left, r.width)), Math.max(0, Math.min(e.clientY - r.top, r.height))];
  };

  const finish = async (useCrop: boolean) => {
    if (!natural || !imgRef.current) return;
    setBusy(true);
    try {
      let crop: Crop | null = null;
      if (useCrop && rect && rect.w > 8 && rect.h > 8) {
        const k = natural.w / imgRef.current.getBoundingClientRect().width;
        crop = { x: rect.x * k, y: rect.y * k, w: rect.w * k, h: rect.h * k };
      }
      const out = await cropAndCompress(pending.src, crop);
      addImage(pending.pageIndex, out.src, out.w, out.h);
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Beskär uppgiften">
      <div className="modal crop">
        <h2>Lägg in uppgift</h2>
        <p>Dra en ruta runt uppgiften du ska jobba med, eller använd hela bilden.</p>
        <div
          className="crop-area"
          onPointerDown={(e) => {
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            start.current = local(e);
            setRect({ x: start.current[0], y: start.current[1], w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            const [x, y] = local(e);
            const [sx, sy] = start.current;
            setRect({ x: Math.min(x, sx), y: Math.min(y, sy), w: Math.abs(x - sx), h: Math.abs(y - sy) });
          }}
          onPointerUp={() => (start.current = null)}
        >
          <img ref={imgRef} src={pending.src} alt="Inklistrad uppgift" draggable={false} />
          {rect && <div className="crop-rect" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />}
        </div>
        <div className="modal-actions">
          <button onClick={() => setPending(null)} disabled={busy}>
            Avbryt
          </button>
          <button onClick={() => void finish(false)} disabled={busy || !natural}>
            Använd hela
          </button>
          <button className="primary" onClick={() => void finish(true)} disabled={busy || !rect || rect.w < 8}>
            Beskär
          </button>
        </div>
      </div>
    </div>
  );
}
