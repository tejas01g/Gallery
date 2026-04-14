// ─── GalleryScreen.jsx ───
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
  Animated,
  Dimensions,
  Platform,
  Alert,
  Modal,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import firestore from '@react-native-firebase/firestore';
import storage from '@react-native-firebase/storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const COL_GAP = 12;
const H_PAD = 16;
const CARD_WIDTH = (SCREEN_WIDTH - H_PAD * 2 - COL_GAP) / 2;

// ─── Helpers ───
const timeAgo = (timestamp) => {
  if (!timestamp) return '';
  const now = Date.now();
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const diffMs = now - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
};

const getCategoryLabel = (name = '') => {
  const n = name.toLowerCase();
  if (n.includes('mirror') || n.includes('lake') || n.includes('mist') || n.includes('mountain') || n.includes('cloud') || n.includes('forest')) return 'Nature Series';
  if (n.includes('abstract') || n.includes('flow') || n.includes('wave') || n.includes('prism')) return 'Abstracts';
  if (n.includes('urban') || n.includes('city') || n.includes('arch') || n.includes('curve')) return 'Architecture';
  return 'Collection';
};

// ─── Gallery Card ───
const GalleryCard = ({ item, onPress, onLongPress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [imgLoaded, setImgLoaded] = useState(false);

  const handlePressIn = () =>
    Animated.spring(scaleAnim, { toValue: 0.95, useNativeDriver: true, speed: 40 }).start();
  const handlePressOut = () =>
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 30 }).start();

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}>
      <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }] }]}>
        {/* Image */}
        <View style={styles.cardImageWrap}>
          <Image
            source={{ uri: item.url }}
            style={styles.cardImage}
            resizeMode="cover"
            onLoad={() => setImgLoaded(true)}
          />
          {!imgLoaded && (
            <View style={styles.cardImageSkeleton}>
              <ActivityIndicator color="#3898A7" size="small" />
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.cardInfo}>
          <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.cardCategory}>{getCategoryLabel(item.name)}</Text>
          <Text style={styles.cardDate}>• {timeAgo(item.createdAt)}</Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

// ─── Empty State ───
const EmptyState = ({ onUpload }) => (
  <View style={styles.emptyWrap}>
    <View style={styles.emptyIconWrap}>
      <Text style={styles.emptyIcon}>🖼</Text>
    </View>
    <Text style={styles.emptyTitle}>Your Gallery Awaits</Text>
    <Text style={styles.emptySubtitle}>Upload your first masterpiece to start curating your collection.</Text>
    <TouchableOpacity style={styles.emptyBtn} onPress={onUpload}>
      <Text style={styles.emptyBtnText}>Upload Now</Text>
    </TouchableOpacity>
  </View>
);

