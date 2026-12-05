import { Sparkles } from 'lucide-react';
import type { Intent } from '@/types/domain';

const INTENT_STYLE: Record<Intent, { label: string; color: string }> = {
  hot: { label: 'Hot', color: '#B0705F' },
  warm: { label: 'Warm', color: '#C4A961' },
  cold: { label: 'Cold', color: '#7FA37F' },
};

export function SummaryCard({
  summaryShort,
  detailed,
  intent,
  quotes,
  nextAction,
  suggestedFollowUp,
  onConfirmRequirements,
}: {
  summaryShort: string;
  detailed?: string | null;
  intent?: Intent | null;
  quotes?: string[] | null;
  nextAction?: string | null;
  suggestedFollowUp?: string | null;
  onConfirmRequirements?: () => void;
}) {
  const intentStyle = intent ? INTENT_STYLE[intent] : null;
  return (
    <div className="surface border border-hairline rounded-card p-5" style={{ background: 'linear-gradient(180deg, var(--surface-raised), var(--surface))' }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-accent">
          <Sparkles size={14} />
          <span className="label-caps">AI call summary</span>
        </div>
        {intentStyle && (
          <span
            className="rounded-pill px-2.5 py-0.5 text-[11px] font-medium"
            style={{ background: `${intentStyle.color}22`, color: intentStyle.color }}
          >
            {intentStyle.label} intent
          </span>
        )}
      </div>
      <p className="mt-3 text-[15px] leading-relaxed">{summaryShort}</p>
      {detailed && <p className="text-muted text-sm mt-2 leading-relaxed">{detailed}</p>}
      {quotes && quotes.length > 0 && (
        <div className="mt-4 space-y-2">
          {quotes.slice(0, 3).map((q, i) => (
            <blockquote key={i} className="border-l-2 border-hairline pl-3 text-sm italic text-muted">
              “{q}”
            </blockquote>
          ))}
        </div>
      )}
      {(nextAction || suggestedFollowUp) && (
        <div className="mt-4 rounded-tile bg-accent-soft p-3">
          <p className="label-caps">Suggested next step</p>
          {nextAction && <p className="text-sm mt-1">{nextAction}</p>}
          {suggestedFollowUp && <p className="text-muted text-xs mt-0.5">{suggestedFollowUp}</p>}
        </div>
      )}
      {onConfirmRequirements && (
        <button
          onClick={onConfirmRequirements}
          className="mt-4 w-full rounded-pill border border-hairline px-4 py-2 text-sm hover:bg-accent-soft transition-colors"
        >
          Review extracted requirements
        </button>
      )}
    </div>
  );
}
