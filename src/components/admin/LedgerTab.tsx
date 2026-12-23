import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { AdminState, Bid, Transaction } from '../../types';
import type { AppService } from '../../lib/service';
import { TeamLogo } from '../Brand';
import { Modal, StatusPill } from '../common';
import { TabularNumber } from '../TabularNumber';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTime, formatMoney, formatSignedMoney } from '../../lib/format';

type SubTab = 'bids' | 'transactions' | 'audit';

export default function LedgerTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const auction = state.auction!;
  const [sub, setSub] = useState<SubTab>('bids');
  const [busy, setBusy] = useState(false);

  const [voidTarget, setVoidTarget] = useState<Bid | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Transaction | null>(null);
  const [reason, setReason] = useState('');

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      toast.success(label);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {([
          ['bids', `Bids (${state.bids.length})`],
          ['transactions', `Ledger (${state.transactions.length})`],
          ['audit', `Audit Log (${state.audit.length})`],
        ] as [SubTab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSub(key)}
            className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
              sub === key
                ? 'border-[#E15F03] bg-[#E15F03] text-[#14110F]'
                : 'border-[#D7D7D7]/15 bg-[#26211F]/55 text-[#D7D7D7]/80 hover:bg-[#26211F]/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {sub === 'bids' && (
        <div className="glass-soft overflow-hidden rounded-3xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-[#D7D7D7]/10 bg-[#14110F]/65 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#D7D7D7]/50">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Lot / Player</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Placed by</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {state.bids.map((bid) => {
                  const lot = state.lots.find((l) => l.id === bid.lot_id);
                  const player = lot ? state.pool.find((p) => p.player_id === lot.player_id)?.player : null;
                  const team = state.teams.find((t) => t.id === bid.team_id);
                  const canVoid = bid.status === 'leading' && lot && ['bidding', 'paused'].includes(lot.status);
                  return (
                    <tr key={bid.id} className="hover:bg-[#26211F]/55">
                      <td className="px-4 py-3 text-[#D7D7D7]/65">{formatDateTime(bid.created_at)}</td>
                      <td className="px-4 py-3 font-semibold text-[#D7D7D7]">
                        {lot ? `#${lot.lot_number}` : '—'} {player?.ign || ''}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <TeamLogo team={team} size="xs" />
                          <span className="text-[#D7D7D7]/90">{team?.short_name || '—'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#D7D7D7]/65">{bid.placed_by_name}</td>
                      <td className="px-4 py-3 font-pixel text-[11px] text-[#D7D7D7]"><TabularNumber value={formatMoney(bid.amount, auction)} /></td>
                      <td className="px-4 py-3"><StatusPill status={bid.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {canVoid ? (
                          <button
                            type="button"
                            disabled={busy}
                            className="rounded-lg border border-[#E15F03]/45 bg-[#E15F03]/15 px-2.5 py-1 text-[10px] font-bold text-[#E15F03] hover:bg-[#E15F03]/15"
                            onClick={() => { setVoidTarget(bid); setReason(''); }}
                          >
                            Void
                          </button>
                        ) : (
                          <span className="text-[#D7D7D7]/35">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'transactions' && (
        <div className="glass-soft overflow-hidden rounded-3xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[#D7D7D7]/10 bg-[#14110F]/65 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#D7D7D7]/50">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Delta</th>
                  <th className="px-4 py-3">After</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {state.transactions.map((tx) => {
                  const team = state.teams.find((t) => t.id === tx.team_id);
                  const alreadyReversed = state.transactions.some((other) => other.reverses_transaction_id === tx.id);
                  const canReverse = !alreadyReversed && !['sale_reversal', 'correction'].includes(tx.type);
                  return (
                    <tr key={tx.id} className="hover:bg-[#26211F]/55">
                      <td className="px-4 py-3 text-[#D7D7D7]/65">{formatDateTime(tx.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <TeamLogo team={team} size="xs" />
                          <span className="text-[#D7D7D7]">{team?.short_name || '—'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3"><span className="chip !text-[9px]">{tx.type.replaceAll('_', ' ')}</span></td>
                      <td className="px-4 py-3 text-[#D7D7D7]/80">{tx.description}</td>
                      <td className={`px-4 py-3 font-pixel text-[11px] ${tx.amount >= 0 ? 'text-[#F28316]' : 'text-[#E15F03]'}`}>
                        <TabularNumber value={formatSignedMoney(tx.amount, auction)} />
                      </td>
                      <td className="px-4 py-3 text-[#D7D7D7]/65">{formatMoney(tx.budget_after, auction)}</td>
                      <td className="px-4 py-3 text-right">
                        {canReverse ? (
                          <button
                            type="button"
                            disabled={busy}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F28316]/40 bg-[#E15F03]/15 px-2.5 py-1 text-[10px] font-bold text-[#F28316] hover:bg-[#E15F03]/15"
                            onClick={() => { setReverseTarget(tx); setReason(''); }}
                          >
                            <RotateCcw size={11} /> Reverse
                          </button>
                        ) : (
                          <span className="text-[#D7D7D7]/35">{alreadyReversed ? 'Reversed' : '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'audit' && (
        <div className="glass-soft divide-y divide-white/[0.05] rounded-3xl">
          {state.audit.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs">
              <div>
                <span className="chip mr-2 !text-[9px]">{entry.action.replaceAll('_', ' ')}</span>
                <span className="font-semibold text-[#D7D7D7]">{entry.summary}</span>
                <span className="ml-2 text-[#D7D7D7]/50">by {entry.actor_name}</span>
              </div>
              <span className="text-[11px] text-[#D7D7D7]/50">{formatDateTime(entry.created_at)}</span>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title="Void leading bid"
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setVoidTarget(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy}
            className="btn-danger"
            onClick={() => {
              if (!voidTarget) return;
              void run('Bid voided', async () => {
                await service.adminVoidBid(voidTarget.id, reason || 'Voided from bids ledger');
                setVoidTarget(null);
              });
            }}
          >
            Void Bid
          </button>
        </>}
      >
        <div className="space-y-3">
          <p className="text-sm text-[#D7D7D7]/80">
            Void this {voidTarget ? formatMoney(voidTarget.amount, auction) : ''} bid and the lot drops back to the last valid one.
          </p>
          <input className="field" placeholder="Reason for voiding…" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>

      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title="Reverse ledger entry"
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setReverseTarget(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy}
            className="btn-danger"
            onClick={() => {
              if (!reverseTarget) return;
              void run('Transaction reversed', async () => {
                await service.adminReverseTransaction(reverseTarget.id, reason);
                setReverseTarget(null);
              });
            }}
          >
            Reverse Entry
          </button>
        </>}
      >
        <div className="space-y-3">
          <p className="text-sm text-[#D7D7D7]/80">
            Reversing <strong>{reverseTarget?.description}</strong> puts the money back in the team budget and returns any sold player to the pool.
          </p>
          <input className="field" required placeholder="Required reason…" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
