import React, { useEffect, useState } from 'react';
import { Image, LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import { COLORS } from '../constants/theme';

// How the owner positioned the photo. Stored as FRACTIONS of the frame (not
// pixels) so it looks identical on every screen size:
//   mode 'fit'  = whole photo visible (no crop), 'fill' = photo covers frame
//   zoom        = extra multiplier on top of the fit/fill size
//   x, y        = offset from centre, as a fraction of frame width / height
export interface BannerAdjust {
  mode: 'fit' | 'fill';
  zoom: number;
  x: number;
  y: number;
}

export const DEFAULT_ADJUST: BannerAdjust = { mode: 'fill', zoom: 1, x: 0, y: 0 };

/** Size at which the photo is drawn before zoom: contain (fit) or cover (fill). */
export const baseSize = (frameW: number, frameH: number, imgW: number, imgH: number, mode: 'fit' | 'fill') => {
  const k = mode === 'fit' ? Math.min(frameW / imgW, frameH / imgH) : Math.max(frameW / imgW, frameH / imgH);
  return { width: imgW * k, height: imgH * k };
};

/** Hook: natural pixel size of a remote/local image (null until known). */
export const useImageSize = (uri?: string | null) => {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    setSize(null);
    if (!uri) return;
    let alive = true;
    Image.getSize(uri, (w, h) => { if (alive && w && h) setSize({ w, h }); }, () => {});
    return () => { alive = false; };
  }, [uri]);
  return size;
};

/**
 * Draws a tournament photo inside whatever frame the parent gives it. With no
 * saved adjustment it behaves exactly as before (cover), so tournaments
 * created before this feature are unchanged.
 */
export default function TournamentBanner({ uri, adjust, style }: { uri: string; adjust?: BannerAdjust | null; style?: StyleProp<ViewStyle> }) {
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null);
  const size = useImageSize(adjust ? uri : null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setFrame((f) => (f && f.w === width && f.h === height ? f : { w: width, h: height }));
  };

  if (!adjust) {
    return (
      <View style={[{ overflow: 'hidden' }, style]}>
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
    );
  }

  const b = frame && size ? baseSize(frame.w, frame.h, size.w, size.h, adjust.mode) : null;
  return (
    <View onLayout={onLayout} style={[{ overflow: 'hidden', backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' }, style]}>
      {b && frame ? (
        <Image
          source={{ uri }}
          style={{
            width: b.width,
            height: b.height,
            transform: [{ translateX: adjust.x * frame.w }, { translateY: adjust.y * frame.h }, { scale: adjust.zoom }],
          }}
        />
      ) : null}
    </View>
  );
}
