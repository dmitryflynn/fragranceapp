import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform, AppState } from 'react-native';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const cloud = url && key ? createClient(url, key, { auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: Platform.OS === 'web' } }) : null;
// Freeze each sync operation to its initiating account, even if auth changes
// while a network request is in flight. Never reuse mutable session headers.
export function scopedCloud(token:string){return url&&key?createClient(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;}
if (Platform.OS !== 'web' && cloud) {
  AppState.addEventListener('change', state => state === 'active' ? cloud.auth.startAutoRefresh() : cloud.auth.stopAutoRefresh());
}
