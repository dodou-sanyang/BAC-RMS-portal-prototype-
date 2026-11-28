import React from 'react';

export const BAC_LOGO_DATA_URL =
  'data:image/jpeg;base64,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';

interface EmblemProps {
  className?: string;
  size?: number;
}

export const CouncilEmblem: React.FC<EmblemProps> = ({ className = 'w-12 h-12', size }) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 rounded-full bg-white p-0.5 border-2 border-[#d4af37] shadow-sm overflow-hidden ${className}`}
      style={size ? { width: size, height: size } : undefined}
    >
      <img
        src={BAC_LOGO_DATA_URL}
        alt="Brikama Area Council Official Logo"
        className="w-full h-full object-contain rounded-full"
      />
    </div>
  );
};

let transparentBacLogoPromise: Promise<string> | null = null;

export function getTransparentBacLogoPng(): Promise<string> {
  if (transparentBacLogoPromise) return transparentBacLogoPromise;
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(BAC_LOGO_DATA_URL);
  }

  transparentBacLogoPromise = new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 107;
        const h = img.naturalHeight || 160;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(BAC_LOGO_DATA_URL);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const minChannel = Math.min(r, g, b);
          if (minChannel >= 238) {
            data[i + 3] = 0;
          } else if (minChannel >= 212) {
            const ratio = (238 - minChannel) / 26;
            data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, ratio)));
          }
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(BAC_LOGO_DATA_URL);
      }
    };
    img.onerror = () => resolve(BAC_LOGO_DATA_URL);
    img.src = BAC_LOGO_DATA_URL;
  });

  return transparentBacLogoPromise;
}

