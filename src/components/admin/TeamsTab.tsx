import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Edit2, ImagePlus, Plus, Trash2, UserMinus, UserPlus, Wallet } from 'lucide-react';
import type { AdminState, Team, TeamInput } from '../../types';
import { ROLE_LABELS } from '../../types';
import type { AppService } from '../../lib/service';
import { TeamLogo } from '../Brand';
import { ConfirmDialog, Modal, StatusPill } from '../common';
import { useToast } from '../../contexts/ToastContext';
import { formatMoney, squadPlayers } from '../../lib/format';

const EMPTY_TEAM: TeamInput = {
  name: '',
  short_name: '',
  primary_color: '#E15F03',
  secondary_color: '#ffffff',
  logo_url: null,
  budget_total: 1000,
  min_squad_size: null,
  max_squad_size: null,
  sort_order: 1,
  is_active: true,
};

function readLogoAsPngDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read logo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const max = 256;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function TeamsTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const auction = state.auction!;
  const [busy, setBusy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<TeamInput>(EMPTY_TEAM);

  const [adjustTeam, setAdjustTeam] = useState<Team | null>(null);
  const [delta, setDelta] = useState('100');
  const [reason, setReason] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  const [clearTarget, setClearTarget] = useState<Team | null>(null);

  const [assignTeam, setAssignTeam] = useState<Team | null>(null);
  const [assignPlayerId, setAssignPlayerId] = useState('');
  const [assignSearch, setAssignSearch] = useState('');
  const [assignPrice, setAssignPrice] = useState('50');
  const [assignReason, setAssignReason] = useState('Manual assignment');

  const assignablePool = useMemo(
    () => state.pool
      .filter((e) => ['pending', 'unsold', 'withdrawn'].includes(e.pool_status))
      .sort((a, b) => a.lot_order - b.lot_order),
    [state.pool],
  );

  const filteredAssignable = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    if (!q) return assignablePool;
    return assignablePool.filter((e) =>
      (e.player.ign || '').toLowerCase().includes(q)
      || (e.player.full_name || '').toLowerCase().includes(q)
      || (e.player.role || '').toLowerCase().includes(q),
    );
  }, [assignablePool, assignSearch]);

  const openAssignModal = (team: Team) => {
    const first = assignablePool[0];
    setAssignTeam(team);
    setAssignSearch('');
    setAssignPlayerId(first?.id || '');
    setAssignPrice(String(first?.base_price ?? 50));
    setAssignReason('Manual assignment');
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      toast.success(label);
      void refresh().catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    setForm({ ...EMPTY_TEAM, budget_total: auction.budget_total, sort_order: state.teams.length + 1 });
    setEditOpen(true);
  };

  const openEdit = (t: Team) => {
    setForm({
      id: t.id,
      name: t.name,
      short_name: t.short_name,
      primary_color: t.primary_color,
      secondary_color: t.secondary_color,
      logo_url: t.logo_url,
      budget_total: t.budget_total,
      min_squad_size: t.min_squad_size,
      max_squad_size: t.max_squad_size,
      sort_order: t.sort_order,
      is_active: t.is_active,
    });
    setEditOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    void run(form.id ? 'Team updated' : 'Team created', async () => {
      await service.saveTeam(form);
      setEditOpen(false);
    });
  };

  const handleModalLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readLogoAsPngDataUrl(file);
      setForm((prev) => ({ ...prev, logo_url: dataUrl }));
      toast.info('Logo loaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleCardLogoUpload = async (team: Team, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readLogoAsPngDataUrl(file);
      await run(`Updated ${team.name} logo`, () => service.saveTeam({
        id: team.id,
        name: team.name,
        short_name: team.short_name,
        primary_color: team.primary_color,
        secondary_color: team.secondary_color,
        logo_url: dataUrl,
        budget_total: team.budget_total,
        min_squad_size: team.min_squad_size,
        max_squad_size: team.max_squad_size,
        sort_order: team.sort_order,
        is_active: team.is_active,
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-[#D7D7D7]/65">
          {state.teams.length} teams · set budgets, colors and squad caps, or override rosters.
        </div>
        <button type="button" className="btn-primary !min-h-10 !px-4 !text-[11px]" onClick={openCreate}>
          <Plus size={14} /> Add Team
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {state.teams.map((team) => {
          const squad = squadPlayers(team.id, state.pool);
          const spent = team.budget_total - team.budget_remaining;
          const pct = Math.min(100, (spent / Math.max(1, team.budget_total)) * 100);
          return (
            <div key={team.id} className="glass-soft rounded-3xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TeamLogo team={team} size="lg" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-pixel text-sm uppercase text-[#D7D7D7]">{team.name}</span>
                      <StatusPill status={team.is_active ? 'active' : 'withdrawn'} />
                    </div>
                    <div className="mt-1 text-xs text-[#D7D7D7]/65">
                      {team.short_name} · Order #{team.sort_order} · {squad.length} players signed
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-pixel text-sm text-[#D7D7D7]">{formatMoney(team.budget_remaining, auction)}</div>
                  <div className="text-[10px] text-[#D7D7D7]/50">of {formatMoney(team.budget_total, auction)}</div>
                </div>
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#26211F]/80">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: team.primary_color }} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <label className={`btn-ghost !min-h-9 cursor-pointer !px-3 !text-[11px] ${busy ? 'pointer-events-none opacity-45' : ''}`}>
                  <ImagePlus size={13} /> Upload PNG
                  <input
                    type="file"
                    accept="image/png,image/*"
                    className="hidden"
                    disabled={busy}
                    onChange={(e) => { void handleCardLogoUpload(team, e); }}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || assignablePool.length === 0}
                  className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                  onClick={() => openAssignModal(team)}
                >
                  <UserPlus size={13} /> Add Player
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                  onClick={() => { setAdjustTeam(team); setDelta('100'); setReason(''); }}
                >
                  <Wallet size={13} /> Adjust Budget
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                  onClick={() => openEdit(team)}
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  type="button"
                  disabled={busy || squad.length === 0}
                  className="btn-ghost !min-h-9 !px-3 !text-[11px]"
                  onClick={() => setClearTarget(team)}
                >
                  <UserMinus size={13} /> Clear Players
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="btn-danger !min-h-9 !px-3 !text-[11px]"
                  onClick={() => setDeleteTarget(team)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Team Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={form.id ? 'Edit Team' : 'Create Team'} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Team Name *</label>
              <input className="field" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Short Code *</label>
              <input className="field uppercase" required maxLength={5} value={form.short_name} onChange={(e) => setForm({ ...form, short_name: e.target.value.toUpperCase() })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Primary Color</label>
              <input type="color" className="field !p-1.5" value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Text Color</label>
              <input type="color" className="field !p-1.5" value={form.secondary_color} onChange={(e) => setForm({ ...form, secondary_color: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Budget Cap ({auction.currency_symbol})</label>
              <input type="number" min={1} className="field" value={form.budget_total} onChange={(e) => setForm({ ...form, budget_total: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Sort Order</label>
              <input type="number" min={1} className="field" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Min Squad Override</label>
              <input type="number" min={0} className="field" placeholder="Default" value={form.min_squad_size ?? ''} onChange={(e) => setForm({ ...form, min_squad_size: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Max Squad Override</label>
              <input type="number" min={1} className="field" placeholder="Default" value={form.max_squad_size ?? ''} onChange={(e) => setForm({ ...form, max_squad_size: e.target.value ? Number(e.target.value) : null })} />
            </div>
          </div>
          <div className="flex flex-col gap-4 rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/45 p-4 sm:flex-row sm:items-center">
            <TeamLogo
              team={{
                name: form.name || 'Team',
                short_name: form.short_name || 'TM',
                primary_color: form.primary_color,
                secondary_color: form.secondary_color,
                logo_url: form.logo_url,
              }}
              size="lg"
            />
            <div className="flex-1 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Team Logo (PNG / URL)</div>
              <div className="flex flex-wrap gap-2">
                <input
                  className="field !min-h-10 flex-1 min-w-[180px]"
                  placeholder="Paste logo URL (https://…)"
                  value={form.logo_url || ''}
                  onChange={(e) => setForm({ ...form, logo_url: e.target.value || null })}
                />
                <label className="btn-ghost !min-h-10 cursor-pointer !px-3.5 !text-[11px]">
                  <ImagePlus size={14} /> Upload PNG
                  <input type="file" accept="image/png,image/*" className="hidden" onChange={(e) => { void handleModalLogoUpload(e); }} />
                </label>
                {form.logo_url && (
                  <button type="button" className="btn-danger !min-h-10 !px-3 !text-[11px]" onClick={() => setForm({ ...form, logo_url: null })}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#D7D7D7]/80">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Active franchise (allowed to bid)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-ghost" onClick={() => setEditOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save Team'}</button>
          </div>
        </form>
      </Modal>

      {/* Budget Adjustment Modal */}
      <Modal
        open={Boolean(adjustTeam)}
        onClose={() => setAdjustTeam(null)}
        title={adjustTeam ? `Adjust ${adjustTeam.name} Budget` : 'Adjust Budget'}
        subtitle={adjustTeam ? `${formatMoney(adjustTeam.budget_remaining, auction)} left right now. Use a minus sign to take money away.` : undefined}
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setAdjustTeam(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy}
            className="btn-primary"
            onClick={() => {
              if (!adjustTeam) return;
              void run('Budget adjusted', async () => {
                await service.adminAdjustBudget(adjustTeam.id, Number(delta), reason);
                setAdjustTeam(null);
              });
            }}
          >
            Apply Adjustment
          </button>
        </>}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Delta (+ to credit, − to debit)</label>
            <input type="number" className="field" value={delta} onChange={(e) => setDelta(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Reason *</label>
            <input className="field" placeholder="e.g. Sponsor bonus / penalty" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Manual Assign Player Modal */}
      <Modal
        open={Boolean(assignTeam)}
        onClose={() => setAssignTeam(null)}
        title={assignTeam ? `Add Player to ${assignTeam.name}` : 'Add Player'}
        subtitle={assignTeam ? `Remaining budget: ${formatMoney(assignTeam.budget_remaining, auction)}. Picks from pending, unsold or withdrawn players.` : undefined}
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setAssignTeam(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy || !assignPlayerId || !assignReason.trim()}
            className="btn-primary"
            onClick={() => {
              if (!assignTeam || !assignPlayerId) return;
              const selected = assignablePool.find((e) => e.id === assignPlayerId);
              void run(`Assigned ${selected?.player.ign || 'player'} to ${assignTeam.name}`, async () => {
                await service.adminAssignPlayer(assignPlayerId, assignTeam.id, Number(assignPrice), assignReason);
                setAssignTeam(null);
              });
            }}
          >
            Assign Player
          </button>
        </>}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Search Pool</label>
            <input
              className="field"
              placeholder="Filter by IGN, name or role…"
              value={assignSearch}
              onChange={(e) => {
                const nextSearch = e.target.value;
                setAssignSearch(nextSearch);
                const q = nextSearch.trim().toLowerCase();
                const matches = assignablePool.filter((p) => !q
                  || (p.player.ign || '').toLowerCase().includes(q)
                  || (p.player.full_name || '').toLowerCase().includes(q)
                  || (p.player.role || '').toLowerCase().includes(q));
                if (matches.length > 0 && !matches.some((m) => m.id === assignPlayerId)) {
                  setAssignPlayerId(matches[0].id);
                  setAssignPrice(String(matches[0].base_price));
                }
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Player *</label>
            <select
              className="field"
              value={assignPlayerId}
              onChange={(e) => {
                const id = e.target.value;
                setAssignPlayerId(id);
                const entry = assignablePool.find((p) => p.id === id);
                if (entry) setAssignPrice(String(entry.base_price));
              }}
            >
              {filteredAssignable.length === 0 ? (
                <option value="">No matching players</option>
              ) : (
                filteredAssignable.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.player.ign} · {ROLE_LABELS[entry.player.role]} · {entry.player.rank} ({entry.pool_status}, base {formatMoney(entry.base_price, auction)})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Sale Price ({auction.currency_symbol})</label>
              <input type="number" min={0} className="field" value={assignPrice} onChange={(e) => setAssignPrice(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Reason *</label>
              <input className="field" required placeholder="e.g. Manual assignment" value={assignReason} onChange={(e) => setAssignReason(e.target.value)} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Clear Squad Confirm */}
      <ConfirmDialog
        open={Boolean(clearTarget)}
        onClose={() => setClearTarget(null)}
        title={clearTarget ? `Clear all players from ${clearTarget.name}?` : 'Clear players?'}
        confirmLabel="Clear Players"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!clearTarget) return;
          await run(`Cleared players from ${clearTarget.name}`, () => service.clearTeamSquad(clearTarget.id));
          setClearTarget(null);
        }}
      >
        <p>This removes all players from the team and refunds their sale price to the team budget. The players go back to the auction queue.</p>
      </ConfirmDialog>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await run(`Deleted ${deleteTarget.name}`, () => service.deleteTeam(deleteTarget.id));
          setDeleteTarget(null);
        }}
      >
        <p>This deletes the team, clears its bids and ledger history, and returns any signed players to the pending queue.</p>
      </ConfirmDialog>
    </div>
  );
}
