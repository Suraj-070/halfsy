import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { C } from './theme';
import { today } from './money';
import { Press, T, tap } from './ui';

export const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ne: ['जनवरी', 'फेब्रुअरी', 'मार्च', 'अप्रिल', 'मे', 'जुन', 'जुलाई', 'अगस्ट', 'सेप्टेम्बर', 'अक्टोबर', 'नोभेम्बर', 'डिसेम्बर'],
};
const WEEK = { en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], ne: ['सो', 'मं', 'बु', 'बि', 'शु', 'श', 'आ'] };
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

export const shiftDay = (date, by) => { const [y, m, d] = date.split('-').map(Number); return iso(y, m - 1, d + by); };
export const niceDate = (date, lang, t) => {
  if (date === today()) return t('today');
  if (date === shiftDay(today(), -1)) return t('yesterday');
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[lang][m - 1].slice(0, lang === 'en' ? 3 : undefined)}${y === Number(today().slice(0, 4)) ? '' : ` ${y}`}`;
};

export function Calendar({ value, onChange, lang }) {
  const [view, setView] = useState(() => value.split('-').slice(0, 2).map(Number)); // [year, month 1-12]
  const [y, m] = view;
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const move = (by) => { tap(); const d = new Date(Date.UTC(y, m - 1 + by, 1)); setView([d.getUTCFullYear(), d.getUTCMonth() + 1]); };
  const cell = { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' };
  const arrow = (by, label, sign) => (
    <Press accessibilityLabel={label} onPress={() => move(by)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 26 }}>{sign}</T></Press>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {arrow(-1, 'Previous month', '‹')}
        <T style={{ fontWeight: '700', fontSize: 16 }}>{MONTHS[lang][m - 1]} {y}</T>
        {arrow(1, 'Next month', '›')}
      </View>
      <Animated.View key={`${y}-${m}`} entering={FadeIn.duration(180)} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {WEEK[lang].map((w) => <View key={w} style={cell}><T muted>{w}</T></View>)}
        {Array.from({ length: first }, (_, i) => <View key={`b${i}`} style={cell} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = iso(y, m - 1, i + 1), on = date === value;
          return (
            <Press key={date} outer={{ width: cell.width }} accessibilityLabel={date} accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(date); }}
              style={{ height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.violet : 'transparent', borderWidth: date === today() && !on ? 1 : 0, borderColor: C.lilac }}>
                <T style={{ fontWeight: on ? '700' : '400', color: on ? '#fff' : C.text }}>{i + 1}</T>
              </View>
            </Press>
          );
        })}
      </Animated.View>
    </View>
  );
}
