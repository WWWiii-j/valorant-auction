import { createClient, type User } from 'npm:@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = ['https://valorant-auction.vercel.app'];
const MIN_PASSWORD_LENGTH = 10;

function getCorsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
  const origin = req.headers.get('Origin') || '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (origin && allowlist.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

interface Body {
  leader_id?: string | null;
  email?: string;
  password?: string;
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !anonKey || !serviceKey) {
      throw new Error('Supabase function environment is not configured.');
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Not authenticated.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Not authenticated.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const service = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: fresh, error: freshError } = await service.auth.admin.getUserById(user.id);
    if (freshError || fresh?.user?.app_metadata?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Admin access is required.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const actorName = (fresh.user.user_metadata?.display_name as string) || fresh.user.email || 'Auction Admin';

    const body = (await req.json()) as Body;
    const email = (body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) throw new Error('A valid email is required.');

    const password = body.password && body.password.trim() ? body.password : undefined;
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }

    const findUserByEmail = async (target: string): Promise<User | null> => {
      let page = 1;
      for (;;) {
        const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        const found = data.users.find((u) => (u.email || '').toLowerCase() === target);
        if (found) return found;
        if (data.users.length < 1000) return null;
        page += 1;
      }
    };

    let targetUser: User | null = null;
    let existingUserId: string | null = null;

    if (body.leader_id) {
      const { data: leader, error: leaderErr } = await service
        .from('leaders')
        .select('id, user_id, email')
        .eq('id', body.leader_id)
        .maybeSingle();
      if (leaderErr || !leader) throw new Error('Leader not found.');
      existingUserId = leader.user_id || null;

      if (existingUserId) {
        const { data: linkedUser, error: linkedErr } = await service.auth.admin.getUserById(existingUserId);
        if (!linkedErr && linkedUser?.user) {
          targetUser = linkedUser.user;
        }
      }
      if (!targetUser && leader.email) {
        targetUser = await findUserByEmail(leader.email.trim().toLowerCase());
      }
    }

    // Check for collisions with the target email before creating or updating
    const emailMatch = await findUserByEmail(email);
    if (emailMatch && (!targetUser || emailMatch.id !== targetUser.id)) {
      if (emailMatch.app_metadata?.role === 'admin') {
        return new Response(JSON.stringify({ error: 'Cannot assign an admin account email to a team leader.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: otherLeader } = await service
        .from('leaders')
        .select('id')
        .eq('user_id', emailMatch.id)
        .maybeSingle();
      if (otherLeader && otherLeader.id !== body.leader_id) {
        throw new Error('This email is already linked to another leader account.');
      }
      if (!targetUser) targetUser = emailMatch;
    }

    if (targetUser) {
      if (targetUser.app_metadata?.role === 'admin') {
        return new Response(JSON.stringify({ error: 'Cannot modify an admin auth account from leader management.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: otherLeader } = await service
        .from('leaders')
        .select('id')
        .eq('user_id', targetUser.id)
        .maybeSingle();
      if (otherLeader && otherLeader.id !== body.leader_id) {
        throw new Error('This auth account is already linked to another leader.');
      }
    }

    let action = 'noop';
    let userId: string | null = targetUser?.id ?? null;

    if (targetUser) {
      const patch: { email?: string; password?: string } = {};
      if ((targetUser.email || '').toLowerCase() !== email) patch.email = email;
      if (password) patch.password = password;
      if (patch.email || patch.password) {
        const { error } = await service.auth.admin.updateUserById(targetUser.id, patch);
        if (error) throw error;
        action = patch.password ? 'leader_password_reset' : 'leader_email_updated';
      }
    } else if (password) {
      const { data: created, error } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error) throw error;
      userId = created.user.id;
      action = 'leader_auth_created';
    } else if (!body.leader_id) {
      throw new Error(`Set a temporary password of at least ${MIN_PASSWORD_LENGTH} characters.`);
    }

    // Explicitly link leaders.user_id on updates when available
    if (body.leader_id && userId && userId !== existingUserId) {
      await service
        .from('leaders')
        .update({ user_id: userId })
        .eq('id', body.leader_id);
    }

    // Audit auth account changes
    if (action !== 'noop') {
      const { data: auction } = await service
        .from('auctions')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (auction?.id) {
        await service.from('audit_logs').insert({
          auction_id: auction.id,
          actor_name: actorName,
          action,
          entity_type: 'leader',
          entity_id: body.leader_id || null,
          summary: action === 'leader_auth_created'
            ? `Created auth login for leader ${email}`
            : action === 'leader_password_reset'
              ? `Reset password for leader ${email}`
              : `Updated login email for leader to ${email}`,
        });
      }
    }

    return new Response(JSON.stringify({ ok: true, user_id: userId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed.' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