// ─── Main Screen ───
const GalleryScreen = ({ navigation }) => {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null); // for detail modal
  const [deleting, setDeleting] = useState(false);

  const headerAnim = useRef(new Animated.Value(0)).current;
  const searchAnim = useRef(new Animated.Value(0)).current;

  // ── Animate header in on mount ──
  useEffect(() => {
    Animated.timing(headerAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  // ── Real-time Firestore listener ──
  useEffect(() => {
    const unsubscribe = firestore()
      .collection('gallery')
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        (snapshot) => {
          const docs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
          setImages(docs);
          setLoading(false);
        },
        (err) => {
          console.error('Firestore listener error:', err);
          setLoading(false);
        },
      );

    return () => unsubscribe(); // cleanup on unmount
  }, []);

  // ── Toggle search ──
  const toggleSearch = () => {
    setSearchActive((prev) => {
      Animated.timing(searchAnim, {
        toValue: prev ? 0 : 1,
        duration: 250,
        useNativeDriver: false,
      }).start();
      if (prev) setSearchQuery('');
      return !prev;
    });
  };

  // ── Filtered images ──
  const filteredImages = images.filter((img) =>
    img.name?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // ── Render grid item ──
  const renderItem = useCallback(({ item, index }) => (
    <View style={[styles.cardWrapper, index % 2 === 0 ? { marginRight: COL_GAP / 2 } : { marginLeft: COL_GAP / 2 }]}>
      <GalleryCard
        item={item}
        onPress={setSelectedItem}
        onLongPress={(it) => confirmDelete(it)}
      />
    </View>
  ), []);

  // ── Delete ──
  const confirmDelete = (item) => {
    Alert.alert(
      'Remove from Gallery',
      `Are you sure you want to delete "${item.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteImage(item) },
      ],
    );
  };

  const deleteImage = async (item) => {
    setDeleting(true);
    try {
      // Delete from Storage
      if (item.storagePath) {
        await storage().ref(item.storagePath).delete();
      }
      // Delete from Firestore
      await firestore().collection('gallery').doc(item.id).delete();
      if (selectedItem?.id === item.id) setSelectedItem(null);
    } catch (err) {
      Alert.alert('Delete Failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  const searchInputWidth = searchAnim.interpolate({ inputRange: [0, 1], outputRange: [0, SCREEN_WIDTH - H_PAD * 2 - 80] });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor="#0D1117" />

      {/* ── Header ── */}
      <Animated.View style={[styles.header, { opacity: headerAnim, transform: [{ translateY: headerAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>‹</Text>
          </TouchableOpacity>
          {!searchActive && (
            <View>
              <Text style={styles.headerEyebrow}>COLLECTION {new Date().getFullYear()}</Text>
              <Text style={styles.headerTitle}>Your Gallery</Text>
            </View>
          )}
        </View>

        <View style={styles.headerRight}>
          {/* Animated Search Input */}
          <Animated.View style={[styles.searchInputWrap, { width: searchInputWidth, opacity: searchAnim }]}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search…"
              placeholderTextColor="#6B7280"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus={searchActive}
            />
          </Animated.View>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleSearch}>
            <Text style={styles.iconBtnText}>{searchActive ? '✕' : '🔍'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatarBtn}>
            <View style={styles.avatar}><Text style={styles.avatarText}>T</Text></View>
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* ── Count Strip ── */}
      {!loading && images.length > 0 && (
        <View style={styles.countStrip}>
          <Text style={styles.countText}>
            {filteredImages.length} {filteredImages.length === 1 ? 'piece' : 'pieces'}
            {searchQuery ? ` for "${searchQuery}"` : ''}
          </Text>
          <Text style={styles.holdHint}>Hold to delete</Text>
        </View>
      )}

      {/* ── Content ── */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#3898A7" size="large" />
          <Text style={styles.loadingText}>Loading your collection…</Text>
        </View>
      ) : filteredImages.length === 0 ? (
        <EmptyState onUpload={() => navigation.navigate('DropImage')} />
      ) : (
        <FlatList
          data={filteredImages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          numColumns={2}
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.columnWrapper}
        />
      )}

      {/* ── Bottom Tab Bar ── */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('DropImage')}>
          <Text style={styles.tabIcon}>⬆</Text>
          <Text style={styles.tabLabel}>Upload</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem}>
          <Text style={[styles.tabIcon, styles.tabIconActive]}>⊞</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Gallery</Text>
        </TouchableOpacity>
      </View>

      {/* ── Image Detail Modal ── */}
      <Modal visible={!!selectedItem} transparent animationType="fade" onRequestClose={() => setSelectedItem(null)}>
        <View style={styles.detailOverlay}>
          <TouchableOpacity style={styles.detailClose} onPress={() => setSelectedItem(null)}>
            <Text style={styles.detailCloseText}>✕</Text>
          </TouchableOpacity>

          {selectedItem && (
            <>
              <Image
                source={{ uri: selectedItem.url }}
                style={styles.detailImage}
                resizeMode="contain"
              />
              <View style={styles.detailInfo}>
                <Text style={styles.detailName}>{selectedItem.name}</Text>
                <Text style={styles.detailMeta}>
                  {getCategoryLabel(selectedItem.name)}  ·  {timeAgo(selectedItem.createdAt)}
                </Text>
                {selectedItem.width && (
                  <Text style={styles.detailDimensions}>
                    {selectedItem.width} × {selectedItem.height}  ·  {selectedItem.fileSize ? `${(selectedItem.fileSize / 1024 / 1024).toFixed(1)} MB` : ''}
                  </Text>
                )}
                <TouchableOpacity
                  style={styles.detailDeleteBtn}
                  onPress={() => { setSelectedItem(null); confirmDelete(selectedItem); }}>
                  <Text style={styles.detailDeleteText}>🗑  Remove from Gallery</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </Modal>

      {/* ── Deleting Overlay ── */}
      {deleting && (
        <View style={styles.deletingOverlay}>
          <ActivityIndicator color="#fff" size="large" />
          <Text style={styles.deletingText}>Removing…</Text>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0D1117' },

  // ── Header ──
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: H_PAD, paddingVertical: 14 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { padding: 6 },
  backBtnText: { fontSize: 28, color: '#FFFFFF', fontWeight: '300', lineHeight: 32 },
  headerEyebrow: { fontSize: 10, color: '#3898A7', fontWeight: '700', letterSpacing: 1.5, marginBottom: 2 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  searchInputWrap: { overflow: 'hidden', backgroundColor: '#1C2333', borderRadius: 10, paddingHorizontal: 10 },
  searchInput: { color: '#FFFFFF', fontSize: 14, height: 36 },
  iconBtn: { padding: 6 },
  iconBtnText: { fontSize: 18 },
  avatarBtn: {},
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#3898A7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  // ── Count strip ──
  countStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: H_PAD, paddingBottom: 10 },
  countText: { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  holdHint: { fontSize: 11, color: '#374151', fontStyle: 'italic' },

  // ── Grid ──
  grid: { paddingHorizontal: H_PAD, paddingBottom: 100 },
  columnWrapper: { marginBottom: COL_GAP },

  // ── Card ──
  cardWrapper: { width: CARD_WIDTH },
  card: { width: CARD_WIDTH, borderRadius: 16, overflow: 'hidden', backgroundColor: '#161B27' },
  cardImageWrap: { width: CARD_WIDTH, height: CARD_WIDTH * 1.1, backgroundColor: '#1C2333' },
  cardImage: { width: '100%', height: '100%' },
  cardImageSkeleton: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C2333' },
  cardInfo: { padding: 10 },
  cardName: { fontSize: 13, fontWeight: '700', color: '#F9FAFB', lineHeight: 18, marginBottom: 3 },
  cardCategory: { fontSize: 10, color: '#3898A7', fontWeight: '600', letterSpacing: 0.5 },
  cardDate: { fontSize: 10, color: '#4B5563', marginTop: 1 },

  // ── Loading ──
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#6B7280', fontSize: 14 },

  // ── Empty ──
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  emptyIconWrap: { width: 90, height: 90, borderRadius: 24, backgroundColor: '#161B27', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyIcon: { fontSize: 40 },
  emptyTitle: { fontSize: 22, fontWeight: '800', color: '#F9FAFB', textAlign: 'center', marginBottom: 10 },
  emptySubtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  emptyBtn: { backgroundColor: '#2C7A88', paddingHorizontal: 36, paddingVertical: 14, borderRadius: 12 },
  emptyBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  // ── Tab Bar ──
  tabBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', backgroundColor: '#161B27', borderTopWidth: 1, borderTopColor: '#1C2333', paddingVertical: 10, paddingBottom: Platform.OS === 'ios' ? 24 : 10 },
  tabItem: { flex: 1, alignItems: 'center', gap: 4 },
  tabIcon: { fontSize: 22, color: '#374151' },
  tabIconActive: { color: '#3898A7' },
  tabLabel: { fontSize: 11, color: '#374151', fontWeight: '500' },
  tabLabelActive: { color: '#3898A7', fontWeight: '700' },

  // ── Detail Modal ──
  detailOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  detailClose: { position: 'absolute', top: 52, right: 20, zIndex: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  detailCloseText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  detailImage: { width: SCREEN_WIDTH - 32, height: SCREEN_WIDTH - 32, borderRadius: 16 },
  detailInfo: { marginTop: 20, paddingHorizontal: 24, alignItems: 'center' },
  detailName: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', textAlign: 'center', marginBottom: 6 },
  detailMeta: { fontSize: 13, color: '#3898A7', fontWeight: '600', marginBottom: 4 },
  detailDimensions: { fontSize: 12, color: '#6B7280', marginBottom: 24 },
  detailDeleteBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#EF4444' },
  detailDeleteText: { color: '#EF4444', fontSize: 14, fontWeight: '600' },

  // ── Deleting ──
  deletingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', gap: 12 },
  deletingText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});

export default GalleryScreen;