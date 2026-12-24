import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Plus, Save, Trash2 } from 'lucide-react';
import type { AdminState, Auction } from '../../types';
import { DEFAULT_RANK_BASE_PRICES, VALORANT_RANK_TIERS } from '../../types';
import type { AppService } from '../../lib/service';
import { useToast } from '../../contexts/ToastContext';

function toLocalDatetimeValue(isoStr: string | null | undefined): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeValue(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

export default function SettingsTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const [form, setForm] = useState<Auction>(state.auction!);
  const [busy, setBusy] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    if (state.auction) setForm(state.auction);
  }, [state.auction?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const normalizeRegistrationUrl = (raw: string): string => {
    const value = raw.trim();
    if (!value) return '';
    try {
      const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) ? value : `https://${value}`;
      const url = new URL(candidate);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
    } catch {
      return '';
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const rawReg = (form.registration_url || '').trim();
    const cleanReg = normalizeRegistrationUrl(rawReg);
    if (rawReg && !cleanReg) {
      toast.error('Registration link must be a valid http:// or https:// URL.');
      return;
    }
    const nextForm = { ...form, registration_url: cleanReg };
    setForm(nextForm);
    setBusy(true);
    try {
      await service.saveAuction(nextForm);
      await refresh();
      toast.success('Auction settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const updateTier = (idx: number, key: 'min' | 'increment', value: number) => {
    const next = [...form.bid_increment_tiers];
    next[idx] = { ...next[idx], [key]: value };
    setForm({ ...form, bid_increment_tiers: next });
  };

  const updateRankPrice = (tier: string, raw: string) => {
    const n = raw === '' ? 0 : Number(raw);
    setForm({
      ...form,
      rank_base_prices: {
        ...DEFAULT_RANK_BASE_PRICES,
        ...(form.rank_base_prices || {}),
        [tier]: Number.isFinite(n) && n >= 0 ? n : 0,
      },
    });
  };

  const applyRankPricesToPool = async () => {
    setBusy(true);
    try {
      await service.saveAuction(form);
      const updated = await service.applyRankBasePrices();
      await refresh();
      toast.success(`Saved rank prices and updated ${updated} pool player${updated === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to apply rank base prices.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async () => {
    if (newPw.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      toast.error('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await service.changeAdminPassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      toast.success('Admin password updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => { void handleSave(e); }} className="space-y-6">
      {/* General */}
      <div className="glass-soft rounded-3xl p-5 sm:p-6">
        <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Event Identity</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Auction Name</label>
            <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Subtitle</label>
            <input className="field" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Venue</label>
            <input className="field" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Season</label>
            <input className="field" value={form.season} onChange={(e) => setForm({ ...form, season: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">
              Auction Day &amp; Start Time (Hero Countdown)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                className="field flex-1 min-w-[220px]"
                value={toLocalDatetimeValue(form.scheduled_start_at)}
                onChange={(e) => setForm({ ...form, scheduled_start_at: fromLocalDatetimeValue(e.target.value) })}
              />
              {form.scheduled_start_at && (
                <button
                  type="button"
                  className="btn-ghost !min-h-11 !px-3.5 !text-[11px]"
                  onClick={() => setForm({ ...form, scheduled_start_at: null })}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Description</label>
            <textarea className="field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <div className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Homepage Hero Headline</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#D7D7D7]/50">Line 1</label>
                <input
                  className="field"
                  value={form.hero_line_one ?? ''}
                  placeholder="Sixty GITAM players."
                  onChange={(e) => setForm({ ...form, hero_line_one: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#D7D7D7]/50">Line 2</label>
                <input
                  className="field"
                  value={form.hero_line_two ?? ''}
                  placeholder="Eight campus teams."
                  onChange={(e) => setForm({ ...form, hero_line_two: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#D7D7D7]/50">Line 3 (Orange)</label>
                <input
                  className="field"
                  value={form.hero_line_three ?? ''}
                  placeholder="Who gets who?"
                  onChange={(e) => setForm({ ...form, hero_line_three: e.target.value })}
                />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[#D7D7D7]/50">These three lines appear in the main headline on the home page.</p>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">
              Registration Link (Homepage REGISTER NOW Button)
            </label>
            <input
              type="text"
              inputMode="url"
              className="field"
              value={form.registration_url ?? ''}
              placeholder="https://forms.gle/..."
              onChange={(e) => setForm({ ...form, registration_url: e.target.value })}
            />
            <p className="mt-1.5 text-[11px] text-[#D7D7D7]/50">
              The “Scroll down to register” pill scrolls visitors to the REGISTER NOW button at the bottom of the home page, which opens this link.
            </p>
          </div>
        </div>
      </div>

      {/* Economy & Timers */}
      <div className="glass-soft rounded-3xl p-5 sm:p-6">
        <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Budgets & Countdown Rules</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Currency Symbol</label>
            <input className="field" value={form.currency_symbol} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Default Team Budget</label>
              <button
                type="button"
                disabled={busy}
                className="text-[10px] font-bold text-[#F28316] hover:underline"
                onClick={() => {
                  const targetBudget = Number(form.budget_total);
                  if (!Number.isFinite(targetBudget) || targetBudget <= 0) {
                    toast.error('Budget must be greater than zero.');
                    return;
                  }
                  void (async () => {
                    setBusy(true);
                    try {
                      await service.saveAuction(form);
                      const toUpdate = state.teams.filter((t) => t.budget_total !== targetBudget);
                      await Promise.all(toUpdate.map((t) => service.saveTeam({
                        id: t.id,
                        name: t.name,
                        short_name: t.short_name,
                        primary_color: t.primary_color,
                        secondary_color: t.secondary_color,
                        logo_url: t.logo_url,
                        budget_total: targetBudget,
                        min_squad_size: t.min_squad_size,
                        max_squad_size: t.max_squad_size,
                        sort_order: t.sort_order,
                        is_active: t.is_active,
                      })));
                      await refresh();
                      toast.success('Applied budget to all teams');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed to update team budgets.');
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                Apply to all teams
              </button>
            </div>
            <input type="number" min={1} className="field" value={form.budget_total} onChange={(e) => setForm({ ...form, budget_total: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Min Squad Size</label>
            <input type="number" min={0} className="field" value={form.min_squad_size} onChange={(e) => setForm({ ...form, min_squad_size: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Max Squad Size</label>
            <input type="number" min={1} className="field" value={form.max_squad_size} onChange={(e) => setForm({ ...form, max_squad_size: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Lot Timer (s)</label>
            <input type="number" min={3} className="field" value={form.bid_timer_seconds} onChange={(e) => setForm({ ...form, bid_timer_seconds: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Bid Extension (s)</label>
            <input type="number" min={0} className="field" value={form.bid_extension_seconds} onChange={(e) => setForm({ ...form, bid_extension_seconds: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Late Window (s)</label>
            <input type="number" min={0} className="field" value={form.late_bid_window_seconds} onChange={(e) => setForm({ ...form, late_bid_window_seconds: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Late Extension (s)</label>
            <input type="number" min={0} className="field" value={form.late_extension_seconds} onChange={(e) => setForm({ ...form, late_extension_seconds: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Sold Display (s)</label>
            <input type="number" min={1} className="field" value={form.sold_display_seconds} onChange={(e) => setForm({ ...form, sold_display_seconds: Number(e.target.value) })} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Unsold Display (s)</label>
            <input type="number" min={1} className="field" value={form.unsold_display_seconds} onChange={(e) => setForm({ ...form, unsold_display_seconds: Number(e.target.value) })} />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-xs text-[#D7D7D7]/80">
            <input type="checkbox" checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} />
            Let everyone see the live auction, teams, and players
          </label>
          <label className="flex items-center gap-2 text-xs text-[#D7D7D7]/80">
            <input type="checkbox" checked={form.allow_leader_bids} onChange={(e) => setForm({ ...form, allow_leader_bids: e.target.checked })} />
            Allow team leaders to place live bids
          </label>
          <label className="flex items-center gap-2 text-xs text-[#D7D7D7]/80">
            <input type="checkbox" checked={form.auto_advance} onChange={(e) => setForm({ ...form, auto_advance: e.target.checked })} />
            Auto-advance to next lot after sold/unsold banner
          </label>
        </div>
      </div>

      {/* Increment Tiers */}
      <div className="glass-soft rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Bid Increment Tiers</h2>
          <button
            type="button"
            className="btn-ghost !min-h-9 !px-3 !text-[11px]"
            onClick={() => setForm({ ...form, bid_increment_tiers: [...form.bid_increment_tiers, { min: 1000, increment: 50 }] })}
          >
            <Plus size={13} /> Add Tier
          </button>
        </div>
        <div className="mt-4 space-y-2.5">
          {form.bid_increment_tiers.map((tier, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">From Amount</label>
                <input type="number" min={0} className="field" value={tier.min} onChange={(e) => updateTier(idx, 'min', Number(e.target.value))} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Increment</label>
                <input type="number" min={1} className="field" value={tier.increment} onChange={(e) => updateTier(idx, 'increment', Number(e.target.value))} />
              </div>
              <button
                type="button"
                disabled={form.bid_increment_tiers.length <= 1}
                className="btn-danger !min-h-11 !px-3"
                onClick={() => setForm({ ...form, bid_increment_tiers: form.bid_increment_tiers.filter((_, i) => i !== idx) })}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Rank Base Prices */}
      <div className="glass-soft rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Valorant Rank Base Prices</h2>
            <p className="mt-1 text-xs text-[#D7D7D7]/60">
              Default base price ({form.currency_symbol}) assigned when adding or importing players by rank.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              className="btn-ghost !min-h-9 !px-3 !text-[11px]"
              onClick={() => setForm({ ...form, rank_base_prices: { ...DEFAULT_RANK_BASE_PRICES } })}
            >
              Reset Defaults
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn-primary !min-h-9 !px-3.5 !text-[11px]"
              onClick={() => { void applyRankPricesToPool(); }}
            >
              Apply to Pending Pool
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-5">
          {VALORANT_RANK_TIERS.map((tier) => {
            const val = form.rank_base_prices?.[tier] ?? DEFAULT_RANK_BASE_PRICES[tier];
            return (
              <div key={tier} className="rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65 p-3">
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/70">{tier}</label>
                <input
                  type="number"
                  min={0}
                  className="field !min-h-9 !py-1.5"
                  value={val}
                  onChange={(e) => updateRankPrice(tier, e.target.value)}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={busy} className="btn-primary !min-h-12 !px-8">
          <Save size={16} /> {busy ? 'Saving…' : 'Save Settings'}
        </button>
      </div>

      {/* Admin Security */}
      <div className="glass-soft rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <KeyRound size={15} className="text-[#F28316]" />
          <h2 className="font-pixel text-xs uppercase tracking-[0.14em] text-[#D7D7D7]">Admin Security</h2>
        </div>
        <p className="mt-1 text-xs text-[#D7D7D7]/60">
          Change the admin password (8 characters or more). Other admin sessions get signed out.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Current Password</label>
            <input type="password" className="field" value={curPw} onChange={(e) => setCurPw(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">New Password</label>
            <input type="password" className="field" minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Confirm New Password</label>
            <input type="password" className="field" minLength={8} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={pwBusy || !curPw || !newPw || !confirmPw}
            className="btn-ghost !min-h-10 !px-5 !text-[11px]"
            onClick={() => { void handlePasswordChange(); }}
          >
            <KeyRound size={14} /> {pwBusy ? 'Updating…' : 'Update Admin Password'}
          </button>
        </div>
      </div>
    </form>
  );
}
