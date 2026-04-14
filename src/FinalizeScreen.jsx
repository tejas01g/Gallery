import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  TextInput,
  Animated,
  Platform,
  Easing,
  ActivityIndicator,
  Alert,
} from 'react-native';
import storage from '@react-native-firebase/storage';
import firestore from '@react-native-firebase/firestore';

// ─────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────

/**
 * Normalise a local image URI so putFile() works on both platforms.
 * Android : needs "file://" prefix
 * iOS     : works with or without it, but be consistent
 */
const normaliseUri = (uri = '') => {
  if (!uri) return uri;
  if (Platform.OS === 'android') {
    return uri.startsWith('file://') ? uri : `file://${uri}`;
  }
  // iOS – strip double prefix just in case
  return uri.startsWith('file://') ? uri : `file://${uri}`;
};

/**
 * Upload a local file URI to Firebase Storage and return the public download URL.
 * @param {string} uri   - local file URI from camera / image picker
 * @param {(pct: number) => void} onProgress  - called with 0‒100
 */
const uploadImageToStorage = async (uri, onProgress) => {
  if (!uri) throw new Error('No image URI provided');

  const cleanUri = normaliseUri(uri);
  const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
  const filename = `gallery/image_${Date.now()}.${ext}`;

  console.log('[Upload] Starting →', filename);
  console.log('[Upload] Clean URI →', cleanUri);

  const reference = storage().ref(filename);
  const task = reference.putFile(cleanUri);

  // Track progress (does NOT conflict with await task)
  task.on('state_changed', (snapshot) => {
    const pct = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
    console.log(`[Upload] Progress: ${pct.toFixed(1)}%`);
    onProgress?.(Math.round(pct));
  });

  // Await completion — this is the single source of truth for errors
  await task;

  const downloadURL = await reference.getDownloadURL();
  console.log('[Upload] ✅ Done →', downloadURL);
  return downloadURL;
};

// ─────────────────────────────────────────
// CameraViewfinder
// ─────────────────────────────────────────

const CameraViewfinder = ({ uploading, progress }) => {
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.97)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Spinning arc
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: uploading ? 1200 : 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();

    // Pulse
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.02,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.97,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // Glow when uploading
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [uploading]);

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.9],
  });

  return (
    <View style={styles.cameraBox}>
      <View style={styles.cameraInner}>
        {/* Outer animated arc */}
        <Animated.View
          style={[
            styles.ringOuter,
            { transform: [{ rotate: rotation }, { scale: scaleAnim }] },
          ]}>
          <View style={[styles.ringArc, uploading && styles.ringArcActive]} />
        </Animated.View>

        {/* Static ring */}
        <View style={styles.ringStatic} />

        {/* Center: spinner or dot */}
        {uploading ? (
          <View style={styles.centerUploading}>
            <ActivityIndicator size="small" color="#3898A7" />
            <Animated.Text style={[styles.progressText, { opacity: glowOpacity }]}>
              {progress}%
            </Animated.Text>
          </View>
        ) : (
          <View style={styles.centerDot} />
        )}

        {/* Upload status label */}
        {uploading && (
          <Text style={styles.uploadingLabel}>Uploading to gallery…</Text>
        )}
      </View>
    </View>
  );
};

// ─────────────────────────────────────────
// TabItem
// ─────────────────────────────────────────

const TabItem = ({ icon, label, active }) => (
  <TouchableOpacity style={styles.tabItem} activeOpacity={0.7}>
    <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{icon}</Text>
    <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
  </TouchableOpacity>
);

// ─────────────────────────────────────────
// FinalizeScreen
// ─────────────────────────────────────────

