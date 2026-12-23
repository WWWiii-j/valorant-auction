import { createClient, type User } from 'npm:@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = ['https://valorant-auction.vercel.app'];

function getCorsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
  const origin = req.headers.get('Origin') || '';
  const allowedOrigin = allowlist.includes(origin) ? origin : allowlist[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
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
    if (!authHeader) throw new Error('Not authenticated.');

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) throw new Error('Not authenticated.');

    const service = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: fresh, error: freshError } = await service.auth.admin.getUserById(user.id);
    if (freshError || fresh?.user?.app_metadata?.role !== 'admin') {
      throw new Error('Admin access is required.');
    }

    const body = (await req.json()) as Body;
    const email = (body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) throw new Error('A valid email is required.');

    const password = body.password && body.password.trim() ? body.password : undefined;
    if (password && password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    let previousEmail: string | null = null;
    if (body.leader_id) {
      const { data: leader } = await service
        .from('leaders')
        .select('email')
        .eq('id', body.leader_id)
        .maybeSingle();
      previousEmail = (leader?.email || '').trim().toLowerCase() || null;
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

    let existing: User | null = null;
    if (previousEmail) existing = await findUserByEmail(previousEmail);
    if (!existing) existing = await findUserByEmail(email);

    if (existing) {
      const patch: { email?: string; password?: string } = {};
      if ((existing.email || '').toLowerCase() !== email) patch.email = email;
      if (password) patch.password = password;
      if (patch.email || patch.password) {
        const { error } = await service.auth.admin.updateUserById(existing.id, patch);
        if (error) throw error;
      }
    } else if (password) {
      const { error } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error) throw error;
    } else if (!body.leader_id) {
      throw new Error('Set a temporary password of at least 6 characters.');
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed.' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
