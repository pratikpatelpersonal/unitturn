import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { REMOTE_PREFIX, remoteEnabled, viewUrl } from './backend';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { touch } from './activity';
import { BodyPortal } from './Portal';
import { Alert, Image, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { fmtDuration, fmtTime } from './format';
import { useStore } from './store';
import { colors, radius } from './theme';
import { DraftMedia, Media } from './types';

/**
 * Full-screen container for the viewer. Phones use a Modal. On the web a Modal mounted at the root
 * ends up *behind* sheets opened later (same z-index, earlier in the DOM), so the web version is a
 * fixed overlay above everything, closed with Escape.
 */
function Overlay({ visible, onRequestClose, children }: { visible: boolean; onRequestClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onRequestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onRequestClose]);
  if (Platform.OS === 'web') {
    if (!visible) return null;
    return <BodyPortal><View style={{ position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 100000 } as any}>{children}</View></BodyPortal>;
  }
  return <Modal visible={visible} animationType="fade" onRequestClose={onRequestClose}>{children}</Modal>;
}

// ── Capture ──
function toDraft(a: ImagePicker.ImagePickerAsset): DraftMedia {
  return { kind: a.type === 'video' ? 'video' : 'photo', uri: a.uri, durationMs: a.duration ?? undefined };
}

async function fromCamera(): Promise<DraftMedia[]> {
  try {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera access needed', 'Allow camera access in Settings to capture proof, or choose from your library.');
      return [];
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.6, videoMaxDuration: 45, videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium });
    return r.canceled ? [] : r.assets.map(toDraft);
  } catch {
    return fromLibrary();
  }
}

async function fromLibrary(): Promise<DraftMedia[]> {
  try {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, quality: 0.6 });
    return r.canceled ? [] : r.assets.map(toDraft);
  } catch {
    Alert.alert('Could not open library');
    return [];
  }
}

/** Camera / Library / Sample buttons. "Sample" adds a placeholder so the demo can be clicked through without real media. */
export function AddProof({ onAdd, sample = 'Sample photo', sampleKind = 'photo' }: { onAdd: (m: DraftMedia[]) => void; sample?: string; sampleKind?: 'photo' | 'video' }) {
  // A computer browser has no camera roll: one upload button opens the file picker.
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const btn = (label: string, onPress: () => void, dashed?: boolean) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, paddingVertical: 12, borderRadius: radius.sm, alignItems: 'center',
        borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid', borderColor: dashed ? colors.faint : colors.teal,
        backgroundColor: dashed ? 'transparent' : colors.tealSoft, opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: dashed ? colors.muted : colors.teal, fontWeight: '700', fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {desktop ? (
        btn('Upload photo / video', async () => { const m = await fromLibrary(); if (m.length) onAdd(m); })
      ) : (
        <>
          {btn('Camera', async () => { const m = await fromCamera(); if (m.length) onAdd(m); })}
          {btn('Library', async () => { const m = await fromLibrary(); if (m.length) onAdd(m); })}
        </>
      )}
      {/* Placeholder proof exists for the local demo only; real teams always attach a real photo or video. */}
      {!remoteEnabled ? btn(sample, () => onAdd([{ kind: sampleKind, label: sample, durationMs: sampleKind === 'video' ? 12000 : undefined }]), true) : null}
    </View>
  );
}

// ── Display ──
/** Stored proof lives in private storage: swap its reference for a short-lived viewing link. */
function useUri(uri?: string): string | undefined {
  const isRemote = !!uri && uri.startsWith(REMOTE_PREFIX);
  const [url, setUrl] = useState<string | undefined>(isRemote ? undefined : uri);
  useEffect(() => {
    if (!uri || !isRemote) { setUrl(uri); return; }
    let live = true;
    viewUrl(uri).then((u) => live && setUrl(u)).catch(() => live && setUrl(undefined));
    return () => { live = false; };
  }, [uri]);
  return url;
}

const TINTS = ['#CFE3E7', '#D9E4EE', '#E4E9DD', '#EADFD6', '#DCD9EA'];

