import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** QR-Code als SVG, auf dem Gerät erzeugt: Der Einladungslink geht an keinen fremden Dienst. */
export function QrCode({ inhalt, titel, className }: { inhalt: string; titel: string; className?: string }) {
  const { pfad, seite } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(inhalt);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    // 4 Felder Rand gehören zum QR-Code, sonst erkennen ihn manche Kameras nicht
    return { pfad: d, seite: n + 8 };
  }, [inhalt]);
  return (
    <svg viewBox={`0 0 ${seite} ${seite}`} role="img" aria-label={titel} shapeRendering="crispEdges" className={className}>
      <rect width={seite} height={seite} fill="#fff" />
      <path d={pfad} fill="#000" />
    </svg>
  );
}
