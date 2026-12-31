import { useState } from 'react';
import { Check, Download, Receipt, Trophy } from 'lucide-react';
import { getActiveModifiers } from '../modifiers';
import { MatchReceipt as MatchReceiptData } from '../types';

const END_REASON_SHORT: Record<MatchReceiptData['endReason'], string> = {
  STOP: 'STOP CALL',
  LAST_CHANCE: 'LAST CHANCE',
  DECK_EMPTY: 'EMPTY DECK',
  FOUR_MERMAIDS: 'MERMAID WIN',
};

function drawReceiptCanvas(receipt: MatchReceiptData): HTMLCanvasElement {
  const width = 680;
  const activeMods = getActiveModifiers(receipt.modifiers);
  const tagLine = [
    receipt.extraSalt ? 'Extra Salt' : null,
    receipt.extraPepper ? 'Extra Pepper' : null,
    ...activeMods.map((m) => m.shortLabel),
  ].filter(Boolean) as string[];

  const height =
    330 +
    receipt.players.length * 64 +
    (receipt.awards.length > 0 ? 58 + receipt.awards.length * 44 : 0) +
    (tagLine.length > 0 ? 34 : 0);

  const canvas = document.createElement('canvas');
  const dpr = 2;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // Outer ocean frame
  ctx.fillStyle = '#071B33';
  ctx.fillRect(0, 0, width, height);

  // Paper receipt body
  const padX = 28;
  const topY = 24;
  const bodyW = width - padX * 2;
  const bodyH = height - 48;
  ctx.fillStyle = '#FEFDF8';
  ctx.fillRect(padX, topY, bodyW, bodyH);

  // Decorative jagged top/bottom receipt notches
  ctx.fillStyle = '#071B33';
  const tooth = 16;
  for (let x = padX; x < padX + bodyW; x += tooth) {
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x + tooth / 2, topY + 8);
    ctx.lineTo(x + tooth, topY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, topY + bodyH);
    ctx.lineTo(x + tooth / 2, topY + bodyH - 8);
    ctx.lineTo(x + tooth, topY + bodyH);
    ctx.closePath();
    ctx.fill();
  }

  let y = topY + 46;
  const centerX = width / 2;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('SEA SALT & PAPER', centerX, y);
  y += 24;

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('★ OFFICIAL MATCH RECEIPT ★', centerX, y);
  y += 22;

  const dateStr = new Date(receipt.completedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillStyle = '#64748B';
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `ROOM ${receipt.roomCode}  •  ${dateStr}  •  ${receipt.totalRounds} RD${receipt.totalRounds === 1 ? '' : 'S'}  •  TO ${receipt.targetScore} PTS`,
    centerX,
    y
  );
  y += 18;

  if (tagLine.length > 0) {
    ctx.fillStyle = '#0E7490';
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`MODS: ${tagLine.join(' · ')}`, centerX, y + 6);
    y += 26;
  }

  const drawDashed = (lineY: number) => {
    ctx.save();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(padX + 26, lineY);
    ctx.lineTo(padX + bodyW - 26, lineY);
    ctx.stroke();
    ctx.restore();
  };

  drawDashed(y + 4);
  y += 28;

  // Section: Final Standings
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('RANK  PLAYER', padX + 30, y);
  ctx.textAlign = 'right';
  ctx.fillText('FINAL PTS', padX + bodyW - 30, y);
  y += 16;

  for (const p of receipt.players) {
    if (p.isWinner) {
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(padX + 22, y - 4, bodyW - 44, 52);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = p.isWinner ? '#92400E' : '#334155';
    ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`#${p.rank}`, padX + 30, y + 20);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${p.avatar} ${p.name}${p.isWinner ? ' 👑' : ''}`, padX + 78, y + 20);

    ctx.fillStyle = '#64748B';
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `Rds won ${p.roundsWon} · Duos ${p.duosPlayed} · Steals ${p.stealsMade} · Best +${p.biggestRound}`,
      padX + 78,
      y + 39
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = p.isWinner ? '#B45309' : '#0F172A';
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${p.finalScore}`, padX + bodyW - 30, y + 28);
    y += 62;
  }

  drawDashed(y - 4);
  y += 22;

  if (receipt.awards.length > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('MATCH AWARDS', padX + 30, y);
    y += 24;

    for (const award of receipt.awards) {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(padX + 26, y - 18, bodyW - 52, 34);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${award.emoji} ${award.title}`, padX + 38, y + 3);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${award.winnerAvatar} ${award.winnerName} (${award.statLabel})`, padX + bodyW - 38, y + 3);
      y += 44;
    }
    drawDashed(y - 8);
    y += 18;
  }

  // Footer stamp
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0E7490';
  ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`ENDED BY: ${END_REASON_SHORT[receipt.endReason]}  •  THANK YOU FOR PLAYING!`, centerX, y + 10);

  return canvas;
}

