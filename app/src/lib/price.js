import { View } from 'react-native';
import { useApp } from './ctx';
import { convert, fmt } from './money';
import { T } from './ui';

// [main line, small line] for an amount, following the "Show prices" setting.
export function money(amount, currency, home, rates, showAs) {
  const v = currency === home || showAs === 'posted' ? null : convert(amount, currency, home, rates);
  if (v === null) return [fmt(amount, currency), ''];
  return showAs === 'mine' ? [`≈ ${fmt(v, home)}`, fmt(amount, currency)] : [fmt(amount, currency), `≈ ${fmt(v, home)}`];
}

export function useMoney() {
  const { home, showAs } = useApp();
  return (amount, currency, rates) => money(amount, currency, home, rates, showAs);
}

export function Price({ amount, currency, rates, style }) {
  const [main, small] = useMoney()(amount, currency, rates);
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <T style={[{ fontWeight: '600' }, style]}>{main}</T>
      {!!small && <T muted>{small}</T>}
    </View>
  );
}
