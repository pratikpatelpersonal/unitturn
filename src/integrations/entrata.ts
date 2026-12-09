// ENTRATA INTEGRATION: PLANNED, NOT IN THE INITIAL RELEASE.
// Everything the app needs from the property-management system goes through this
// interface, so the rest of the app never imports Entrata directly. Until it is
// connected, NoEntrata keeps units and dates manual.
//
// What we expect to wire up (confirm exact endpoints/scopes with Entrata's API docs and
// your Entrata rep before building; it needs a per-property API key, stored server-side only):
//   READ   upcoming move-outs / move-ins  → auto-create turns (unit, floor plan, date)
//   READ   unit + floor plan details      → remove manual typing
//   WRITE  "make-ready complete / unit ready" status when a turn finishes
//   WRITE  attach the completion report PDF to the unit or work order
// Resident names/contacts stay in Entrata. We only pull what a turn needs, and by default
// store resident initials, not full names (data minimisation).

export interface EntrataTurnSeed {
  externalId: string;
  unit: string;
  plan: string;
  type: 'move_out' | 'move_in';
  date: string; // YYYY-MM-DD
  residentRef?: string; // opaque Entrata id, NOT a name
}

export interface EntrataClient {
  readonly connected: boolean;
  upcomingTurns(propertyId: string, from: string, to: string): Promise<EntrataTurnSeed[]>;
  markUnitReady(propertyId: string, unit: string): Promise<void>;
  attachReport(propertyId: string, unit: string, pdf: Uint8Array, filename: string): Promise<void>;
}

export const NoEntrata: EntrataClient = {
  connected: false,
  async upcomingTurns() { return []; },
  async markUnitReady() {},
  async attachReport() {},
};
