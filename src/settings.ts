import { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  proofRules: {},
  report: {
    recipientRoles: ['manager', 'assistant', 'leasing'],
    extraEmails: [],
    includePhotos: true,
    includeResident: false,
    prompt: true,
  },
  security: { autoLockMinutes: 15, maskResidents: true },
  team: { name: '' },
  signoff: { requireIssuesVerified: true },
  storage: { provider: 'device', site: '', library: 'Turnip Crew' },
  integrations: { entrata: { enabled: false, propertyId: '' } },
};

export function mergeSettings(s?: Partial<Settings>): Settings {
  const d = DEFAULT_SETTINGS;
  return {
    proofRules: s?.proofRules ?? d.proofRules,
    report: { ...d.report, ...(s?.report ?? {}) },
    security: { ...d.security, ...(s?.security ?? {}) },
    team: { ...d.team, ...(s?.team ?? {}) },
    signoff: { ...d.signoff, ...(s?.signoff ?? {}) },
    storage: { ...d.storage, ...(s?.storage ?? {}) },
    integrations: { entrata: { ...d.integrations.entrata, ...(s?.integrations?.entrata ?? {}) } },
  };
}

/** Resident names are personal data: initials only unless the viewer is the Property Manager or masking is off. */
export function residentName(name: string, s: Settings, isManager: boolean): string {
  const clean = name.replace(/ \((outgoing|incoming)\)/, '');
  if (!s.security.maskResidents || isManager) return clean;
  if (/^(outgoing|incoming) resident$/i.test(clean)) return clean;
  return clean.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + '.').join(' ') || clean;
}
