import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Image, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { COLORS, RADIUS, SPACING, TYPE } from '../constants/theme';
import { BannerAdjust, DEFAULT_ADJUST, baseSize, useImageSize } from './TournamentBanner';

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 6;

interface Props {
  visible: boolean;
  uri: string | null;
  /** Height of the banner on the tournament screen — the frame copies its shape. */
  bannerHeight: number;
  initial?: BannerAdjust | null;
  onCancel: () => void;
  onSave: (adjust: BannerAdjust) => void;
}

// Lets the organiser drag, pinch-zoom and fit/fill the photo inside a frame
// that has the SAME shape as the real banner, so what they see is what the
// tournament screen will show. The photo itself is never altered — only the
// position numbers are saved.
export default function ImageAdjustModal({ visible, uri, bannerHeight, initial, onCancel, onSave }: Props) {
  const { width: screenW } = useWindowDimensions();
  const frameW = screenW - SPACING.lg * 2;
  // Same width:height ratio as the real banner (full screen width x bannerHeight).
  const frameH = Math.round((frameW * bannerHeight) / screenW);
  const size = useImageSize(visible ? uri : null);

  const [mode, setMode] = useState<'fit' | 'fill'>('fill');
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const zoom = useSharedValue(1);

  useEffect(() => {
    if (!visible) return;
    const a = initial ?? DEFAULT_ADJUST;
    setMode(a.mode);
    tx.value = a.x * frameW;
    ty.value = a.y * frameH;
    zoom.value = a.zoom;
  }, [visible, initial, frameW, frameH]);

  const reset = (m: 'fit' | 'fill') => { setMode(m); tx.value = 0; ty.value = 0; zoom.value = 1; };
  const nudgeZoom = (f: number) => { zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom.value * f)); };

  const pan = Gesture.Pan().onChange((e) => { tx.value += e.changeX; ty.value += e.changeY; });
  const pinch = Gesture.Pinch().onChange((e) => {
    zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom.value * e.scaleChange));
  });
  const gesture = Gesture.Simultaneous(pan, pinch);

  const imgStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }],
  }));

  const b = size ? baseSize(frameW, frameH, size.w, size.h, mode) : null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel} supportedOrientations={['portrait', 'landscape']}>
      <GestureHandlerRootView style={s.root}>
        <Text style={s.title}>Adjust Tournament Photo</Text>
        <Text style={s.hint}>Drag to move. Pinch to zoom. This frame shows how the photo will look on the tournament screen.</Text>

        <GestureDetector gesture={gesture}>
          <View style={[s.frame, { width: frameW, height: frameH }]}>
            {uri && b ? <Animated.Image source={{ uri }} style={[{ width: b.width, height: b.height }, imgStyle]} /> : null}
          </View>
        </GestureDetector>

        <View style={s.row}>
          <TouchableOpacity style={[s.chip, mode === 'fit' && s.chipOn]} onPress={() => reset('fit')}>
            <Text style={[s.chipTxt, mode === 'fit' && s.chipTxtOn]}>Fit (show all)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.chip, mode === 'fill' && s.chipOn]} onPress={() => reset('fill')}>
            <Text style={[s.chipTxt, mode === 'fill' && s.chipTxtOn]}>Fill (cover)</Text>
          </TouchableOpacity>
        </View>
        <View style={s.row}>
          <TouchableOpacity style={s.chip} onPress={() => nudgeZoom(1 / 1.15)}><Text style={s.chipTxt}>−  Zoom out</Text></TouchableOpacity>
          <TouchableOpacity style={s.chip} onPress={() => nudgeZoom(1.15)}><Text style={s.chipTxt}>+  Zoom in</Text></TouchableOpacity>
          <TouchableOpacity style={s.chip} onPress={() => reset(mode)}><Text style={s.chipTxt}>Reset</Text></TouchableOpacity>
        </View>

        <View style={s.actions}>
          <TouchableOpacity style={s.cancel} onPress={onCancel}><Text style={s.cancelTxt}>Cancel</Text></TouchableOpacity>
          <TouchableOpacity style={s.save} onPress={() => onSave({ mode, zoom: zoom.value, x: tx.value / frameW, y: ty.value / frameH })}>
            <Text style={s.saveTxt}>Save</Text>
          </TouchableOpacity>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background, padding: SPACING.lg, justifyContent: 'center', alignItems: 'center' },
  title: { ...TYPE.h1, color: COLORS.text, marginBottom: SPACING.xs },
  hint: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginBottom: SPACING.lg },
  frame: { overflow: 'hidden', backgroundColor: COLORS.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACING.sm, marginTop: SPACING.md },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.round, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipTxt: { ...TYPE.body, fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  chipTxtOn: { color: COLORS.onPrimary, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xl, width: '100%' },
  cancel: { flex: 1, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.border },
  cancelTxt: { ...TYPE.button, fontSize: 14, color: COLORS.text },
  save: { flex: 1, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: COLORS.primary },
  saveTxt: { ...TYPE.button, fontSize: 14, color: COLORS.onPrimary },
});
