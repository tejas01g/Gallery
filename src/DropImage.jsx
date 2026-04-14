import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Animated,
  Platform,
  Alert,
  PermissionsAndroid,
  Image,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import storage from '@react-native-firebase/storage';
import firestore from '@react-native-firebase/firestore';

// ─── Bottom Tab Item ───
const TabItem = ({ icon, label, active, onPress }) => (
  <TouchableOpacity style={styles.tabItem} activeOpacity={0.7} onPress={onPress}>
    <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{icon}</Text>
    <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
  </TouchableOpacity>
);

// ─── Option Row ───
const OptionRow = ({ icon, title, subtitle, onPress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const handlePressIn = () =>
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, speed: 30 }).start();
  const handlePressOut = () =>
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 20 }).start();

  return (
    <TouchableOpacity activeOpacity={1} onPress={onPress} onPressIn={handlePressIn} onPressOut={handlePressOut}>
      <Animated.View style={[styles.optionRow, { transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.optionIconBox}>
          <Text style={styles.optionIconText}>{icon}</Text>
        </View>
        <View style={styles.optionTextBox}>
          <Text style={styles.optionTitle}>{title}</Text>
          <Text style={styles.optionSubtitle}>{subtitle}</Text>
        </View>
        <Text style={styles.optionChevron}>›</Text>
      </Animated.View>
    </TouchableOpacity>
  );
};

// ─── Picker Options ───
const GALLERY_OPTIONS = { mediaType: 'photo', quality: 1, includeBase64: false, selectionLimit: 1 };
const CAMERA_OPTIONS = { mediaType: 'photo', quality: 1, includeBase64: false, saveToPhotos: true, cameraType: 'back' };

// ─── Permissions ───
const requestCameraPermission = async () => {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
      title: 'Camera Permission',
      message: 'This app needs camera access to capture photos.',
      buttonNeutral: 'Ask Me Later',
      buttonNegative: 'Cancel',
      buttonPositive: 'OK',
    });
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (err) {
    console.warn('Camera permission error:', err);
    return false;
  }
};

const requestStoragePermission = async () => {
  if (Platform.OS !== 'android') return true;
  if (Platform.Version >= 33) return true;
  try {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE, {
      title: 'Storage Permission',
      message: 'This app needs storage access to select photos.',
      buttonNeutral: 'Ask Me Later',
      buttonNegative: 'Cancel',
      buttonPositive: 'OK',
    });
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (err) {
    console.warn('Storage permission error:', err);
    return false;
  }
};

// ─── Main Screen ───
const DropImage = ({ navigation }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null); // holds picked asset
  const [modalVisible, setModalVisible] = useState(false);  // reference name modal
  const [refName, setRefName] = useState('');               // user typed reference name
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const borderOpacity = useRef(new Animated.Value(0.5)).current;
  const previewAnim = useRef(new Animated.Value(0)).current;

  // ── Animate preview in ──
  const showPreview = (asset) => {
    setSelectedImage(asset);
    Animated.spring(previewAnim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
  };

  const clearPreview = () => {
    Animated.timing(previewAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setSelectedImage(null);
      setRefName('');
    });
  };

  // ── Handle image picker result ──
  // ── Handle image picker result ──
  const handleImageSelected = (response, sourceType) => {
    if (response.didCancel) return;
    if (response.errorCode) {
      const msgs = {
        camera_unavailable: 'Camera is not available on this device.',
        permission: 'Permission denied. Please allow access in Settings.',
        others: response.errorMessage || 'Something went wrong.',
      };
      Alert.alert('Error', msgs[response.errorCode] || msgs.others);
      return;
    }
    const asset = response.assets?.[0];
    if (asset) {
      // ✅ Add source type to the asset object
      asset.sourceType = sourceType; // 'camera' or 'gallery'
      showPreview(asset);
    }
  };

  // ── Open Gallery ──
// ── Open Gallery ──
const openGallery = async () => {
  const ok = await requestStoragePermission();
  if (!ok) { Alert.alert('Permission Denied', 'Storage permission is required.'); return; }
  launchImageLibrary(GALLERY_OPTIONS, (response) => handleImageSelected(response, 'gallery'));
};

