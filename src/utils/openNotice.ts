import { Alert } from 'react-native';
import database from '@react-native-firebase/database';
import { noticeTarget, ScorerNotice } from './scorerNotice';

/** Opens whatever a notice points at, checking the assignment still stands. */
export const openNotice = async (n: ScorerNotice, uid: string, navigate: (screen: string, params: object) => void) => {
  try {
    const match = n.matchId ? (await database().ref(`matches/${n.matchId}`).once('value')).val() : null;
    const target = noticeTarget(n, match, uid.replace('phone_', ''));
    if (target) navigate(target.screen, target.params);
    else Alert.alert('Not available', 'You are no longer the scorer for this match.');
  } catch {
    Alert.alert('Could not open', 'Please check your internet and try again.');
  }
};
