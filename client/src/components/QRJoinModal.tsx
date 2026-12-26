import { useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, Wifi, X } from 'lucide-react';
import { useState } from 'react';

interface QRJoinModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  joinUrl: string;
}

export function QRJoinModal({ open, onClose, roomCode, joinUrl }: QRJoinModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in non-HTTPS LAN contexts
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="qr-modal-title"
      onClose={() => onClose()}
      className="w-[min(92vw,28rem)]"
    >
      <div className="relative rounded-3xl border border-white/25 bg-[#0C2D4E] p-6 text-slate-50 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close join QR code"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>

        <h1 id="qr-modal-title" className="font-display text-2xl font-bold text-white pr-10">
          Scan to Join Room
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-sky-200/90">
          <Wifi className="h-4 w-4 shrink-0" />
          Connect phones to the same Wi-Fi network.
        </p>

        <div className="mt-5 flex flex-col items-center gap-4">
          <div className="rounded-2xl bg-white p-4 shadow-paper">
            <QRCodeSVG value={joinUrl} size={220} level="M" includeMargin={false} />
          </div>

          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-sky-300">
              Room Code
            </div>
            <div className="font-display text-5xl font-bold tracking-[0.2em] text-amber-300">
              {roomCode}
            </div>
          </div>

          <div className="flex w-full items-center gap-2 rounded-xl border border-white/15 bg-slate-950/45 px-3 py-2">
            <code className="flex-1 truncate text-xs text-sky-100">{joinUrl}</code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy join link"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/25 text-sky-200 hover:bg-sky-500/40"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
