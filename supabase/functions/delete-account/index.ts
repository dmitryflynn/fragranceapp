// Permanent account deletion required by App Store 5.1.1(v) and Google Play's
// User Data policy. The user is authenticated; deletion is confirmed in the
// body. Billing erasure failure is queued rather than blocking the user's exit.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cors, errorResponse, HttpError, json, log, preflight, readJson } from '../_shared/http.ts';
import { deleteSubscriber } from '../_shared/revenuecat.ts';

function active(row: any): boolean {
  return !!row?.premium
    && !row?.revoked_at
    && (!row?.expires_at || Date.parse(row.expires_at) > Date.now());
}

Deno.serve(async (request: Request) => {
  const allowed = cors(request, Deno.env.get('ALLOWED_ORIGINS'));
  if (!allowed.ok) return new Response('Origin not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return preflight(allowed.headers);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, allowed.headers);

  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization) return json({ error: 'Unauthorized' }, 401, allowed.headers);
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !serviceRole) return json({ error: 'Account deletion is not configured' }, 503, allowed.headers);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401, allowed.headers);

    const body = await readJson(request, 4096);
    if (body?.confirm !== 'DELETE') {
      return json({ error: 'Type DELETE to confirm account deletion', code: 'CONFIRMATION_REQUIRED' }, 400, allowed.headers);
    }
    const source = ['app', 'web', 'support'].includes(body?.source) ? body.source : 'app';

    const admin = createClient(url, serviceRole, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const entitlement = await admin.from('entitlements')
      .select('premium,expires_at,revoked_at')
      .eq('user_id', authData.user.id)
      .maybeSingle();
    if (entitlement.error) return json({ error: 'Could not read the account entitlement' }, 500, allowed.headers);

    if (active(entitlement.data) && body?.acknowledgeActiveBilling !== true) {
      return json({
        error: 'An active store subscription must be acknowledged before deletion. Deleting the account does not cancel it.',
        code: 'ACTIVE_BILLING',
      }, 409, allowed.headers);
    }

    const counted = await admin.from('library_records')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', authData.user.id);
    const recordCount = counted.count ?? 0;

    let billingErased = true;
    const revenueCatSecret = Deno.env.get('REVENUECAT_SECRET_KEY');
    if (revenueCatSecret) {
      const erased = await deleteSubscriber(authData.user.id, revenueCatSecret);
      billingErased = erased.ok;
      if (!erased.ok) {
        await admin.from('billing_erasure_queue').upsert({
          user_id: authData.user.id,
          attempts: 0,
          last_attempt_at: new Date().toISOString(),
          last_error: `RevenueCat returned ${erased.status}`,
        }, { onConflict: 'user_id' });
      } else {
        await admin.from('billing_erasure_queue').delete().eq('user_id', authData.user.id);
      }
    }

    const deleted = await admin.auth.admin.deleteUser(authData.user.id);
    if (deleted.error) {
      log('account_deletion_failed', { stage: 'auth' });
      return json({ error: 'The account could not be deleted. No local data was changed; retry shortly.' }, 500, allowed.headers);
    }

    let receiptId: string | null = null;
    const receipt = await admin.from('account_deletion_receipts')
      .insert({ record_count: recordCount, billing_erased: billingErased, source })
      .select('id')
      .single();
    if (!receipt.error) receiptId = receipt.data?.id ?? null;

    log('account_deleted', { source, recordCount, billingErased, receipt: !!receiptId });
    return json({
      deleted: true,
      receiptId,
      recordCount,
      billingErased,
      retained: billingErased ? [] : ['billing erasure retry queued'],
    }, 200, allowed.headers);
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(error, allowed.headers);
    return errorResponse(error, allowed.headers);
  }
});