// ── Open Camera ──
const openCamera = async () => {
  const ok = await requestCameraPermission();
  if (!ok) { Alert.alert('Permission Denied', 'Camera permission is required.'); return; }
  launchCamera(CAMERA_OPTIONS, (response) => handleImageSelected(response, 'camera'));
};

  // ── Upload to Firebase ──
  // ─── Upload to Firebase ───
  const handleUpload = async () => {
    if (!selectedImage) { Alert.alert('No Image', 'Please select an image first.'); return; }
    if (!refName.trim()) { Alert.alert('Missing Name', 'Please enter a reference name for this image.'); return; }

    setModalVisible(false);
    setUploading(true);
    setUploadProgress(0);

    try {
      const filename = `gallery/${Date.now()}_${selectedImage.fileName || 'photo.jpg'}`;
      const reference = storage().ref(filename);
      const task = reference.putFile(selectedImage.uri);

      task.on('state_changed', (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(Math.round(progress));
      });

      await task;
      const downloadURL = await reference.getDownloadURL();

      // ✅ FIX: Determine source type
      const srcType = selectedImage.sourceType || 'gallery'; // 'camera' or 'gallery'

      // Save metadata to Firestore - NOW INCLUDES srcType
      await firestore().collection('gallery').add({
        name: refName.trim(),
        url: downloadURL,
        storagePath: filename,
        fileName: selectedImage.fileName || 'photo.jpg',
        width: selectedImage.width,
        height: selectedImage.height,
        fileSize: selectedImage.fileSize,
        srcType: srcType,  // ✅ ADD THIS LINE - source type field
        createdAt: firestore.FieldValue.serverTimestamp(),
      });

      setUploading(false);
      Alert.alert('✅ Uploaded!', `"${refName.trim()}" has been added to your gallery.`, [
        {
          text: 'View Gallery',
          onPress: () => { clearPreview(); navigation.navigate('GalleryScreen'); },
        },
        { text: 'Upload Another', onPress: () => clearPreview() },
      ]);
    } catch (err) {
      setUploading(false);
      console.error('Upload failed:', err);
      Alert.alert('Upload Failed', err.message || 'Something went wrong. Please try again.');
    }
  };

  // ── Pulse animations ──
  const startPulse = () => {
    setIsDragging(true);
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.03, duration: 600, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(borderOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(borderOpacity, { toValue: 0.5, duration: 600, useNativeDriver: true }),
    ])).start();
  };

  const stopPulse = () => {
    setIsDragging(false);
    pulseAnim.stopAnimation();
    borderOpacity.stopAnimation();
    Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    Animated.timing(borderOpacity, { toValue: 0.5, duration: 200, useNativeDriver: true }).start();
  };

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
        <TouchableOpacity style={styles.avatarBtn} activeOpacity={0.8}>
          <View style={styles.avatar}><Text style={styles.avatarText}>T</Text></View>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* ── Hero ── */}
        <View style={styles.heroSection}>
          <Text style={styles.heroHeading}>
            Curate Your{'\n'}<Text style={styles.heroAccent}>Vision.</Text>
          </Text>
          <Text style={styles.heroSubtext}>
            Transform your digital captures into a high-end gallery exhibition. Start by uploading your latest masterpiece.
          </Text>
        </View>

        {/* ── Image Preview (shown after selection) ── */}
        {selectedImage && (
          <Animated.View style={[styles.previewCard, { opacity: previewAnim, transform: [{ scale: previewAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
            <Image source={{ uri: selectedImage.uri }} style={styles.previewImage} resizeMode="cover" />
            <View style={styles.previewInfo}>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewFileName} numberOfLines={1}>
                  {selectedImage.fileName || 'Selected Photo'}
                </Text>
                <Text style={styles.previewMeta}>
                  {selectedImage.width}×{selectedImage.height} · {selectedImage.fileSize ? `${(selectedImage.fileSize / 1024 / 1024).toFixed(1)} MB` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={clearPreview} style={styles.clearBtn}>
                <Text style={styles.clearBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            {/* Upload / Add to Gallery button */}
            <TouchableOpacity
              style={styles.addToGalleryBtn}
              activeOpacity={0.85}
              onPress={() => setModalVisible(true)}>
              <Text style={styles.addToGalleryText}>＋  Add to Gallery</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* ── Drop Zone (shown when no image selected) ── */}
        {!selectedImage && (
          <Animated.View style={[styles.dropZone, {
            transform: [{ scale: pulseAnim }],
            borderColor: borderOpacity.interpolate({ inputRange: [0.5, 1], outputRange: ['rgba(56,152,167,0.4)', 'rgba(56,152,167,1)'] }),
            backgroundColor: isDragging ? 'rgba(56,152,167,0.06)' : '#FFFFFF',
          }]}>
            <View style={styles.cloudIconContainer}>
              <View style={styles.cloudIconBg}>
                <Text style={styles.cloudIconGlyph}>⬆</Text>
              </View>
            </View>
            <Text style={styles.dropTitle}>Drop your media{'\n'}here</Text>
            <Text style={styles.dropSubtext}>Supports high-resolution{'\n'}RAW, JPEG, and TIFF{'\n'}formats up to 50MB.</Text>
            <TouchableOpacity style={styles.selectBtn} activeOpacity={0.85} onPressIn={startPulse} onPressOut={stopPulse} onPress={openGallery}>
              <Text style={styles.selectBtnText}>Select Files</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* ── Upload Progress ── */}
        {uploading && (
          <View style={styles.progressCard}>
            <ActivityIndicator color="#3898A7" size="small" />
            <Text style={styles.progressText}>Uploading… {uploadProgress}%</Text>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${uploadProgress}%` }]} />
            </View>
          </View>
        )}

        {/* ── Options ── */}
        {!selectedImage && (
          <View style={styles.optionsSection}>
            <OptionRow icon="📷" title="Open Camera" subtitle="Capture in 4K resolution" onPress={openCamera} />
            <OptionRow icon="▦" title="Browse Gallery" subtitle="Manage existing exhibitions" onPress={openGallery} />
          </View>
        )}

      </ScrollView>

      {/* ── Bottom Tab Bar ── */}
      <View style={styles.tabBar}>
        <TabItem icon="⬆" label="Upload" active={true} />
        <TabItem icon="⊞" label="Gallery" active={false} onPress={() => navigation.navigate('GalleryScreen')} />
      </View>

      {/* ── Reference Name Modal ── */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Name Your Work</Text>
            <Text style={styles.modalSubtitle}>Give this piece a reference name before adding it to your gallery.</Text>

            {/* Thumbnail */}
            {selectedImage && (
              <Image source={{ uri: selectedImage.uri }} style={styles.modalThumb} resizeMode="cover" />
            )}

            <TextInput
              style={styles.refInput}
              placeholder="e.g. Alpine Mirror, Azure Flow…"
              placeholderTextColor="#9CA3AF"
              value={refName}
              onChangeText={setRefName}
              autoFocus
              maxLength={60}
              returnKeyType="done"
              onSubmitEditing={handleUpload}
            />
            <Text style={styles.charCount}>{refName.length}/60</Text>

            <TouchableOpacity
              style={[styles.modalUploadBtn, !refName.trim() && styles.modalUploadBtnDisabled]}
              activeOpacity={0.85}
              onPress={handleUpload}
              disabled={!refName.trim()}>
              <Text style={styles.modalUploadText}>Upload to Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCancelBtn}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F0F2F5' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#F0F2F5' },
  menuBtn: { gap: 4, padding: 4 },
  menuLine: { width: 20, height: 2, backgroundColor: '#1A1A2E', borderRadius: 2, marginVertical: 2 },
  headerTitle: { fontSize: 15, fontWeight: '600', color: '#1A1A2E', letterSpacing: 0.2 },
  avatarBtn: {},
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#3898A7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  heroSection: { marginTop: 8, marginBottom: 24 },
  heroHeading: { fontSize: 38, fontWeight: '800', color: '#1A1A2E', lineHeight: 46, letterSpacing: -0.5, marginBottom: 12 },
  heroAccent: { color: '#3898A7' },
  heroSubtext: { fontSize: 14, color: '#6B7280', lineHeight: 22 },

  // ── Preview Card ──
  previewCard: { backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden', marginBottom: 16, shadowColor: '#3898A7', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 18, elevation: 5 },
  previewImage: { width: '100%', height: 240 },
  previewInfo: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  previewFileName: { fontSize: 14, fontWeight: '600', color: '#1A1A2E' },
  previewMeta: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  clearBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F0F2F5', alignItems: 'center', justifyContent: 'center' },
  clearBtnText: { fontSize: 13, color: '#6B7280', fontWeight: '700' },
  addToGalleryBtn: { marginHorizontal: 14, marginBottom: 14, backgroundColor: '#2C7A88', borderRadius: 12, paddingVertical: 14, alignItems: 'center', shadowColor: '#2C7A88', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
  addToGalleryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', letterSpacing: 0.4 },

  // ── Progress ──
  progressCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, marginBottom: 16, flexDirection: 'column', gap: 10, alignItems: 'center', elevation: 2 },
  progressText: { fontSize: 14, color: '#3898A7', fontWeight: '600' },
  progressBarBg: { width: '100%', height: 6, backgroundColor: '#E8F5F7', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: 6, backgroundColor: '#3898A7', borderRadius: 3 },

  // ── Drop Zone ──
  dropZone: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 20, paddingVertical: 36, paddingHorizontal: 24, alignItems: 'center', marginBottom: 16, shadowColor: '#3898A7', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 3 },
  cloudIconContainer: { marginBottom: 18 },
  cloudIconBg: { width: 72, height: 72, borderRadius: 20, backgroundColor: '#E8F5F7', alignItems: 'center', justifyContent: 'center' },
  cloudIconGlyph: { fontSize: 30, color: '#3898A7' },
  dropTitle: { fontSize: 20, fontWeight: '700', color: '#1A1A2E', textAlign: 'center', lineHeight: 28, marginBottom: 10 },
  dropSubtext: { fontSize: 13, color: '#9CA3AF', textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  selectBtn: { backgroundColor: '#2C7A88', paddingHorizontal: 40, paddingVertical: 14, borderRadius: 12, shadowColor: '#2C7A88', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
  selectBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },

  // ── Options ──
  optionsSection: { gap: 10 },
  optionRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  optionIconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F0F2F5', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  optionIconText: { fontSize: 20 },
  optionTextBox: { flex: 1 },
  optionTitle: { fontSize: 15, fontWeight: '600', color: '#1A1A2E', marginBottom: 2 },
  optionSubtitle: { fontSize: 12, color: '#9CA3AF' },
  optionChevron: { fontSize: 22, color: '#C4C9D4', marginLeft: 8 },

  // ── Tab Bar ──
  tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#EAECF0', paddingVertical: 10, paddingBottom: Platform.OS === 'ios' ? 20 : 10 },
  tabItem: { flex: 1, alignItems: 'center', gap: 4 },
  tabIcon: { fontSize: 22, color: '#C4C9D4' },
  tabIconActive: { color: '#3898A7' },
  tabLabel: { fontSize: 11, color: '#C4C9D4', fontWeight: '500' },
  tabLabelActive: { color: '#3898A7', fontWeight: '700' },

  // ── Modal ──
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 16, paddingBottom: Platform.OS === 'ios' ? 40 : 28 },
  modalHandle: { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#1A1A2E', marginBottom: 6 },
  modalSubtitle: { fontSize: 13, color: '#6B7280', marginBottom: 20, lineHeight: 20 },
  modalThumb: { width: '100%', height: 160, borderRadius: 14, marginBottom: 20 },
  refInput: { borderWidth: 1.5, borderColor: '#E5E7EB', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#1A1A2E', backgroundColor: '#F9FAFB', marginBottom: 4 },
  charCount: { fontSize: 11, color: '#C4C9D4', textAlign: 'right', marginBottom: 20 },
  modalUploadBtn: { backgroundColor: '#2C7A88', borderRadius: 14, paddingVertical: 16, alignItems: 'center', shadowColor: '#2C7A88', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6, marginBottom: 12 },
  modalUploadBtnDisabled: { backgroundColor: '#B0CDD1', shadowOpacity: 0, elevation: 0 },
  modalUploadText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
  modalCancelBtn: { alignItems: 'center', paddingVertical: 10 },
  modalCancelText: { fontSize: 14, color: '#9CA3AF', fontWeight: '500' },
});

export default DropImage;