export function MediaTile({ m, size = 84, onPress }: { m: Media; size?: number; onPress?: () => void }) {
  const [broken, setBroken] = useState(false);
  const uri = useUri(m.uri);
  const tint = TINTS[m.id.charCodeAt(m.id.length - 1) % TINTS.length];
  const showImage = m.kind === 'photo' && uri && !broken;
  return (
    <Pressable onPress={onPress} style={{ width: size, height: size, borderRadius: 10, overflow: 'hidden', backgroundColor: m.kind === 'video' ? colors.navyDeep : tint }}>
      {showImage ? (
        <Image source={{ uri }} style={{ width: size, height: size }} onError={() => setBroken(true)} />
      ) : m.kind === 'video' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: size * 0.38, height: size * 0.38, borderRadius: size * 0.19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.white, fontSize: size * 0.18, marginLeft: 2 }}>▶</Text>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, padding: 6, justifyContent: 'center' }}>
          <Text style={{ color: colors.navy, opacity: 0.55, fontSize: Math.max(9, size * 0.11), textAlign: 'center' }} numberOfLines={3}>{m.label ?? 'Photo'}</Text>
        </View>
      )}
      <View style={{ position: 'absolute', left: 5, bottom: 5, backgroundColor: 'rgba(15,36,56,0.72)', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
        <Text style={{ color: colors.white, fontSize: 9, fontWeight: '700', letterSpacing: 0.5 }}>{m.kind === 'video' ? `VIDEO ${fmtDuration(m.durationMs)}`.trim() : 'PHOTO'}</Text>
      </View>
    </Pressable>
  );
}

export function MediaStrip({ items, onRemove, size = 84 }: { items: Media[]; onRemove?: (id: string) => void; size?: number }) {
  const viewer = useViewer();
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map((m, i) => (
        <View key={m.id}>
          <MediaTile m={m} size={size} onPress={() => viewer.open(items, i)} />
          {onRemove ? (
            <Pressable onPress={() => onRemove(m.id)} hitSlop={8} style={{ position: 'absolute', right: -6, top: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.white, fontSize: 11 }}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

// ── Full-screen viewer ──
interface ViewerApi { open: (items: Media[], index: number) => void }
const ViewerCtx = createContext<ViewerApi>({ open: () => {} });
export const useViewer = () => useContext(ViewerCtx);

function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={{ width: '100%', height: 360 }} nativeControls contentFit="contain" />;
}

export function ViewerProvider({ children }: { children: React.ReactNode }) {
  const { nameOf } = useStore();
  const [state, setState] = useState<{ items: Media[]; i: number } | null>(null);
  const m = state ? state.items[state.i] : null;
  const url = useUri(m?.uri);
  const insets = useSafeAreaInsets();
  return (
    <ViewerCtx.Provider value={{ open: (items, i) => setState({ items, i }) }}>
      {children}
      <Overlay visible={!!m} onRequestClose={() => setState(null)}>
        {m ? <StatusBar style="light" /> : null}
        <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }} onTouchStart={touch}>
          {m ? (
            <>
              {m.kind === 'video' && url ? (
                <Player key={url} uri={url} />
              ) : m.kind === 'photo' && url ? (
                <Image source={{ uri: url }} style={{ width: '100%', height: '70%' }} resizeMode="contain" />
              ) : (
                <View style={{ alignSelf: 'center', width: '88%', aspectRatio: 1.2, borderRadius: 14, backgroundColor: m.kind === 'video' ? colors.navyDeep : '#CFE3E7', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                  <Text style={{ fontSize: 44, color: m.kind === 'video' ? colors.white : colors.navy, opacity: 0.6 }}>{m.kind === 'video' ? '▶' : '▣'}</Text>
                  <Text style={{ color: m.kind === 'video' ? colors.white : colors.navy, opacity: 0.7, marginTop: 10, textAlign: 'center' }}>{m.label ?? 'Sample'}</Text>
                  <Text style={{ color: m.kind === 'video' ? colors.white : colors.navy, opacity: 0.45, marginTop: 6, fontSize: 11 }}>Sample media for the demo</Text>
                </View>
              )}
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 40, paddingHorizontal: 20 }}>
                <Text style={{ color: '#fff', fontSize: 14 }}>{m.label ?? (m.kind === 'video' ? 'Video' : 'Photo')}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 }}>
                  Captured by {nameOf(m.by)} · {fmtTime(m.at)}
                </Text>
                {state && state.items.length > 1 ? (
                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
                    <Pressable hitSlop={12} onPress={() => setState({ ...state, i: (state.i - 1 + state.items.length) % state.items.length })}><Text style={{ color: '#fff', fontSize: 13 }}>‹ Prev</Text></Pressable>
                    <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>{state.i + 1} / {state.items.length}</Text>
                    <Pressable hitSlop={12} onPress={() => setState({ ...state, i: (state.i + 1) % state.items.length })}><Text style={{ color: '#fff', fontSize: 13 }}>Next ›</Text></Pressable>
                  </View>
                ) : null}
              </View>
              <Pressable onPress={() => setState(null)} hitSlop={10} accessibilityLabel="Close" style={{ position: 'absolute', top: Math.max(insets.top, 12) + 12, right: 20, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 16 }}>✕</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </Overlay>
    </ViewerCtx.Provider>
  );
}
