import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Edit2, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import { ROLE_LABELS, ROLE_ORDER, type AdminState, type LeaderInput, type LeaderStatus, type LeaderView, type PlayerRole, type Team, type TeamInput } from '../../types';
import type { AppService } from '../../lib/service';
import { PlayerAvatar, TeamLogo } from '../Brand';
import { ConfirmDialog, Modal, StatusPill, TrackerButton } from '../common';
import { useToast } from '../../contexts/ToastContext';
import { parseLeadersCsv, SAMPLE_LEADERS_CSV } from '../../lib/csv';
import { isValidTrackerUrl } from '../../lib/tracker';

const EMPTY_LEADER: LeaderInput = {
  email: '',
  display_name: '',
  phone: '',
  college: '',
  photo_url: null,
  ign: '',
  role: null,
  secondary_role: null,
  rank: '',
  peak_rank: '',
  main_agents: [],
  kd: null,
  tracker_url: null,
  bio: '',
  status: 'active',
  team_id: null,
  password: '',
};

function isInvalidTrackerInput(value: string | null | undefined): boolean {
  const trimmed = (value || '').trim();
  return Boolean(trimmed) && !isValidTrackerUrl(trimmed);
}

function teamToInput(team: Team): TeamInput {
  return {
    id: team.id,
    name: team.name,
    short_name: team.short_name,
    primary_color: team.primary_color,
    secondary_color: team.secondary_color,
    logo_url: team.logo_url,
    budget_total: team.budget_total,
    min_squad_size: team.min_squad_size,
    max_squad_size: team.max_squad_size,
    sort_order: team.sort_order,
    is_active: team.is_active,
  };
}

