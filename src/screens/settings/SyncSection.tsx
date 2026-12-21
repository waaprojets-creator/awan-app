import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Modal, StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { IS_NATIVE, IS_DESKTOP } from '../../platform/platform';
import { getSyncStatus, subscribeSyncStatus, type SyncStatus } from '../../modules/sync/syncStatus';
import { DesktopSync } from '../../modules/sync/desktopSync';
import { PhoneSync } from '../../modules/sync/phoneSync';

/**
 * Réglages > SYNCHRO (J9 phase 2). PC : affiche le QR code d'appairage.
 * Téléphone : le scanne, puis synchronise sur le Wi-Fi. Finances jamais envoyées.
 */
export function SyncSection(): React.ReactElement | null {
  const theme = useTheme();
  const [st, setSt] = useState<SyncStatus>(getSyncStatus());
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => subscribeSyncStatus(setSt), []);

  if (!IS_DESKTOP && !IS_NATIVE) return null;

  const run = (fn: () => Promise<unknown>) => {
    setError(null);
    fn().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  const lastLine = st.busy ? 'SYNCHRONISATION…'
    : !st.last ? 'AUCUN ÉCHANGE POUR L’INSTANT'
      : st.last.ok ? `DERNIER ÉCHANGE ${fmtTime(st.last.at)} · REÇU ${st.last.received} · ENVOYÉ ${st.last.sent}`
        : `ÉCHEC ${fmtTime(st.last.at)} · ${st.last.error}`;

  return (
    <View style={s.section}>
      <Heading level={4} mono subtitle={IS_DESKTOP ? 'Téléphone ↔ PC par le Wi-Fi' : 'PC ↔ téléphone par le Wi-Fi'} style={s.heading}>SYNCHRO</Heading>
      <View style={[s.card, { backgroundColor: theme.surface, borderColor: Clr.white5 }]}>
        <View style={s.row}>
          <Text style={[s.title, { color: theme.title }]}>{st.paired ? (IS_DESKTOP ? 'TÉLÉPHONE APPAIRÉ' : 'PC APPAIRÉ') : 'NON APPAIRÉ'}</Text>
          <Text style={[s.desc, { color: theme.mute }]}>Chiffré de bout en bout, sans internet. Données financières jamais synchronisées.</Text>
          {st.paired && <Text style={[s.desc, { color: st.last && !st.last.ok ? theme.statusWarn : theme.mute }]}>{lastLine}</Text>}
          {error && <Text style={[s.desc, { color: theme.statusWarn }]}>{error}</Text>}
        </View>

        {IS_DESKTOP && st.qr && <PairingQr text={st.qr} />}

        {IS_DESKTOP && !st.qr && (
          <Touch onPress={() => run(() => DesktopSync.startPairing())} style={[s.btn, { borderColor: Clr.white10 }]}>
            <Text style={[s.title, { color: theme.selected }]}>{st.paired ? 'NOUVEL APPAIRAGE (NOUVEAU QR CODE)' : 'APPAIRER UN TÉLÉPHONE'}</Text>
          </Touch>
        )}
        {IS_NATIVE && !st.paired && (
          <Touch onPress={() => setScanning(true)} style={[s.btn, { borderColor: Clr.white10 }]}>
            <Text style={[s.title, { color: theme.selected }]}>SCANNER LE QR CODE DU PC</Text>
          </Touch>
        )}
        {IS_NATIVE && st.paired && (
          <Touch onPress={() => run(() => PhoneSync.syncNow())} style={[s.btn, { borderColor: Clr.white10 }]}>
            <Text style={[s.title, { color: theme.selected }]}>SYNCHRONISER MAINTENANT</Text>
          </Touch>
        )}
        {st.paired && (
          <Touch onPress={() => run(() => (IS_DESKTOP ? DesktopSync.forget() : PhoneSync.forget()))} style={[s.btn, { borderColor: Clr.white10 }]}>
            <Text style={[s.title, { color: theme.mute }]}>{IS_DESKTOP ? 'OUBLIER CE TÉLÉPHONE' : 'OUBLIER CE PC'}</Text>
          </Touch>
        )}
      </View>
      {IS_NATIVE && scanning && (
        <QrScanner
          onCancel={() => setScanning(false)}
          onScanned={(text) => { setScanning(false); run(() => PhoneSync.pair(text)); }}
        />
      )}
    </View>
  );
}

function fmtTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** QR code dessiné en SVG (noir sur blanc : lisible par toutes les caméras). */
function PairingQr({ text }: { text: string }): React.ReactElement {
  const theme = useTheme();
  const { size, path } = useMemo(() => {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(x, y)) d += `M${x + QR_MARGIN} ${y + QR_MARGIN}h1v1h-1z`;
    return { size: n + 2 * QR_MARGIN, path: d };
  }, [text]);
  return (
    <View style={s.qrBox}>
      <Svg width={QR_PX} height={QR_PX} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill={Clr.white} />
        <Path d={path} fill={Clr.black} />
      </Svg>
      <Text style={[s.desc, { color: theme.mute, textAlign: 'center' }]}>
        Sur le téléphone : Réglages › Synchro › Scanner. Le QR code disparaît après le premier échange.
      </Text>
    </View>
  );
}

const QR_MARGIN = 4;
const QR_PX = 240;

function QrScanner({ onScanned, onCancel }: { onScanned: (text: string) => void; onCancel: () => void }): React.ReactElement {
  const theme = useTheme();
  const [perm, requestPerm] = useCameraPermissions();
  const [done, setDone] = useState(false);
  useEffect(() => { if (perm && !perm.granted && perm.canAskAgain) void requestPerm(); }, [perm, requestPerm]);
  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <View style={[s.scanner, { backgroundColor: theme.bg }]}>
        {perm?.granted ? (
          <CameraView
            style={s.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={done ? undefined : ({ data }) => { setDone(true); onScanned(data); }}
          />
        ) : (
          <Text style={[s.desc, { color: theme.mute }]}>Autorisation de la caméra nécessaire pour lire le QR code du PC.</Text>
        )}
        <Touch onPress={onCancel} style={[s.btn, { borderColor: Clr.white10 }]}>
          <Text style={[s.title, { color: theme.title }]}>ANNULER</Text>
        </Touch>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  section: { marginBottom: Sp[10] },
  heading: { marginBottom: Sp[6] },
  card: { borderWidth: 1, overflow: 'hidden' },
  row: { padding: Sp[5], gap: Sp[2] },
  title: { fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.body_033 },
  desc: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, letterSpacing: Ls.tight },
  btn: { paddingVertical: Sp[3], alignItems: 'center', borderTopWidth: 1 },
  qrBox: { alignItems: 'center', gap: Sp[3], padding: Sp[5] },
  scanner: { flex: 1, justifyContent: 'center', padding: Sp[6], gap: Sp[6] },
  camera: { width: '100%', aspectRatio: 1 },
});
