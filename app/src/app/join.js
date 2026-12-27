import { useEffect, useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../lib/ctx';
import * as store from '../lib/store';

// Opened by an invite link: remember the code, then carry on to the app.
// The router also lands here when the start page is not available, so always name the next screen.
export default function Join() {
  const { code } = useLocalSearchParams();
  const { session, welcomed } = useApp();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const clean = String(code || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 10);
    Promise.resolve(clean && store.set('invite', clean)).finally(() => setDone(true));
  }, []);
  return done ? <Redirect href={session ? '/' : welcomed ? '/login' : '/welcome'} /> : null;
}
