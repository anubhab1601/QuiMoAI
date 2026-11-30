'use client';

import React, { useRef } from 'react';
import { Download } from 'lucide-react';
import type { PosterOutputData } from '@/lib/types';

interface PosterRendererProps {
  poster: PosterOutputData;
}

export function PosterRenderer({ poster }: PosterRendererProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${poster.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'quimo-poster'}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 900;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 1200, 900);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${poster.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'quimo-poster'}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const { palette, shapes } = poster;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded border border-outline-variant overflow-hidden bg-surface-low">
        <svg
          ref={svgRef}
          viewBox="0 0 800 600"
          className="w-full h-auto block"
          role="img"
          aria-label={`Generated poster: ${poster.title}`}
        >
          <rect width="800" height="600" fill={palette.background} />
          <rect
            x="24"
            y="24"
            width="752"
            height="552"
            fill={palette.surface}
            rx="12"
            opacity="0.45"
          />

          {/* Geometric Art Direction Shapes */}
          {shapes.map((shape, idx) => {
            const cx = (shape.x / 100) * 800;
            const cy = (shape.y / 100) * 600;
            const r = (shape.size / 100) * 260;

            if (shape.type === 'circle') {
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={shape.color}
                  opacity={shape.opacity}
                />
              );
            }
            if (shape.type === 'ring') {
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={shape.color}
                  strokeWidth="12"
                  opacity={shape.opacity}
                />
              );
            }
            if (shape.type === 'rect') {
              return (
                <rect
                  key={idx}
                  x={cx - r / 2}
                  y={cy - r / 2}
                  width={r * 1.4}
                  height={r}
                  rx="6"
                  fill={shape.color}
                  opacity={shape.opacity}
                  transform={
                    shape.rotation
                      ? `rotate(${shape.rotation} ${cx} ${cy})`
                      : undefined
                  }
                />
              );
            }
            if (shape.type === 'triangle') {
              const p1 = `${cx},${cy - r}`;
              const p2 = `${cx + r},${cy + r * 0.75}`;
              const p3 = `${cx - r},${cy + r * 0.75}`;
              return (
                <polygon
                  key={idx}
                  points={`${p1} ${p2} ${p3}`}
                  fill={shape.color}
                  opacity={shape.opacity}
                />
              );
            }
            return (
              <line
                key={idx}
                x1={cx}
                y1={cy}
                x2={Math.min(750, cx + r * 2.2)}
                y2={cy}
                stroke={shape.color}
                strokeWidth="4"
                opacity={shape.opacity}
              />
            );
          })}

          {/* Editorial Grid Accent */}
          <line
            x1="64"
            y1="340"
            x2="736"
            y2="340"
            stroke={palette.primary}
            strokeWidth="3"
          />

          {/* Poster Meta Kicker */}
          <text
            x="64"
            y="92"
            fill={palette.primary}
            fontSize="18"
            fontWeight="700"
            letterSpacing="1.5"
            fontFamily="sans-serif"
          >
            {poster.subtitle.toUpperCase()}
          </text>

          {/* Main Poster Headline (with two-line wrap safety) */}
          <foreignObject x="64" y="362" width="672" height="130">
            <div
              style={{
                color: palette.text,
                fontFamily: 'sans-serif',
                fontWeight: 700,
                fontSize: '44px',
                lineHeight: 1.08,
                letterSpacing: '-0.02em',
                wordBreak: 'break-word',
              }}
            >
              {poster.title}
            </div>
          </foreignObject>

          {/* Bottom Details & Tagline */}
          <text
            x="64"
            y="518"
            fill={palette.mutedText}
            fontSize="20"
            fontWeight="600"
            fontFamily="sans-serif"
          >
            {poster.dateOrMeta}
          </text>
          <text
            x="64"
            y="548"
            fill={palette.accent}
            fontSize="16"
            fontWeight="600"
            fontFamily="monospace"
          >
            {poster.tagline}
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-outline">
          Layout: {poster.layout} · 1200×900px vector export
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download SVG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
