import { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, T } from './ui';

const round = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' };
const White = ({ children, style }) => <T style={[{ color: '#fff' }, style]}>{children}</T>;

// Full-screen photos inside the app: swipe between them, pinch to zoom on iPhone.
export function Viewer({ items, start = 0, onClose, action }) {
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const [index, setIndex] = useState(start);
  const scroll = useRef(null);
  useEffect(() => { setIndex(start); }, [start, !items]); // not on every new list, or a re-render would jump back
  if (!items) return null;
  const go = (i) => { setIndex(i); scroll.current?.scrollTo({ x: i * width, animated: true }); };
  const item = items[index] || items[0];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }}
          onLayout={() => scroll.current?.scrollTo({ x: index * width, animated: false })}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
          {items.map((p, i) => (
            <ScrollView key={p.id || i} style={{ width, height }} maximumZoomScale={4} minimumZoomScale={1} centerContent contentContainerStyle={{ width, height }}>
              {/* Only the photo on screen and its neighbours load in full; the small copy shows meanwhile. */}
              {Math.abs(i - index) <= 1 && (
                <Image source={{ uri: p.url, cacheKey: p.key }} placeholder={p.thumb ? { uri: p.thumb, cacheKey: p.thumbKey } : null} placeholderContentFit="contain"
                  cachePolicy="disk" transition={200} accessibilityLabel={p.title || 'Photo'} style={{ width, height }} contentFit="contain" />
              )}
            </ScrollView>
          ))}
        </ScrollView>
        <View style={{ position: 'absolute', top: inset.top + 10, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Press accessibilityLabel="Close" onPress={onClose} style={round}><White style={{ fontSize: 22 }}>✕</White></Press>
          {items.length > 1 && <White>{index + 1} / {items.length}</White>}
          <View style={{ width: 44 }} />
        </View>
        {items.length > 1 && (
          <View style={{ position: 'absolute', top: height / 2 - 22, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
            {index > 0 ? <Press accessibilityLabel="Previous photo" onPress={() => go(index - 1)} style={round}><White style={{ fontSize: 26 }}>‹</White></Press> : <View />}
            {index < items.length - 1 ? <Press accessibilityLabel="Next photo" onPress={() => go(index + 1)} style={round}><White style={{ fontSize: 26 }}>›</White></Press> : <View />}
          </View>
        )}
        {(item.title || action) && (
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: inset.bottom + 16, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 16, padding: 14, gap: 4 }}>
            {!!item.title && <White style={{ fontWeight: '700', fontSize: 16 }}>{item.title}</White>}
            {!!item.sub && <White>{item.sub}</White>}
            {action && <Press onPress={() => action.onPress(item)} style={{ minHeight: 44, justifyContent: 'center' }}><T style={{ color: '#7CF2C4', fontWeight: '700' }}>{action.title}</T></Press>}
          </View>
        )}
      </View>
    </Modal>
  );
}
