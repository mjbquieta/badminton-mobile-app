'use client';

import type { SportId } from '@matchly/types';
import { Check, Copy, ExternalLink, Tv, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import React, { useEffect, useState } from 'react';

export interface ShareLiveModalProps {
  open: boolean;
  onClose: () => void;
  sessionName: string;
  shareCode: string;
  sportId: SportId;
}

export function ShareLiveModal({
  open,
  onClose,
  sessionName,
  shareCode,
  sportId,
}: ShareLiveModalProps) {
  const [origin, setOrigin] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const relativePath = `/live/${shareCode}`;
  const fullUrl = origin ? `${origin}${relativePath}` : relativePath;
  const isPickleball = sportId === 'pickleball';
  const accentButton = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-live-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-stage-border bg-stage text-white shadow-2xl">
        <div
          className={`h-1 w-full ${
            isPickleball ? 'bg-pickleball' : 'bg-badminton'
          }`}
        />

        <div className="flex items-start justify-between gap-3 border-b border-stage-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-stage-card text-zinc-200">
              <Tv className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="share-live-modal-title"
                className="text-base font-bold tracking-tight text-white"
              >
                Share Live TV Display
              </h2>
              <p className="truncate text-xs text-zinc-400">{sessionName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stage-border bg-stage-card text-zinc-300 transition-colors hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-6">
          <div className="flex flex-col items-center gap-3">
            <div className="rounded-2xl bg-white p-4 shadow-lg">
              <QRCodeSVG
                value={fullUrl}
                size={192}
                level="M"
                includeMargin={false}
              />
            </div>
            <p className="text-center text-xs text-zinc-400">
              Scan to open the zero-login live court board on any phone, tablet,
              or venue TV.
            </p>
          </div>

          <div className="rounded-xl border border-stage-border bg-stage-card px-4 py-3 text-center">
            <span className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
              Session Code
            </span>
            <span className="mt-1 block font-mono text-2xl font-bold tracking-[0.25em] text-white">
              {shareCode}
            </span>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="share-live-url"
              className="block text-xs font-medium text-zinc-300"
            >
              Public Live URL
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-live-url"
                type="text"
                readOnly
                value={fullUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="min-w-0 flex-1 rounded-xl border border-stage-border bg-zinc-950/70 px-3 py-2.5 font-mono text-xs text-zinc-200 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${accentButton}`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-stage-border pt-4">
            <a
              href={relativePath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-stage-border bg-stage-card px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Live TV View</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-stage-border px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:text-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