function makeShortCode(name: string, existing: string[]): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const fromWords = words.length > 1 ? words.map((word) => word[0]).join('') : (words[0] || 'TEAM').slice(0, 4);
  const base = fromWords.slice(0, 5) || 'TM';
  const taken = new Set(existing.map((code) => code.toUpperCase()));
  let code = base;
  let index = 2;
  while (taken.has(code)) {
    code = `${base.slice(0, 4)}${index}`.slice(0, 5);
    index += 1;
  }
  return code;
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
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
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function LeadersTab({ state, service, refresh }: {
  state: AdminState;
  service: AppService;
  refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<LeaderInput>(EMPTY_LEADER);
  const [agentsInput, setAgentsInput] = useState('');
  const [teamName, setTeamName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LeaderView | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_LEADERS_CSV);
  const [generatedCreds, setGeneratedCreds] = useState<{ email: string; display_name: string; password: string }[]>([]);

  const parsedCsv = useMemo(() => parseLeadersCsv(csvText), [csvText]);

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

  const openCreate = () => {
    setForm({ ...EMPTY_LEADER, team_id: null });
    setAgentsInput('');
    setTeamName('');
    setEditOpen(true);
  };

  const openEdit = (l: LeaderView) => {
    const team = l.team_id ? state.teams.find((t) => t.id === l.team_id) : null;
    setForm({
      id: l.id,
      email: l.email,
      display_name: l.display_name,
      phone: l.phone,
      college: l.college,
      photo_url: l.photo_url ?? null,
      ign: l.ign ?? '',
      role: l.role ?? null,
      secondary_role: l.secondary_role ?? null,
      rank: l.rank ?? '',
      peak_rank: l.peak_rank ?? '',
      main_agents: l.main_agents ?? [],
      kd: l.kd ?? null,
      tracker_url: l.tracker_url ?? null,
      bio: l.bio ?? '',
      status: l.status,
      team_id: l.team_id,
      password: '',
    });
    setAgentsInput((l.main_agents || []).join(', '));
    setTeamName(team?.name || '');
    setEditOpen(true);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({ ...prev, photo_url: dataUrl }));
      toast.info('Photo loaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const name = teamName.trim();
    const lowerName = name.toLowerCase();
    const currentTeam = form.team_id ? state.teams.find((t) => t.id === form.team_id) : null;
    const matchedTeam = name ? state.teams.find((t) => t.name.trim().toLowerCase() === lowerName) : null;
    const isRename = Boolean(name && currentTeam && !matchedTeam);
    const isCreate = Boolean(name && !currentTeam && !matchedTeam);
    const label = isRename
      ? 'Leader updated and team renamed'
      : isCreate
        ? 'Leader created with a new team'
        : form.id ? 'Leader updated' : 'Leader created';

    void run(label, async () => {
      let nextTeamId: string | null = null;
      if (!name) {
        nextTeamId = null;
      } else if (matchedTeam) {
        nextTeamId = matchedTeam.id;
      } else if (currentTeam) {
        const otherCodes = state.teams.filter((t) => t.id !== currentTeam.id).map((t) => t.short_name);
        await service.saveTeam({
          ...teamToInput(currentTeam),
          name,
          short_name: makeShortCode(name, otherCodes),
        });
        nextTeamId = currentTeam.id;
      } else {
        await service.saveTeam({
          name,
          short_name: makeShortCode(name, state.teams.map((t) => t.short_name)),
          primary_color: '#E15F03',
          secondary_color: '#14110F',
          logo_url: null,
          budget_total: state.auction?.budget_total ?? 1000,
          min_squad_size: null,
          max_squad_size: null,
          sort_order: state.teams.length + 1,
          is_active: true,
        });
        const fresh = await service.getAdminState();
        const created = fresh.teams.find((t) => t.name.trim().toLowerCase() === lowerName);
        nextTeamId = created?.id ?? null;
      }
      const mainAgents = agentsInput.split(/[;,/|]/).map((a) => a.trim()).filter(Boolean);
      await service.saveLeader({
        ...form,
        main_agents: mainAgents,
        team_id: nextTeamId,
        password: form.password || undefined,
      });
      setEditOpen(false);
    });
  };

  const handleCsvFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    toast.info(`Loaded ${file.name}`);
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE_LEADERS_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leaders-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    if (!parsedCsv.length) {
      toast.error('No valid leader rows found in CSV.');
      return;
    }
    void run('Imported CSV leaders', async () => {
      const generated: { email: string; display_name: string; password: string }[] = [];
      const count = await service.importLeaders(parsedCsv, (entry) => generated.push(entry));
      toast.info(`${count} leader${count === 1 ? '' : 's'} imported.`);
      setImportOpen(false);
      if (generated.length > 0) setGeneratedCreds(generated);
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-[#D7D7D7]/65">
          {state.leaders.length} leader accounts · assign teams, change logins, add photos or suspend access.
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="btn-ghost !min-h-10 !px-3.5 !text-[11px]" onClick={() => setImportOpen(true)}>
            <Upload size={14} /> Import CSV
          </button>
          <button type="button" disabled={busy || state.leaders.length === 0} className="btn-danger !min-h-10 !px-3.5 !text-[11px]" onClick={() => setClearAllOpen(true)}>
            <Trash2 size={14} /> Clear All
          </button>
          <button type="button" disabled={busy} className="btn-primary !min-h-10 !px-4 !text-[11px]" onClick={openCreate}>
            <Plus size={14} /> Add Leader
          </button>
        </div>
      </div>

      <div className="glass-soft overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead className="border-b border-[#D7D7D7]/10 bg-[#14110F]/65 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#D7D7D7]/50">
              <tr>
                <th className="px-4 py-3">Leader / IGN</th>
                <th className="px-4 py-3">Role &amp; Rank</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Tracker / K/D</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {state.leaders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#D7D7D7]/50">
                    No leader accounts yet.
                  </td>
                </tr>
              )}
              {state.leaders.map((leader) => {
                const team = leader.team_id ? state.teams.find((t) => t.id === leader.team_id) : null;
                return (
                  <tr key={leader.id} className="hover:bg-[#26211F]/55">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar name={leader.ign || leader.display_name} photoUrl={leader.photo_url} size="xs" role={leader.role || undefined} />
                        <div>
                          <div className="font-bold text-[#D7D7D7]">
                            {leader.display_name}
                            {leader.ign && <span className="ml-1.5 text-[11px] font-semibold text-[#F28316]">{leader.ign}</span>}
                          </div>
                          <div className="font-mono text-[11px] text-[#D7D7D7]/55">{leader.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#D7D7D7]/85">
                        {leader.role ? ROLE_LABELS[leader.role] : 'Role —'}
                        {leader.secondary_role ? ` / ${ROLE_LABELS[leader.secondary_role]}` : ''}
                      </div>
                      <div className="text-[11px] text-[#D7D7D7]/55">{leader.rank || 'Rank —'}</div>
                    </td>
                    <td className="px-4 py-3">
                      {team ? (
                        <div className="flex items-center gap-2">
                          <TeamLogo team={team} size="xs" />
                          <span className="font-semibold text-[#D7D7D7]">{team.name}</span>
                        </div>
                      ) : (
                        <span className="text-[#D7D7D7]/50">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold tabular-nums text-[#D7D7D7]/80">
                          {leader.kd != null ? `${leader.kd.toFixed(2)} K/D` : 'K/D —'}
                        </span>
                        <TrackerButton url={leader.tracker_url} className="!px-2 !py-1 !text-[10px]" />
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusPill status={leader.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          className="rounded-lg border border-[#D7D7D7]/15 bg-[#26211F]/60 p-1.5 text-[#D7D7D7]/80 hover:bg-[#26211F] hover:text-[#D7D7D7]"
                          title="Edit leader"
                          onClick={() => openEdit(leader)}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          className="rounded-lg border border-[#E15F03]/45 bg-[#E15F03]/15 p-1.5 text-[#E15F03] hover:bg-[#E15F03]/25"
                          title="Delete leader"
                          onClick={() => setDeleteTarget(leader)}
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

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={form.id ? 'Edit Leader' : 'Add Leader'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/55 p-4 sm:flex-row sm:items-center">
            <PlayerAvatar name={form.display_name || 'L'} photoUrl={form.photo_url} size="md" />
            <div className="flex-1 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Leader Photo</div>
              <div className="flex flex-wrap gap-2">
                <input
                  className="field !min-h-9 flex-1 min-w-[160px]"
                  placeholder="Paste photo URL (https://…)"
                  value={form.photo_url || ''}
                  onChange={(e) => setForm({ ...form, photo_url: e.target.value || null })}
                />
                <label className="btn-ghost !min-h-9 cursor-pointer !px-3 !text-[11px]">
                  <ImagePlus size={13} /> Upload
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { void handlePhotoUpload(e); }} />
                </label>
                {form.photo_url && (
                  <button type="button" className="btn-danger !min-h-9 !px-2.5 !text-[11px]" onClick={() => setForm({ ...form, photo_url: null })}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Display Name *</label>
              <input className="field" required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Email *</label>
              <input type="email" className="field" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Phone</label>
              <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">College</label>
              <input className="field" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })} />
            </div>
            <div>
              <label htmlFor="leader-team-name" className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Team Name</label>
              <input
                id="leader-team-name"
                className="field"
                list="leader-team-options"
                placeholder="e.g. Team Inferno"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
              />
              <datalist id="leader-team-options">
                {state.teams.map((t) => <option key={t.id} value={t.name} />)}
              </datalist>
              <p className="mt-1 text-[10px] text-[#D7D7D7]/45">
                Pick an existing team. Type a new name to create a team or rename this leader's team. Leave blank for no team.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Status</label>
              <select className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LeaderStatus })}>
                <option value="active">Active</option>
                <option value="invited">Invited</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>
          {/* Player profile & stats */}
          <div className="rounded-2xl border border-[#D7D7D7]/10 bg-[#26211F]/40 p-4 space-y-3">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#F28316]">
              Player Profile &amp; Stats
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">IGN / Riot ID</label>
                <input className="field" placeholder="e.g. ARJUN#INF" value={form.ign || ''} onChange={(e) => setForm({ ...form, ign: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">K/D</label>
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
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Primary Role</label>
                <select className="field" value={form.role || ''} onChange={(e) => setForm({ ...form, role: (e.target.value || null) as PlayerRole | null })}>
                  <option value="">None</option>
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
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Current Rank</label>
                <input className="field" placeholder="e.g. Immortal 2" value={form.rank || ''} onChange={(e) => setForm({ ...form, rank: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Peak Rank</label>
                <input className="field" placeholder="e.g. Radiant" value={form.peak_rank || ''} onChange={(e) => setForm({ ...form, peak_rank: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Main Agents (comma-separated)</label>
                <input className="field" placeholder="Omen, Viper, Astra" value={agentsInput} onChange={(e) => setAgentsInput(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Tracker.gg URL</label>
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
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">Bio / Scouting Notes</label>
              <textarea
                className="field !min-h-[72px]"
                placeholder="Playstyle, IGL notes, highlights…"
                value={form.bio || ''}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/65">
              {form.id ? 'New Password (optional, min 10 chars)' : 'Temporary Password * (min 10 chars)'}
            </label>
            <input
              type="password"
              className="field"
              required={!form.id}
              minLength={10}
              placeholder={form.id ? 'Leave blank to keep existing password' : 'Enter password (10+ characters)'}
              value={form.password || ''}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-ghost" onClick={() => setEditOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save Leader'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={generatedCreds.length > 0}
        onClose={() => setGeneratedCreds([])}
        title="Generated Leader Passwords"
        subtitle="Copy and share these one-time passwords securely. They will not be shown again after closing this dialog."
        size="lg"
        footer={<>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              const text = generatedCreds.map((c) => `${c.display_name} <${c.email}>: ${c.password}`).join('\n');
              void navigator.clipboard.writeText(text).then(() => toast.success('Copied passwords to clipboard.'));
            }}
          >
            Copy All
          </button>
          <button type="button" className="btn-primary" onClick={() => setGeneratedCreds([])}>Done</button>
        </>}
      >
        <div className="overflow-x-auto rounded-2xl border border-[#D7D7D7]/10">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D7D7D7]/10 bg-[#14110F]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#D7D7D7]/60">
              <tr>
                <th className="px-3 py-2">Leader</th>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Generated Password</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D7D7D7]/[0.06]">
              {generatedCreds.map((entry) => (
                <tr key={entry.email}>
                  <td className="px-3 py-2 font-semibold text-[#D7D7D7]">{entry.display_name}</td>
                  <td className="px-3 py-2 text-[#D7D7D7]/70">{entry.email}</td>
                  <td className="px-3 py-2 font-mono text-[#F28316] select-all">{entry.password}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Leaders from CSV"
        subtitle="Upload a .csv file or paste rows. Supports display_name, email, phone, college, team, status, password, photo_url, ign, role, secondary_role, rank, peak_rank, main_agents, kd, tracker_url, bio."
        size="xl"
        footer={<>
          <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>Cancel</button>
          <button type="button" disabled={busy || parsedCsv.length === 0} className="btn-primary" onClick={handleImport}>
            Import {parsedCsv.length} Leader{parsedCsv.length === 1 ? '' : 's'}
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
            className="field font-mono !text-[11px] min-h-[140px]"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />

          {parsedCsv.length > 0 && (
            <div className="max-h-52 overflow-auto rounded-2xl border border-[#D7D7D7]/10 bg-[#14110F]/65">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-[#D7D7D7]/10 text-[9px] uppercase tracking-wider text-[#D7D7D7]/50">
                  <tr>
                    <th className="px-3 py-2">Display Name</th>
                    <th className="px-3 py-2">IGN</th>
                    <th className="px-3 py-2">Role / Rank</th>
                    <th className="px-3 py-2">Team</th>
                    <th className="px-3 py-2">K/D</th>
                    <th className="px-3 py-2">Tracker</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {parsedCsv.slice(0, 25).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-bold text-[#D7D7D7]">{r.display_name}</td>
                      <td className="px-3 py-2 text-[#F28316]">{r.ign || '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{[r.role, r.rank].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{r.team || 'Unassigned'}</td>
                      <td className="px-3 py-2 tabular-nums text-[#D7D7D7]/80">{r.kd != null ? r.kd.toFixed(2) : '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/65">{isValidTrackerUrl(r.tracker_url) ? 'Valid' : '—'}</td>
                      <td className="px-3 py-2 text-[#D7D7D7]/80">{r.status || 'active'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.display_name}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await run(`Deleted ${deleteTarget.display_name}`, () => service.deleteLeader(deleteTarget.id));
          setDeleteTarget(null);
        }}
      >
        <p>You can't delete a leader who's placed bids. Suspend them instead.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={clearAllOpen}
        onClose={() => setClearAllOpen(false)}
        title="Clear all leaders?"
        confirmLabel="Clear All Leaders"
        danger
        busy={busy}
        onConfirm={async () => {
          await run('Cleared all leaders', () => service.clearAllLeaders());
          setClearAllOpen(false);
        }}
      >
        <p>
          This removes all {state.leaders.length} leader account{state.leaders.length === 1 ? '' : 's'} for good. They won't be able to log in.
        </p>
      </ConfirmDialog>
    </div>
  );
}
