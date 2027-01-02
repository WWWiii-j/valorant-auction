import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUp, Crop, Crown, Download, Edit2, EyeOff, ImagePlus, Plus, RotateCcw,
  Search, Shuffle, Trash2, Upload, UserCheck,
} from 'lucide-react';
import type { AdminState, AuctionPlayerView, LeaderStatus, LeaderView, PlayerInput, PlayerRole } from '../../types';
import { basePriceForRank, ROLE_LABELS, ROLE_ORDER } from '../../types';
import type { AppService } from '../../lib/service';
import { PlayerAvatar } from '../Brand';
import { ConfirmDialog, Modal, StatusPill, TrackerButton } from '../common';
import { PhotoCropModal } from './PhotoCropModal';
import { useToast } from '../../contexts/ToastContext';
import { formatMoney, resolveImageUrl } from '../../lib/format';
import { parseValorantPlayersCsv, SAMPLE_VALO_CSV } from '../../lib/csv';
import { isInvalidTrackerInput } from '../../lib/tracker';

const EMPTY_FORM: PlayerInput = {
  full_name: '',
  ign: '',
  college: '',
  role: 'duelist',
  secondary_role: null,
  rank: 'Immortal 1',
  peak_rank: '',
  main_agents: [],
  tracker_url: null,
  kd: null,
  photo_url: null,
  bio: '',
  contact_email: '',
  contact_phone: '',
  is_active: true,
  base_price: 50,
};

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.92));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function normalizeKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function findMatchingLeader(entry: AuctionPlayerView, leaders: LeaderView[]): LeaderView | null {
  const email = normalizeKey(entry.player.contact_email);
  if (email) {
    const byEmail = leaders.find((l) => normalizeKey(l.email) === email);
    if (byEmail) return byEmail;
  }
  const names = [entry.player.ign, entry.player.ign.split('#')[0], entry.player.full_name]
    .map(normalizeKey)
    .filter(Boolean);
  return leaders.find((l) => {
    const leaderKeys = [l.ign, l.ign?.split('#')[0], l.display_name].map(normalizeKey).filter(Boolean);
    return names.some((n) => leaderKeys.includes(n));
  }) ?? null;
}

