import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import * as Linking from 'expo-linking';

// With a hosted web app set, the link works for anyone. Without it, it opens the app on this network.
export const inviteLink = (code) => (process.env.EXPO_PUBLIC_WEB_URL
  ? `${process.env.EXPO_PUBLIC_WEB_URL}/join?code=${code}`
  : Linking.createURL('join', { queryParams: { code } }));

export function QR({ text, size = 200 }) {
  const qr = qrcode(0, 'M');
  qr.addData(text); qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  // Always black on white, so cameras can read it in either theme.
  return (
    <View accessibilityLabel="QR code" style={{ alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`}><Rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><Path d={d} fill="#000" /></Svg>
    </View>
  );
}
