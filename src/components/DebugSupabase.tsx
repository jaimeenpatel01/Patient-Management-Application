/**
 * TEMPORARY diagnostic panel — remove once the TestFlight "No API key found
 * in request" issue is resolved. Renders on the login screen and reports
 * whether the runtime Supabase config is intact and which layer drops the
 * apikey header.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { supabase } from '@/lib/supabase';

const URL_AT_RUNTIME = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY_AT_RUNTIME = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export function DebugSupabase() {
  const [lines, setLines] = useState<string[]>(['running…']);

  useEffect(() => {
    const out: string[] = [];
    const push = (s: string) => {
      out.push(s);
      setLines([...out]);
    };

    (async () => {
      const url = URL_AT_RUNTIME ?? '(undefined)';
      const key = KEY_AT_RUNTIME ?? '';
      push(`url: ${url}`);
      push(`key len: ${key.length} (expect 208)`);
      push(`key head: ${key.slice(0, 12)} tail: ${key.slice(-8)}`);

      // 1. Raw fetch, headers set explicitly. Isolates the network layer:
      //    if this fails, RN/the device is dropping headers, not supabase-js.
      try {
        const r = await fetch(`${url}/rest/v1/app_settings?select=min_app_version`, {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
        });
        push(`[1] raw fetch + headers: HTTP ${r.status} ${(await r.text()).slice(0, 80)}`);
      } catch (e: any) {
        push(`[1] raw fetch threw: ${e?.message}`);
      }

      // 2. Same request, apikey as a URL param instead of a header. If this
      //    succeeds while (1) fails, headers specifically are being stripped.
      try {
        const r = await fetch(
          `${url}/rest/v1/app_settings?select=min_app_version&apikey=${key}`
        );
        push(`[2] raw fetch + url param: HTTP ${r.status} ${(await r.text()).slice(0, 80)}`);
      } catch (e: any) {
        push(`[2] url param threw: ${e?.message}`);
      }

      // 3. The supabase-js auth path with deliberately bogus credentials.
      //    "Invalid login credentials" = apikey arrived fine.
      //    "No API key found"          = supabase-js isn't attaching it.
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: 'diagnostic@example.invalid',
          password: 'wrongpassword123',
        });
        push(`[3] supabase-js auth: ${error ? error.message : 'no error (unexpected)'}`);
      } catch (e: any) {
        push(`[3] supabase-js threw: ${e?.message}`);
      }

      // 4. A supabase-js table read, to see whether PostgREST differs from auth.
      try {
        const { error } = await supabase
          .from('app_settings')
          .select('min_app_version')
          .limit(1);
        push(`[4] supabase-js rest: ${error ? error.message : 'ok'}`);
      } catch (e: any) {
        push(`[4] supabase-js rest threw: ${e?.message}`);
      }
    })();
  }, []);

  return (
    <View style={{ backgroundColor: '#111', padding: 10, margin: 10, borderRadius: 8, maxHeight: 260 }}>
      <Text style={{ color: '#0f0', fontWeight: 'bold', fontSize: 11, marginBottom: 4 }}>
        SUPABASE DIAGNOSTIC (temporary)
      </Text>
      <ScrollView>
        {lines.map((l, i) => (
          <Text key={i} selectable style={{ color: '#0f0', fontSize: 10, marginBottom: 3 }}>
            {l}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}