export default function PlayersTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const auction = state.auction!;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<PlayerInput>(EMPTY_FORM);
  const [agentsInput, setAgentsInput] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_VALO_CSV);

  const [assignEntry, setAssignEntry] = useState<AuctionPlayerView | null>(null);
  const [assignTeamId, setAssignTeamId] = useState(state.teams[0]?.id || '');
  const [assignPrice, setAssignPrice] = useState('50');
  const [assignReason, setAssignReason] = useState('');

  const [leaderEntry, setLeaderEntry] = useState<AuctionPlayerView | null>(null);
  const [leaderTeamId, setLeaderTeamId] = useState('');
  const [leaderEmail, setLeaderEmail] = useState('');
  const [leaderPassword, setLeaderPassword] = useState('');
  const [leaderStatus, setLeaderStatus] = useState<LeaderStatus>('active');
  const [leaderWithdraw, setLeaderWithdraw] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<AuctionPlayerView | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.pool
      .filter((e) => statusFilter === 'all' || e.pool_status === statusFilter)
      .filter((e) => !q
        || (e.player.ign || '').toLowerCase().includes(q)
        || (e.player.full_name || '').toLowerCase().includes(q)
        || (e.player.college || '').toLowerCase().includes(q))
      .sort((a, b) => a.lot_order - b.lot_order);
  }, [state.pool, query, statusFilter]);

  const pendingQueue = useMemo(
    () => filtered.filter((e) => e.pool_status === 'pending'),
    [filtered],
  );

  const parsedCsv = useMemo(() => parseValorantPlayersCsv(csvText), [csvText]);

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
    setForm({
      ...EMPTY_FORM,
      base_price: basePriceForRank(EMPTY_FORM.rank, auction.rank_base_prices),
    });
    setAgentsInput('');
    setEditOpen(true);
  };

  const openEdit = (entry: AuctionPlayerView) => {
    setForm({
      id: entry.player.id,
      full_name: entry.player.full_name,
      ign: entry.player.ign,
      college: entry.player.college,
      role: entry.player.role,
      secondary_role: entry.player.secondary_role,
      rank: entry.player.rank,
      peak_rank: entry.player.peak_rank || '',
      main_agents: entry.player.main_agents || [],
      tracker_url: entry.player.tracker_url || null,
      kd: entry.player.kd ?? null,
      photo_url: entry.player.photo_url,
      bio: entry.player.bio,
      contact_email: entry.player.contact_email,
      contact_phone: entry.player.contact_phone,
      is_active: entry.player.is_active,
      base_price: entry.base_price,
      lot_order: entry.lot_order,
      auction_player_id: entry.id,
    });
    setAgentsInput((entry.player.main_agents || []).join(', '));
    setEditOpen(true);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setCropSrc(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const openMakeLeader = (entry: AuctionPlayerView) => {
    const existing = findMatchingLeader(entry, state.leaders);
    const defaultTeamId = existing?.team_id
      || entry.team_id
      || state.teams.find((t) => t.is_active)?.id
      || state.teams[0]?.id
      || '';
    setLeaderEntry(entry);
    setLeaderTeamId(defaultTeamId);
    setLeaderEmail(existing?.email || entry.player.contact_email || '');
    setLeaderPassword('');
    setLeaderStatus(existing?.status || 'active');
    setLeaderWithdraw(!existing && entry.pool_status === 'pending');
  };

  const matchedLeaderForModal = leaderEntry ? findMatchingLeader(leaderEntry, state.leaders) : null;
  const minPasswordLen = state.mode === 'supabase' ? 10 : 6;

  const handleMakeLeader = (e: FormEvent) => {
    e.preventDefault();
    if (!leaderEntry) return;
    const p = leaderEntry.player;
    const existing = findMatchingLeader(leaderEntry, state.leaders);
    const team = leaderTeamId ? state.teams.find((t) => t.id === leaderTeamId) : null;
    const toastMsg = existing
      ? `Updated leader profile for ${p.ign}${team ? ` (${team.short_name})` : ''}`
      : `${p.ign} is now a leader${team ? ` of ${team.name}` : ''}`;

    void run(toastMsg, async () => {
      await service.saveLeader({
        id: existing?.id,
        email: leaderEmail.trim().toLowerCase(),
        display_name: p.full_name || p.ign,
        phone: p.contact_phone || existing?.phone || '',
        college: p.college || existing?.college || '',
        photo_url: p.photo_url ?? existing?.photo_url ?? null,
        ign: p.ign,
        role: p.role,
        secondary_role: p.secondary_role,
        rank: p.rank,
        peak_rank: p.peak_rank || '',
        main_agents: p.main_agents || [],
        kd: p.kd ?? null,
        tracker_url: p.tracker_url ?? null,
        bio: p.bio || '',
        status: leaderStatus,
        team_id: leaderTeamId || null,
        password: leaderPassword || undefined,
      });
      if (leaderWithdraw && leaderEntry.pool_status === 'pending') {
        await service.updatePoolEntry(leaderEntry.id, { pool_status: 'withdrawn' });
      }
      setLeaderEntry(null);
      setLeaderPassword('');
    });
  };

  const handleCsvFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    toast.info(`Loaded ${file.name}`);
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE_VALO_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'valorant-players-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (isInvalidTrackerInput(form.tracker_url)) {
      toast.error('Tracker link must be a valid HTTPS tracker.gg URL.');
      return;
    }
    const main_agents = agentsInput.split(',').map((s) => s.trim()).filter(Boolean);
    void run(form.id ? 'Player updated' : 'Player added', async () => {
      await service.savePlayer({ ...form, main_agents });
      setEditOpen(false);
    });
  };

  const handleImport = () => {
    if (!parsedCsv.length) {
      toast.error('No valid player rows found in CSV.');
      return;
    }
    void run('Imported CSV players', async () => {
      const count = await service.importPlayers(parsedCsv);
      toast.info(`${count} players added to pool.`);
      setImportOpen(false);
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D7D7D7]/50" />
            <input className="field !pl-9 !min-h-10" placeholder="Search players…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select className="field !w-36 !min-h-10" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All ({state.pool.length})</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="sold">Sold</option>
            <option value="unsold">Unsold</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="btn-ghost !min-h-10 !px-3.5 !text-[11px]" onClick={() => { void run('Queue randomized', () => service.randomizeQueue()); }}>
            <Shuffle size={14} /> Randomize
          </button>
          <button type="button" disabled={busy} className="btn-ghost !min-h-10 !px-3.5 !text-[11px]" onClick={() => setImportOpen(true)}>
            <Upload size={14} /> Import CSV
          </button>
          <button type="button" disabled={busy || state.pool.length === 0} className="btn-danger !min-h-10 !px-3.5 !text-[11px]" onClick={() => setClearAllOpen(true)}>
            <Trash2 size={14} /> Clear All
          </button>
          <button type="button" disabled={busy} className="btn-primary !min-h-10 !px-4 !text-[11px]" onClick={openCreate}>
            <Plus size={14} /> Add Player
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="glass-soft overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-[#D7D7D7]/10 bg-[#14110F]/65 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#D7D7D7]/50">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">Role / Rank</th>
                <th className="px-4 py-3">Tracker</th>
                <th className="px-4 py-3">Base</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Team / Fee</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#D7D7D7]/50">
                    No players match the current filter.
                  </td>
                </tr>
              )}
              {filtered.map((entry) => {
                const team = entry.team_id ? state.teams.find((t) => t.id === entry.team_id) : null;
                const matchedLeader = findMatchingLeader(entry, state.leaders);
                const leaderTeam = matchedLeader?.team_id ? state.teams.find((t) => t.id === matchedLeader.team_id) : null;
                return (
                  <tr key={entry.id} className="hover:bg-[#26211F]/55">
                    <td className="px-4 py-3 font-pixel text-[10px] text-[#D7D7D7]/50">{entry.lot_order}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar name={entry.player.ign} photoUrl={entry.player.photo_url} size="xs" role={entry.player.role} />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#D7D7D7]">
                            <span>{entry.player.ign}</span>
                            {matchedLeader && (
                              <span
                                className="inline-flex items-center gap-1 rounded border border-[#F28316]/45 bg-[#E15F03]/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#F28316]"
                                title={leaderTeam ? `Leader of ${leaderTeam.name}` : 'Team leader'}
                              >
                                <Crown size={9} /> {leaderTeam ? leaderTeam.short_name : 'Leader'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#D7D7D7]/50">
                            {[entry.player.full_name, entry.player.college].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="chip !text-[9px]">{ROLE_LABELS[entry.player.role]}</span>
                      <span className="ml-1.5 text-[#D7D7D7]/80">{entry.player.rank}</span>
                      {entry.player.main_agents?.length ? (
                        <div className="mt-1 text-[10px] text-[#D7D7D7]/50">{entry.player.main_agents.join(', ')}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[#D7D7D7]/80">
                      {entry.player.tracker_url ? (
                        <TrackerButton url={entry.player.tracker_url} className="!px-2.5 !py-1 !text-[9px]" />
                      ) : (
                        <span className="text-[#D7D7D7]/35">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-pixel text-[11px] text-[#D7D7D7]/90">{formatMoney(entry.base_price, auction)}</td>
                    <td className="px-4 py-3"><StatusPill status={entry.pool_status} /></td>
                    <td className="px-4 py-3 text-[#D7D7D7]/80">
                      {team ? `${team.short_name} · ${formatMoney(entry.sale_price, auction)}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {entry.pool_status === 'pending' && (() => {
                          const idx = pendingQueue.findIndex((x) => x.id === entry.id);
                          const prev = idx > 0 ? pendingQueue[idx - 1] : null;
                          const next = idx >= 0 && idx < pendingQueue.length - 1 ? pendingQueue[idx + 1] : null;
                          return (
                            <>
                              <button
                                type="button"
                                disabled={busy || !prev}
                                title="Move earlier in queue"
                                className="rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 p-1.5 text-[#D7D7D7]/80 hover:bg-[#26211F] disabled:opacity-30"
                                onClick={() => {
                                  if (!prev) return;
                                  void run('Moved up', async () => {
                                    const targetOrder = prev.lot_order === entry.lot_order ? Math.max(1, entry.lot_order - 1) : prev.lot_order;
                                    await service.updatePoolEntry(prev.id, { lot_order: entry.lot_order });
                                    await service.updatePoolEntry(entry.id, { lot_order: targetOrder });
                                  });
                                }}
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={busy || !next}
                                title="Move later in queue"
                                className="rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 p-1.5 text-[#D7D7D7]/80 hover:bg-[#26211F] disabled:opacity-30"
                                onClick={() => {
                                  if (!next) return;
                                  void run('Moved down', async () => {
                                    const targetOrder = next.lot_order === entry.lot_order ? entry.lot_order + 1 : next.lot_order;
                                    await service.updatePoolEntry(next.id, { lot_order: entry.lot_order });
                                    await service.updatePoolEntry(entry.id, { lot_order: targetOrder });
                                  });
                                }}
                              >
                                <ArrowDown size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                title="Withdraw from queue"
                                className="rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 p-1.5 text-[#D7D7D7]/65 hover:bg-[#26211F] hover:text-[#D7D7D7]"
                                onClick={() => { void run(`Withdrew ${entry.player.ign}`, () => service.updatePoolEntry(entry.id, { pool_status: 'withdrawn' })); }}
                              >
                                <EyeOff size={12} />
                              </button>
                            </>
                          );
                        })()}
                        {(entry.pool_status === 'unsold' || entry.pool_status === 'withdrawn') && (
                          <button
                            type="button"
                            disabled={busy}
                            title="Return to pending queue"
                            className="rounded-lg border border-[#F28316]/40 bg-[#E15F03]/15 p-1.5 text-[#F28316] hover:bg-[#E15F03]/15"
                            onClick={() => {
                              void run(
                                `Returned ${entry.player.ign} to queue`,
                                () => entry.pool_status === 'unsold'
                                  ? service.adminReauctionUnsold(entry.id)
                                  : service.updatePoolEntry(entry.id, { pool_status: 'pending' }),
                              );
                            }}
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                        {['pending', 'unsold', 'withdrawn'].includes(entry.pool_status) && (
                          <button
                            type="button"
                            disabled={busy}
                            title="Manually assign to team"
                            className="rounded-lg border border-[#F28316]/45 bg-[#E15F03]/15 p-1.5 text-[#F28316] hover:bg-[#E15F03]/15"
                            onClick={() => {
                              setAssignEntry(entry);
                              setAssignTeamId(state.teams.find((t) => t.is_active)?.id || state.teams[0]?.id || '');
                              setAssignPrice(String(entry.base_price));
                              setAssignReason('');
                            }}
                          >
                            <UserCheck size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          title={matchedLeader ? 'Update team leader assignment & sync stats' : 'Make team leader'}
                          className={`rounded-lg border p-1.5 transition-colors ${
                            matchedLeader
                              ? 'border-[#F28316]/60 bg-[#E15F03]/25 text-[#F28316] hover:bg-[#E15F03]/35'
                              : 'border-[#D7D7D7]/15 bg-[#26211F]/60 text-[#F28316]/85 hover:border-[#F28316]/50 hover:bg-[#E15F03]/15'
                          }`}
                          onClick={() => openMakeLeader(entry)}
                        >
                          <Crown size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          title="Edit player"
                          className="rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 p-1.5 text-[#D7D7D7]/80 hover:bg-[#26211F] hover:text-[#D7D7D7]"
                          onClick={() => openEdit(entry)}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          title="Delete player"
                          className="rounded-lg border border-[#E15F03]/45 bg-[#E15F03]/15 p-1.5 text-[#E15F03] hover:bg-[#E15F03]/15"
                          onClick={() => setDeleteTarget(entry)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={form.id ? 'Edit Player' : 'Add Player'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Photo + Identity */}
          <div className="flex flex-col gap-4 rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 p-4 sm:flex-row sm:items-center">
            <PlayerAvatar name={form.ign || 'P'} photoUrl={form.photo_url} size="lg" role={form.role} />
            <div className="flex-1 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Player Photo</div>
              <div className="flex flex-wrap gap-2">
                <input
                  className="field !min-h-10 flex-1 min-w-[200px]"
                  placeholder="Paste photo URL (https://…)"
                  value={form.photo_url || ''}
                  onChange={(e) => setForm({ ...form, photo_url: e.target.value || null })}
                />
                <label className="btn-ghost !min-h-10 cursor-pointer !px-3.5 !text-[11px]">
                  <ImagePlus size={14} /> Upload Image
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { void handlePhotoUpload(e); }} />
                </label>
                {form.photo_url && (
                  <>
                    <button
                      type="button"
                      className="btn-ghost !min-h-10 !px-3 !text-[11px]"
                      onClick={() => setCropSrc(resolveImageUrl(form.photo_url) || form.photo_url)}
                    >
                      <Crop size={14} /> Adjust / Crop
                    </button>
                    <button type="button" className="btn-danger !min-h-10 !px-3 !text-[11px]" onClick={() => setForm({ ...form, photo_url: null })}>
                      Clear
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">IGN / Riot ID *</label>
              <input className="field" required value={form.ign} onChange={(e) => setForm({ ...form, ign: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Full Name *</label>
              <input className="field" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">College</label>
              <input className="field" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Current Rank</label>
              <input
                className="field"
                value={form.rank}
                onChange={(e) => {
                  const nextRank = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    rank: nextRank,
                    base_price: prev.id ? prev.base_price : basePriceForRank(nextRank, auction.rank_base_prices),
                  }));
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Peak Rank</label>
              <input className="field" placeholder="e.g. Radiant" value={form.peak_rank || ''} onChange={(e) => setForm({ ...form, peak_rank: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Main Agents (comma-separated)</label>
              <input className="field" placeholder="Jett, Raze, Omen" value={agentsInput} onChange={(e) => setAgentsInput(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Primary Role</label>
              <select className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as PlayerRole })}>
                {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Secondary Role</label>
              <select className="field" value={form.secondary_role || ''} onChange={(e) => setForm({ ...form, secondary_role: (e.target.value || null) as PlayerRole | null })}>
                <option value="">None</option>
                {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">
                  Base Price ({auction.currency_symbol})
                </label>
                {(() => {
                  const rankDefault = basePriceForRank(form.rank, auction.rank_base_prices);
                  if (form.base_price === rankDefault) return null;
                  return (
                    <button
                      type="button"
                      className="text-[10px] font-bold text-[#F28316] hover:underline"
                      onClick={() => setForm((prev) => ({ ...prev, base_price: rankDefault }))}
                    >
                      Use rank price ({formatMoney(rankDefault, auction)})
                    </button>
                  );
                })()}
              </div>
              <input
                type="number"
                min={0}
                className="field"
                value={form.base_price ?? 50}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setForm({ ...form, base_price: e.target.value === '' ? 0 : (Number.isFinite(n) ? n : 0) });
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Tracker.gg URL (optional)</label>
              <input
                className="field"
                placeholder="https://tracker.gg/valorant/profile/…"
                value={form.tracker_url || ''}
                onChange={(e) => setForm({ ...form, tracker_url: e.target.value || null })}
              />
              <div className={`mt-1 text-[10px] ${isInvalidTrackerInput(form.tracker_url) ? 'text-[#E15F03]' : 'text-[#D7D7D7]/50'}`}>
                {isInvalidTrackerInput(form.tracker_url)
                  ? 'Enter a valid HTTPS tracker.gg link.'
                  : 'Only HTTPS tracker.gg links show the View Tracker button.'}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">K/D (optional)</label>
              <input
                type="number"
                step="any"
                min={0}
                className="field"
                placeholder="e.g. 1.24"
                value={form.kd ?? ''}
                onChange={(e) => setForm({ ...form, kd: e.target.value === '' ? null : Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Lot Order</label>
              <input
                type="number"
                min={1}
                className="field"
                value={form.lot_order ?? ''}
                placeholder="Auto"
                onChange={(e) => setForm({ ...form, lot_order: e.target.value ? Number(e.target.value) : undefined })}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Contact Email</label>
              <input type="email" className="field" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Contact Phone</label>
              <input className="field" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Bio / Scouting notes</label>
            <textarea className="field" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-ghost" onClick={() => setEditOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save Player'}</button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Valorant Players from CSV"
        subtitle="Upload a .csv file or paste rows. Supports full_name, ign, college, role, secondary_role, rank, peak_rank, main_agents, kd, base_price, photo_url, tracker_url, bio, contact_email, contact_phone. Only valid HTTPS tracker.gg links are used."
        size="xl"
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>Cancel</button>
          <button type="button" disabled={busy || parsedCsv.length === 0} className="btn-primary" onClick={handleImport}>
            Import {parsedCsv.length} Player{parsedCsv.length === 1 ? '' : 's'}
          </button>
        </>}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-ghost !min-h-9 cursor-pointer !px-3.5 !text-[11px]">
              <Upload size={13} /> Upload .csv file
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { void handleCsvFileUpload(e); }} />
            </label>
            <button type="button" className="btn-ghost !min-h-9 !px-3.5 !text-[11px]" onClick={downloadTemplate}>
              <Download size={13} /> Download Template CSV
            </button>
            <span className="ml-auto text-xs text-[#D7D7D7]/65">
              {parsedCsv.length} valid row{parsedCsv.length === 1 ? '' : 's'} detected
            </span>
          </div>

          <textarea
            className="field font-mono !text-[11px] min-h-[150px]"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />

          {parsedCsv.length > 0 && (
            <div className="max-h-52 overflow-auto rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-[#D7D7D7]/10 text-[9px] uppercase tracking-wider text-[#D7D7D7]/50">
                  <tr>
                    <th className="px-3 py-2">IGN</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Rank</th>
                    <th className="px-3 py-2">Agents</th>
                    <th className="px-3 py-2">K/D</th>
                    <th className="px-3 py-2">Tracker</th>
                    <th className="px-3 py-2">Base</th>
                    <th className="px-3 py-2">Photo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {parsedCsv.slice(0, 25).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-bold text-[#D7D7D7]">{r.ign}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{r.role}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{r.rank}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/65">{r.main_agents || '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{r.kd != null ? r.kd : '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">
                        {r.tracker_url ? 'Yes' : '—'}
                      </td>
                      <td className="px-3 py-2 text-[#D7D7D7]/90">
                        {r.base_price ?? basePriceForRank(r.rank || 'Unranked', auction.rank_base_prices)}
                      </td>
                      <td className="px-3 py-2 text-[#D7D7D7]/65">{r.photo_url ? 'Yes' : 'Monogram'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Manual Assign Modal */}
      <Modal
        open={Boolean(assignEntry)}
        onClose={() => setAssignEntry(null)}
        title={assignEntry ? `Assign ${assignEntry.player.ign}` : 'Assign Player'}
        subtitle="Put this player on a team without the live timer. The fee comes out of the budget and gets logged."
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setAssignEntry(null)}>Cancel</button>
          <button
            type="button"
            disabled={busy}
            className="btn-primary"
            onClick={() => {
              if (!assignEntry) return;
              void run(`Assigned ${assignEntry.player.ign}`, async () => {
                await service.adminAssignPlayer(assignEntry.id, assignTeamId, Number(assignPrice), assignReason);
                setAssignEntry(null);
              });
            }}
          >
            Assign Player
          </button>
        </>}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Team</label>
            <select className="field" value={assignTeamId} onChange={(e) => setAssignTeamId(e.target.value)}>
              {state.teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({formatMoney(t.budget_remaining, auction)} left)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Sale Price</label>
            <input type="number" min={0} className="field" value={assignPrice} onChange={(e) => setAssignPrice(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Reason *</label>
            <input className="field" placeholder="e.g. Direct replacement signing" value={assignReason} onChange={(e) => setAssignReason(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Make Team Leader Modal */}
      <Modal
        open={Boolean(leaderEntry)}
        onClose={() => setLeaderEntry(null)}
        title={leaderEntry
          ? (matchedLeaderForModal ? `Update Leader · ${leaderEntry.player.ign}` : `Make ${leaderEntry.player.ign} a Team Leader`)
          : 'Make Team Leader'}
        subtitle="Creates or updates the leader account and copies this player's stats, agents, K/D, bio, photo, and Tracker.gg link."
        size="md"
      >
        {leaderEntry && (
          <form onSubmit={handleMakeLeader} className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 p-3.5">
              <PlayerAvatar
                name={leaderEntry.player.ign}
                photoUrl={leaderEntry.player.photo_url}
                size="md"
                role={leaderEntry.player.role}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-[#D7D7D7]">{leaderEntry.player.ign}</span>
                  <span className="chip !text-[9px]">{ROLE_LABELS[leaderEntry.player.role]}</span>
                  <span className="chip !text-[9px]">{leaderEntry.player.rank}</span>
                </div>
                <div className="mt-1 truncate text-xs text-[#D7D7D7]/60">
                  {leaderEntry.player.full_name}
                  {leaderEntry.player.kd != null ? ` · ${leaderEntry.player.kd.toFixed(2)} K/D` : ''}
                  {leaderEntry.player.tracker_url ? ' · Tracker linked' : ''}
                </div>
              </div>
            </div>

            {matchedLeaderForModal && (
              <div className="rounded-xl border border-[#F28316]/35 bg-[#E15F03]/10 px-3.5 py-2.5 text-xs text-[#F28316]">
                Already linked to leader account <span className="font-mono">{matchedLeaderForModal.email}</span>. Saving will update their team, status, and sync all player stats.
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Team</label>
                <select className="field" value={leaderTeamId} onChange={(e) => setLeaderTeamId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {state.teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.short_name})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Status</label>
                <select className="field" value={leaderStatus} onChange={(e) => setLeaderStatus(e.target.value as LeaderStatus)}>
                  <option value="active">Active</option>
                  <option value="invited">Invited</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Leader Login Email *</label>
              <input
                type="email"
                className="field"
                required
                placeholder="captain@example.com"
                value={leaderEmail}
                onChange={(e) => setLeaderEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">
                {matchedLeaderForModal
                  ? `New Password (optional, min ${minPasswordLen} chars)`
                  : `Temporary Password * (min ${minPasswordLen} chars)`}
              </label>
              <input
                type="password"
                className="field"
                required={!matchedLeaderForModal}
                minLength={minPasswordLen}
                placeholder={matchedLeaderForModal ? 'Leave blank to keep existing password' : `Enter password (${minPasswordLen}+ characters)`}
                value={leaderPassword}
                onChange={(e) => setLeaderPassword(e.target.value)}
              />
            </div>

            {leaderEntry.pool_status === 'pending' && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#D7D7D7]/10 bg-[#14110F]/55 px-3.5 py-2.5 text-xs text-[#D7D7D7]/80">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[#E15F03]"
                  checked={leaderWithdraw}
                  onChange={(e) => setLeaderWithdraw(e.target.checked)}
                />
                <span>
                  <strong className="text-[#D7D7D7]">Withdraw from auction queue</strong>
                  <span className="mt-0.5 block text-[11px] text-[#D7D7D7]/55">
                    Recommended so this player isn&apos;t put up for bidding after becoming a team captain.
                  </span>
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-ghost" onClick={() => setLeaderEntry(null)}>Cancel</button>
              <button type="submit" disabled={busy} className="btn-primary">
                <Crown size={14} />
                {busy ? 'Saving…' : matchedLeaderForModal ? 'Update Leader' : 'Make Team Leader'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.player.ign}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await run(`Deleted ${deleteTarget.player.ign}`, () => service.deletePlayer(deleteTarget.player.id));
          setDeleteTarget(null);
        }}
      >
        <p>You can't delete a player who's already been through a lot.</p>
      </ConfirmDialog>

      {/* Clear All Confirm */}
      <ConfirmDialog
        open={clearAllOpen}
        onClose={() => setClearAllOpen(false)}
        title="Clear all players?"
        confirmLabel="Clear All Players"
        danger
        busy={busy}
        onConfirm={async () => {
          await run('Cleared all players', () => service.clearAllPlayers());
          setClearAllOpen(false);
        }}
      >
        <p>
          This removes all {state.pool.length} player{state.pool.length === 1 ? '' : 's'} for good and resets active lots, bids and team budgets.
        </p>
      </ConfirmDialog>

      <PhotoCropModal
        open={Boolean(cropSrc)}
        imageSrc={cropSrc}
        playerName={form.ign || form.full_name || undefined}
        onClose={() => setCropSrc(null)}
        onApply={(croppedDataUrl) => {
          setForm((prev) => ({ ...prev, photo_url: croppedDataUrl }));
          setCropSrc(null);
          toast.info('Photo cropped & updated');
        }}
      />
    </div>
  );
}
