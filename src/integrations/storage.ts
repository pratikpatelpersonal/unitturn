// MEDIA STORAGE: pluggable provider so photos/videos can move off the device
// without touching screens. Today: LocalProvider (URIs stay on the phone).
//
// Recommended production path (see docs/ARCHITECTURE.md):
//   phone ─(resumable, signed upload)→ private cloud bucket  (capture buffer, works on bad signal)
//          └─ background worker ─(Microsoft Graph, Sites.Selected)→ SharePoint library (system of record)
// The database keeps only metadata + the SharePoint driveItem id, never the file.

export interface StoredMedia {
  id: string;
  provider: 'device' | 'bucket' | 'sharepoint';
  /** Opaque reference: local URI, bucket key, or SharePoint driveItem id. */
  ref: string;
  /** Where it lives in the folder tree, e.g. Turns/2027/C-437 Move-out 2027-01-12/Tasks/… */
  path: string;
}

export interface MediaStorage {
  upload(input: { uri: string; kind: 'photo' | 'video'; path: string }): Promise<StoredMedia>;
  /** Short-lived signed link for viewing. Never store permanent public URLs. */
  link(m: StoredMedia): Promise<string>;
}

export const LocalStorageProvider: MediaStorage = {
  async upload({ uri, path }) { return { id: uri, provider: 'device', ref: uri, path }; },
  async link(m) { return m.ref; },
};

/** Folder convention used for both the bucket and SharePoint. */
export function mediaPath(year: string, unit: string, type: string, date: string, area: 'Tasks' | 'Issues' | 'Thread' | 'Reports', file: string) {
  return `Turns/${year}/${unit} ${type} ${date}/${area}/${file}`;
}

export const SharePointProvider: MediaStorage = {
  async upload() { throw new Error('SharePoint is not connected yet (planned: Microsoft Graph, Sites.Selected app permission).'); },
  async link() { throw new Error('SharePoint is not connected yet.'); },
};
