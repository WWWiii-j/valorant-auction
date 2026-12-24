import type { AppService } from './service';
import { LocalService } from './localService';
import { SupabaseService } from './supabaseService';

let instance: AppService | null = null;

export function isDemoModeAllowed(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true');
}

export function getServiceOrNull(): AppService | null {
  if (instance) return instance;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && key) {
    instance = new SupabaseService(url, key);
    return instance;
  }
  if (isDemoModeAllowed()) {
    instance = new LocalService();
    return instance;
  }
  return null;
}

/**
 * Uses Supabase when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured;
 * only falls back to local demo mode in dev or when VITE_DEMO_MODE=true.
 */
export function getService(): AppService {
  const svc = getServiceOrNull();
  if (!svc) {
    throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment configuration.');
  }
  return svc;
}
