import type { AppService } from './service';
import { LocalService } from './localService';
import { SupabaseService } from './supabaseService';

let instance: AppService | null = null;

/**
 * Uses Supabase when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured;
 * otherwise runs the full local demo engine backed by localStorage.
 */
export function getService(): AppService {
  if (!instance) {
    const url = import.meta.env.VITE_SUPABASE_URL?.trim();
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    instance = url && key ? new SupabaseService(url, key) : new LocalService();
  }
  return instance;
}