export function MatchReceipt({ receipt }: { receipt: MatchReceiptData }) {
  const [downloaded, setDownloaded] = useState(false);
  const activeMods = getActiveModifiers(receipt.modifiers);
  const formattedDate = new Date(receipt.completedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleDownloadPng = () => {
    const canvas = drawReceiptCanvas(receipt);
    const triggerDownload = (href: string) => {
      const a = document.createElement('a');
      a.href = href;
      const stamp = new Date(receipt.completedAt).toISOString().slice(0, 10);
      a.download = `sea-salt-paper-receipt-${receipt.roomCode}-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2200);
    };

    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        triggerDownload(url);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    } else {
      triggerDownload(canvas.toDataURL('image/png'));
    }
  };

  return (
    <section
      aria-label="Match Receipt"
      className="receipt-card relative mx-auto mt-5 w-full max-w-2xl rounded-2xl border border-amber-200/70 bg-[#FEFDF8] p-5 sm:p-6 text-slate-900 shadow-2xl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-dashed border-slate-300 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-black uppercase tracking-[0.2em] text-sky-800">
            <Receipt className="h-3.5 w-3.5" />
            Official Match Receipt
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
            Sea Salt &amp; Paper • Room {receipt.roomCode}
          </h2>
          <p className="font-mono text-[11px] font-semibold text-slate-600">
            {formattedDate} • {receipt.totalRounds} round{receipt.totalRounds === 1 ? '' : 's'} • First to {receipt.targetScore} pts • {END_REASON_SHORT[receipt.endReason]}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-amber-300 shadow transition hover:bg-slate-800 active:scale-95"
        >
          {downloaded ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              Saved PNG!
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Save Receipt PNG
            </>
          )}
        </button>
      </div>

      {(receipt.extraSalt || receipt.extraPepper || activeMods.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {receipt.extraSalt && (
            <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-900">
              🧂 Extra Salt
            </span>
          )}
          {receipt.extraPepper && (
            <span className="rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-rose-900">
              🌶️ Extra Pepper
            </span>
          )}
          {activeMods.map((mod) => (
            <span
              key={mod.key}
              className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-900"
            >
              {mod.emoji} {mod.shortLabel}
            </span>
          ))}
        </div>
      )}

      {/* Podium line items */}
      <div className="mt-4 divide-y divide-dashed divide-slate-300 font-mono text-sm">
        {receipt.players.map((p) => (
          <div
            key={p.playerId}
            className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg ${
              p.isWinner ? 'bg-amber-100/80' : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 text-center font-bold text-slate-600 shrink-0">
                {p.isWinner ? <Trophy className="mx-auto h-4 w-4 text-amber-600" /> : `#${p.rank}`}
              </span>
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base shadow-sm"
                style={{ backgroundColor: p.avatarColor }}
              >
                {p.avatar}
              </span>
              <div className="min-w-0">
                <div className="font-sans font-extrabold text-slate-900 truncate">
                  {p.name}
                  {p.isWinner && (
                    <span className="ml-1.5 rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-slate-950">
                      Winner
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-semibold text-slate-600">
                  Rds won {p.roundsWon} • Duos {p.duosPlayed} • Steals {p.stealsMade} • Best +{p.biggestRound}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className={`text-xl font-black ${p.isWinner ? 'text-amber-700' : 'text-slate-900'}`}>
                {p.finalScore}
              </div>
              <div className="text-[9px] font-bold uppercase text-slate-500">pts</div>
            </div>
          </div>
        ))}
      </div>

      {/* Highlight Awards */}
      {receipt.awards.length > 0 && (
        <div className="mt-4 border-t-2 border-dashed border-slate-300 pt-3.5">
          <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mb-2">
            Match Awards
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {receipt.awards.map((award) => (
              <div
                key={award.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-1.5 font-bold text-slate-900 min-w-0">
                  <span aria-hidden="true">{award.emoji}</span>
                  <span className="truncate">{award.title}</span>
                </div>
                <div className="text-right shrink-0 font-mono text-[11px] font-bold text-sky-900">
                  {award.winnerAvatar} {award.winnerName}
                  <span className="block text-[10px] font-semibold text-slate-500">
                    {award.statLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="mt-4 border-t-2 border-dashed border-slate-300 pt-3 text-center font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
        ★ Fair Seas • Rematch Anytime ★
      </p>
    </section>
  );
}
