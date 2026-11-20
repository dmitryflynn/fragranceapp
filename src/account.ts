import { cloud } from './cloud';

export type AccountExport = {
  schema: 1;
  exportedAt: string;
  account: { id: string; email: string | null; createdAt: string | null };
  records: unknown[];
  entitlement: {
    premium: boolean;
    expiresAt: string | null;
    source: string;
    willRenew: boolean | null;
    environment: string | null;
    revokedAt: string | null;
    updatedAt: string;
  } | null;
  format: 'scent-library-account';
};

export type AccountDeletion = {
  deleted: true;
  receiptId: string | null;
  recordCount: number;
  billingErased: boolean;
  retained: string[];
};

async function functionError(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === 'function') {
    try {
      const payload = await context.json();
      if (payload && typeof payload.error === 'string') return payload.error;
    } catch {
      // The response was not JSON; fall back to the transport message.
    }
  }
  return error instanceof Error ? error.message : 'The server request failed.';
}

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!cloud) throw new Error('Cloud backup is not configured in this build.');
  const result = await cloud.functions.invoke(name, { body });
  if (result.error) throw new Error(await functionError(result.error));
  return result.data as T;
}

export function exportAccount(): Promise<AccountExport> {
  return invoke<AccountExport>('export-account', {});
}

export function deleteCloudAccount(options: { acknowledgeActiveBilling?: boolean; source?: 'app' | 'web' }): Promise<AccountDeletion> {
  return invoke<AccountDeletion>('delete-account', {
    confirm: 'DELETE',
    source: options.source ?? 'app',
    acknowledgeActiveBilling: options.acknowledgeActiveBilling === true,
  });
}
