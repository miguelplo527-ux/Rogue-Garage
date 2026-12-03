import { useMemo } from 'react';
import { formatMoney } from '../../utils/formatters';

function buildMatrix(text, size = 21) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  // Esquineros de referencia tipo QR (3 esquinas)
  const drawFinder = (startR, startC) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const rr = startR + r;
        const cc = startC + c;
        if (rr < size && cc < size) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[rr][cc] = isBorder || isCenter;
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      grid[r][c] = ((seed >>> 24) & 1) === 1;
    }
  }

  return grid;
}

export default function PaymentQrCard({ reference, paymentMethod, accountLabel, accountValue, holderName, amount }) {
  const payload = `ROGUE GARAGE|REF:${reference}|METHOD:${paymentMethod}|ACCT:${accountValue}|AMOUNT:${Number(amount || 0)}`;
  const size = 21;
  const matrix = useMemo(() => buildMatrix(payload, size), [payload]);

  return (
    <div
      style={{
        background: '#10141b',
        border: '1px solid #c8a874',
        borderRadius: '10px',
        padding: '1.25rem',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '1.25rem',
        alignItems: 'center',
        marginTop: '1rem',
        marginBottom: '1rem',
      }}
    >
      <div
        style={{
          background: '#fff',
          padding: '10px',
          borderRadius: '8px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          width="148"
          height="148"
          viewBox={`0 0 ${size} ${size}`}
          shapeRendering="crispEdges"
          aria-label={`Código QR de pago por ${formatMoney(amount)}`}
        >
          <rect width={size} height={size} fill="#ffffff" />
          {matrix.map((row, r) =>
            row.map((cell, c) =>
              cell ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#10141b" /> : null
            )
          )}
        </svg>
      </div>

      <div style={{ flex: 1, minWidth: '220px' }}>
        <div style={{ fontSize: '0.8rem', color: '#aab2c0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Monto exacto a enviar ({paymentMethod})
        </div>
        <div style={{ fontSize: '1.65rem', fontWeight: 'bold', color: '#c8a874', margin: '0.2rem 0 0.6rem 0' }}>
          {formatMoney(amount)}
        </div>
        <div style={{ fontSize: '0.88rem', color: '#e2e8f0', lineHeight: 1.5 }}>
          <div><strong>{accountLabel}:</strong> {accountValue}</div>
          <div><strong>Titular:</strong> {holderName}</div>
          <div><strong>Referencia:</strong> {reference}</div>
        </div>
        <small style={{ display: 'block', color: '#aab2c0', marginTop: '0.6rem' }}>
          Envía exactamente este valor y comparte la referencia al confirmar tu pago.
        </small>
      </div>
    </div>
  );
}