const FinalizeScreen = ({ navigation, route }) => {
  const { image, srcType = 'camera' } = route?.params ?? {};

  const [refName, setRefName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  // Entrance animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // ── Button press feedback ──
  const handlePressIn = () => {
    Animated.spring(btnScale, { toValue: 0.97, speed: 40, useNativeDriver: true }).start();
  };
  const handlePressOut = () => {
    Animated.spring(btnScale, { toValue: 1, speed: 20, useNativeDriver: true }).start();
  };

  // ── Submit ──
  const handleSubmit = useCallback(async () => {
    // Validation
    if (!image?.uri) {
      Alert.alert('No Image', 'Please go back and capture or select an image.');
      return;
    }
    if (!refName.trim()) {
      Alert.alert('Missing Name', 'Please enter a reference name before submitting.');
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      // 1. Upload image → get public URL
      const imageUrl = await uploadImageToStorage(image.uri, (pct) => {
        setProgress(pct);
      });

      // 2. Save metadata to Firestore with srcType field
      const docData = {
        name: refName.trim(),
        image: imageUrl,
        createdAt: firestore.FieldValue.serverTimestamp(),
        srcType: srcType, // This will be 'camera' or 'gallery'
      };
      
      await firestore().collection('gallery').add(docData);

      console.log('[Submit] ✅ Saved to Firestore with srcType:', srcType);

      Alert.alert(
        'Success 🎉',
        `Your ${srcType === 'camera' ? 'captured' : 'selected'} image has been saved to the gallery.`,
        [{ text: 'Great!', onPress: () => navigation?.goBack() }],
      );
    } catch (error) {
      console.error('[Submit] ❌ Error:', error?.code ?? error?.message ?? error);

      // Friendly messages per error code
      let message = 'Something went wrong. Please try again.';
      if (error?.code === 'storage/unauthorized') {
        message = 'Upload permission denied. Check your Firebase Storage rules.';
      } else if (error?.code === 'storage/canceled') {
        message = 'Upload was cancelled.';
      } else if (error?.code === 'storage/unknown') {
        message = 'Unknown storage error. Check your internet connection.';
      } else if (error?.message) {
        message = error.message;
      }

      Alert.alert('Upload Failed', message);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }, [image, refName, srcType, navigation]);

  // ── Discard ──
  const handleDiscard = useCallback(() => {
    if (uploading) return; // prevent accidental back during upload
    navigation?.goBack();
  }, [uploading, navigation]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F0F2F5" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.menuBtn} activeOpacity={0.7}>
          <View style={styles.menuLine} />
          <View style={[styles.menuLine, { width: 14 }]} />
          <View style={styles.menuLine} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Digital Curator</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* ── Content ── */}
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}>

        {/* Hero */}
        <View style={styles.heroSection}>
          <Text style={styles.heroHeading}>Finalize Capture</Text>
          <Text style={styles.heroSubtext}>
            Add a reference name to organize your collection.
          </Text>
          {/* Source Type Indicator */}
          <View style={styles.srcTypeBadge}>
            <Text style={styles.srcTypeText}>
              {srcType === 'camera' ? '📸 Camera Image' : '🖼️ Gallery Image'}
            </Text>
          </View>
        </View>

        {/* Viewfinder */}
        <CameraViewfinder uploading={uploading} progress={progress} />

        {/* Reference Name */}
        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>REFERENCE NAME</Text>
          <TextInput
            style={[styles.textInput, uploading && styles.textInputDisabled]}
            placeholder="e.g. Blue Macaw Discovery"
            placeholderTextColor="#B0B8C4"
            value={refName}
            onChangeText={setRefName}
            autoCapitalize="words"
            returnKeyType="done"
            editable={!uploading}
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          activeOpacity={1}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handleSubmit}
          disabled={uploading}>
          <Animated.View
            style={[
              styles.submitBtn,
              uploading && styles.submitBtnDisabled,
              { transform: [{ scale: btnScale }] },
            ]}>
            {uploading ? (
              <View style={styles.submitBtnInner}>
                <ActivityIndicator size="small" color="#fff" style={{ marginRight: 10 }} />
                <Text style={styles.submitBtnText}>Uploading {progress}%…</Text>
              </View>
            ) : (
              <Text style={styles.submitBtnText}>Submit to Gallery →</Text>
            )}
          </Animated.View>
        </TouchableOpacity>

        {/* Progress bar */}
        {uploading && (
          <View style={styles.progressBarBg}>
            <Animated.View style={[styles.progressBarFill, { width: `${progress}%` }]} />
          </View>
        )}

        {/* Discard */}
        {!uploading && (
          <TouchableOpacity
            style={styles.discardBtn}
            activeOpacity={0.6}
            onPress={handleDiscard}>
            <Text style={styles.discardText}>Discard and retake</Text>
          </TouchableOpacity>
        )}
      </Animated.View>

      {/* ── Bottom Tab Bar ── */}
      <View style={styles.tabBar}>
        <TabItem icon="📷" label="Upload" active={true} />
        <TabItem icon="⊞" label="Gallery" active={false} />
      </View>
    </SafeAreaView>
  );
};

// ─────────────────────────────────────────
// Styles
// ─────────────────────────────────────────

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F0F2F5',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  menuBtn: { padding: 4 },
  menuLine: {
    width: 20,
    height: 2,
    backgroundColor: '#1A1A2E',
    borderRadius: 2,
    marginVertical: 2,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A2E',
    letterSpacing: 0.2,
  },

  // Content
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },

  // Hero
  heroSection: { marginBottom: 24 },
  heroHeading: {
    fontSize: 32,
    fontWeight: '800',
    color: '#1A1A2E',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  heroSubtext: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 22,
  },
  srcTypeBadge: {
    marginTop: 12,
    alignSelf: 'flex-start',
    backgroundColor: '#E8F0FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  srcTypeText: {
    fontSize: 12,
    color: '#2C7A88',
    fontWeight: '600',
  },

  // Camera Viewfinder
  cameraBox: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    backgroundColor: '#111318',
    overflow: 'hidden',
    marginBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  cameraInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuter: {
    width: 120,
    height: 120,
    borderRadius: 60,
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringArc: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: '#3898A7',
    borderRightColor: 'rgba(56,152,167,0.3)',
  },
  ringArcActive: {
    borderTopColor: '#56D0E3',
    borderRightColor: 'rgba(86,208,227,0.4)',
    borderBottomColor: 'rgba(86,208,227,0.1)',
  },
  ringStatic: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    position: 'absolute',
  },
  centerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3898A7',
    opacity: 0.8,
  },
  centerUploading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressText: {
    color: '#3898A7',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  uploadingLabel: {
    position: 'absolute',
    bottom: 18,
    color: 'rgba(255,255,255,0.4)',
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.5,
  },

  // Input
  inputSection: { marginBottom: 20 },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9CA3AF',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
    color: '#1A1A2E',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  textInputDisabled: {
    opacity: 0.5,
  },

  // Submit Button
  submitBtn: {
    backgroundColor: '#2C7A88',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#2C7A88',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  submitBtnDisabled: {
    backgroundColor: '#3898A7',
    shadowOpacity: 0.15,
    elevation: 2,
  },
  submitBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // Progress Bar
  progressBarBg: {
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#3898A7',
    borderRadius: 2,
  },

  // Discard
  discardBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  discardText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '500',
  },

  // Tab Bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAECF0',
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 20 : 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabIcon: {
    fontSize: 20,
    color: '#C4C9D4',
  },
  tabIconActive: { color: '#3898A7' },
  tabLabel: {
    fontSize: 11,
    color: '#C4C9D4',
    fontWeight: '500',
  },
  tabLabelActive: {
    color: '#3898A7',
    fontWeight: '700',
  },
});

export default FinalizeScreen;