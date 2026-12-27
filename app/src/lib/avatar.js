import { Image, View } from 'react-native';
import { C } from './theme';
import { T } from './ui';

export const Avatar = ({ name, uri, size = 40 }) => (uri
  ? <Image source={{ uri }} accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2 }} />
  : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.violet, alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontSize: size * 0.42, fontWeight: '700', color: '#fff' }}>{name?.[0]?.toUpperCase()}</T>
    </View>
  ));
