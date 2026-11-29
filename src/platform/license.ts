import client from '../../config/client.json';

export type LicenseStatus = 'active' | 'grace' | 'expired' | 'unconfigured';

export interface LicenseValidationResult {
  companyId: string;
  licenseKey: string;
  status: LicenseStatus;
  expiresAt: string | null;
  daysRemaining: number | null;
  gracePeriodDays: number;
  maxBranches: number;
  maxUsers: number;
  isReadOnly: boolean;
  message: string;
}

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

export function evaluateLicense(now: Date = new Date()): LicenseValidationResult {
  const companyId = String(env.VITE_COMPANY_ID || client.companyId || 'master').trim();
  const licenseKey = String(env.VITE_LICENSE_KEY || client.license?.key || '').trim();
  const expiresAt = (env.VITE_LICENSE_EXPIRES_AT || client.license?.expiresAt || null) as string | null;
  const gracePeriodDays = Number(env.VITE_LICENSE_GRACE_DAYS ?? client.license?.gracePeriodDays ?? 14);
  const maxBranches = Number(env.VITE_LICENSE_MAX_BRANCHES ?? client.license?.maxBranches ?? 50);
  const maxUsers = Number(env.VITE_LICENSE_MAX_USERS ?? client.license?.maxUsers ?? 250);

  if (!licenseKey) {
    return {
      companyId,
      licenseKey: '',
      status: 'unconfigured',
      expiresAt,
      daysRemaining: null,
      gracePeriodDays,
      maxBranches,
      maxUsers,
      isReadOnly: false,
      message: 'License key belum dikonfigurasi.',
    };
  }

  if (!expiresAt) {
    return {
      companyId,
      licenseKey,
      status: 'active',
      expiresAt: null,
      daysRemaining: null,
      gracePeriodDays,
      maxBranches,
      maxUsers,
      isReadOnly: false,
      message: 'Lisensi aktif (tanpa batas waktu).',
    };
  }

  const expiryTime = Date.parse(expiresAt);
  if (Number.isNaN(expiryTime)) {
    return {
      companyId,
      licenseKey,
      status: 'unconfigured',
      expiresAt,
      daysRemaining: null,
      gracePeriodDays,
      maxBranches,
      maxUsers,
      isReadOnly: false,
      message: 'Format tanggal masa aktif lisensi tidak valid.',
    };
  }

  const diffDays = Math.ceil((expiryTime - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays >= 0) {
    return {
      companyId,
      licenseKey,
      status: 'active',
      expiresAt,
      daysRemaining: diffDays,
      gracePeriodDays,
      maxBranches,
      maxUsers,
      isReadOnly: false,
      message: `Lisensi aktif (${diffDays} hari tersisa).`,
    };
  }

  if (Math.abs(diffDays) <= gracePeriodDays) {
    const graceLeft = gracePeriodDays - Math.abs(diffDays);
    return {
      companyId,
      licenseKey,
      status: 'grace',
      expiresAt,
      daysRemaining: diffDays,
      gracePeriodDays,
      maxBranches,
      maxUsers,
      isReadOnly: false,
      message: `Masa aktif lisensi telah habis. Masa tenggang tersisa ${graceLeft} hari.`,
    };
  }

  return {
    companyId,
    licenseKey,
    status: 'expired',
    expiresAt,
    daysRemaining: diffDays,
    gracePeriodDays,
    maxBranches,
    maxUsers,
    isReadOnly: true,
    message: 'Masa aktif lisensi telah berakhir. Hubungi administrator untuk perpanjangan.',
  };
}
