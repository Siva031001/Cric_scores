import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { subscribeToNotices, markNoticeRead } from '../utils/firebase';
import { openNotice } from '../utils/openNotice';

// While the app is open, pops up a new "you are the scorer" notice. Renders nothing.
export default function ScorerNoticeWatcher({ navigate }: { navigate: (screen: string, params: object) => void }) {
  const shown = useRef(new Set<string>());

  useEffect(() => {
    let stop = () => {};
    const auth = require('@react-native-firebase/auth').default;
    const unsubscribeAuth = auth().onAuthStateChanged((user: { uid: string } | null) => {
      stop();
      stop = () => {};
      if (!user?.uid.startsWith('phone_')) return;
      stop = subscribeToNotices(user.uid, (notices) => {
        const next = notices.find((n) => !n.read && !shown.current.has(n.id));
        if (!next) return;
        shown.current.add(next.id);
        const seen = () => markNoticeRead(user.uid, next.id).catch(() => {});
        Alert.alert("You're the scorer", next.title, [
          { text: 'Later', style: 'cancel', onPress: seen },
          { text: 'Open match', onPress: () => { seen(); openNotice(next, user.uid, navigate); } },
        ]);
      });
    });
    return () => { unsubscribeAuth(); stop(); };
  }, [navigate]);

  return null;
}
