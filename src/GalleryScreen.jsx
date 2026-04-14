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
const COL_GAP = 10;
const H_PAD = 14;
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
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[date.getMonth()]} ${date.getDate()}`;
};

const getCategoryLabel = (name = '') => {
  const n = name.toLowerCase();
  if (n.includes('mirror') || n.includes('lake') || n.includes('mist') || n.includes('mountain') || n.includes('cloud') || n.includes('forest') || n.includes('alpine') || n.includes('piercer')) return 'Nature Series';
  if (n.includes('abstract') || n.includes('flow') || n.includes('wave') || n.includes('prism') || n.includes('glass') || n.includes('azure')) return 'Abstracts';
  if (n.includes('urban') || n.includes('city') || n.includes('arch') || n.includes('curve')) return 'Architecture';
  return 'Collection';
};

// ─── Hamburger ───
const HamburgerIcon = () => (
  <View style={{ gap: 4, padding: 4 }}>
    <View style={{ width: 20, height: 2, backgroundColor: '#1A1F36', borderRadius: 2 }} />
    <View style={{ width: 14, height: 2, backgroundColor: '#1A1F36', borderRadius: 2 }} />
    <View style={{ width: 20, height: 2, backgroundColor: '#1A1F36', borderRadius: 2 }} />
  </View>
);

// ─── Avatar ───
const AvatarFallback = ({ letter = 'T' }) => (
  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#3898A7', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{letter}</Text>
  </View>
);

// ─── Gallery Card ───
const GalleryCard = ({ item, index, onPress, onLongPress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 350,
      delay: index * 55,
      useNativeDriver: true,
    }).start();
  }, []);

  const handlePressIn = () =>
    Animated.spring(scaleAnim, { toValue: 0.96, useNativeDriver: true, speed: 50 }).start();
  const handlePressOut = () =>
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 30 }).start();

  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => onPress(item)}
        onLongPress={() => onLongPress(item)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}>
        <View style={styles.card}>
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
          <View style={styles.cardInfo}>
            <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.cardMeta}>
              <Text style={styles.cardCategory}>{getCategoryLabel(item.name)}</Text>
              <Text style={styles.cardDot}> • </Text>
              <Text style={styles.cardDate}>{timeAgo(item.createdAt)}</Text>
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

// ─── Empty State ───
const EmptyState = ({ onUpload }) => (
  <View style={styles.emptyWrap}>
    <View style={styles.emptyIconWrap}>
      <Text style={{ fontSize: 40 }}>🖼</Text>
    </View>
    <Text style={styles.emptyTitle}>Your Gallery Awaits</Text>
    <Text style={styles.emptySubtitle}>Upload your first masterpiece to start curating your collection.</Text>
    <TouchableOpacity style={styles.emptyBtn} onPress={onUpload} activeOpacity={0.85}>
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
  const [selectedItem, setSelectedItem] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const searchAnim = useRef(new Animated.Value(0)).current;
  const headerFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(headerFade, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    const unsubscribe = firestore()
      .collection('gallery')
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        (snap) => {
          setImages(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        (err) => { console.error(err); setLoading(false); },
      );
    return () => unsubscribe();
  }, []);

  const toggleSearch = () => {
    setSearchActive((prev) => {
      Animated.timing(searchAnim, { toValue: prev ? 0 : 1, duration: 220, useNativeDriver: false }).start();
      if (prev) setSearchQuery('');
      return !prev;
    });
  };

  const filteredImages = images.filter((img) =>
    img.name?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const confirmDelete = (item) => {
    Alert.alert('Remove from Gallery', `Delete "${item.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteImage(item) },
    ]);
  };

  const deleteImage = async (item) => {
    setDeleting(true);
    try {
      if (item.storagePath) await storage().ref(item.storagePath).delete();
      await firestore().collection('gallery').doc(item.id).delete();
      if (selectedItem?.id === item.id) setSelectedItem(null);
    } catch (err) {
      Alert.alert('Delete Failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  const renderItem = useCallback(({ item, index }) => (
    <View style={[
      styles.cardWrapper,
      index % 2 === 0 ? { marginRight: COL_GAP / 2 } : { marginLeft: COL_GAP / 2 },
    ]}>
      <GalleryCard item={item} index={index} onPress={setSelectedItem} onLongPress={confirmDelete} />
    </View>
  ), []);

  const searchWidth = searchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, SCREEN_WIDTH - H_PAD * 2 - 90],
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#EEF1F5" />

      {/* ── Header — white bar ── */}
      <Animated.View style={[styles.header, { opacity: headerFade }]}>
        <View style={styles.headerLeft}>
          <HamburgerIcon />
          {!searchActive && (
            <Text style={styles.headerBrand}>Digital Curator</Text>
          )}
        </View>
        <View style={styles.headerRight}>
          <Animated.View style={[styles.searchInputWrap, { width: searchWidth, opacity: searchAnim }]}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search…"
              placeholderTextColor="#A0A8B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus={searchActive}
            />
          </Animated.View>
          <TouchableOpacity style={styles.headerIconBtn} onPress={toggleSearch} activeOpacity={0.7}>
            <Text style={{ fontSize: searchActive ? 16 : 17, color: '#4A5568' }}>
              {searchActive ? '✕' : '🔍'}
            </Text>
          </TouchableOpacity>
          <AvatarFallback letter="T" />
        </View>
      </Animated.View>

      {/* ── Page Title ── */}
      {!searchActive && (
        <View style={styles.titleSection}>
          <Text style={styles.titleEyebrow}>COLLECTION {new Date().getFullYear()}</Text>
          <Text style={styles.titleMain}>Your Gallery</Text>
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

      {/* ── Bottom Tab Bar — white ── */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.75}
          onPress={() => navigation.navigate('DropImage')}>
          <Text style={styles.tabIconInactive}>📷</Text>
          <Text style={styles.tabLabelInactive}>Upload</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} activeOpacity={0.75}>
          <Text style={styles.tabIconActive}>⊞</Text>
          <Text style={styles.tabLabelActive}>Gallery</Text>
        </TouchableOpacity>
      </View>

      {/* ── Detail Modal ── */}
      <Modal visible={!!selectedItem} transparent animationType="fade" onRequestClose={() => setSelectedItem(null)}>
        <View style={styles.detailOverlay}>
          <TouchableOpacity style={styles.detailClose} onPress={() => setSelectedItem(null)}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>✕</Text>
          </TouchableOpacity>
          {selectedItem && (
            <>
              <Image source={{ uri: selectedItem.url }} style={styles.detailImage} resizeMode="contain" />
              <View style={styles.detailInfo}>
                <Text style={styles.detailName}>{selectedItem.name}</Text>
                <Text style={styles.detailMeta}>{getCategoryLabel(selectedItem.name)}  ·  {timeAgo(selectedItem.createdAt)}</Text>
                <TouchableOpacity style={styles.detailDeleteBtn} onPress={() => { setSelectedItem(null); confirmDelete(selectedItem); }}>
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
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', marginTop: 12 }}>Removing…</Text>
        </View>
      )}
    </SafeAreaView>
  );
};

// ─────────────────────────────────────────
// Styles
// ─────────────────────────────────────────
const styles = StyleSheet.create({

  // Root — light blue-grey bg (matches screenshot bg)
  safe: { flex: 1, backgroundColor: '#EEF1F5' },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: H_PAD,
    paddingVertical: 11,
    shadowColor: '#A0AABF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headerBrand: { fontSize: 17, fontWeight: '700', color: '#2C7A88', letterSpacing: 0.1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInputWrap: { overflow: 'hidden', backgroundColor: '#F3F6FA', borderRadius: 8, paddingHorizontal: 10 },
  searchInput: { color: '#1A1F36', fontSize: 14, height: 34 },
  headerIconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },

  // ── Title Section ──
  titleSection: {
    paddingHorizontal: H_PAD,
    paddingTop: 16,
    paddingBottom: 12,
  },
  titleEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: '#3898A7',
    letterSpacing: 1.8,
    marginBottom: 4,
  },
  titleMain: {
    fontSize: 30,
    fontWeight: '800',
    color: '#1A1F36',
    letterSpacing: -0.5,
  },

  // ── Grid ──
  grid: { paddingHorizontal: H_PAD, paddingBottom: 100 },
  columnWrapper: { marginBottom: COL_GAP },

  // ── Card — white bg, matching screenshot ──
  cardWrapper: { width: CARD_WIDTH },
  card: {
    width: CARD_WIDTH,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#8A96A8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  cardImageWrap: { width: CARD_WIDTH, height: CARD_WIDTH * 1.05, backgroundColor: '#D8DFE8' },
  cardImage: { width: '100%', height: '100%' },
  cardImageSkeleton: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D8DFE8' },
  cardInfo: { paddingHorizontal: 10, paddingVertical: 8 },
  cardName: { fontSize: 13, fontWeight: '700', color: '#1A1F36', marginBottom: 3 },
  cardMeta: { fontSize: 10 },
  cardCategory: { color: '#3898A7', fontWeight: '600' },
  cardDot: { color: '#C4CAD4' },
  cardDate: { color: '#9CA3AF', fontWeight: '400' },

  // ── Loading ──
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#6B7280', fontSize: 14 },

  // ── Empty ──
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  emptyIconWrap: { width: 90, height: 90, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 20, shadowColor: '#8A96A8', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 10, elevation: 3 },
  emptyTitle: { fontSize: 22, fontWeight: '800', color: '#1A1F36', textAlign: 'center', marginBottom: 10 },
  emptySubtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  emptyBtn: { backgroundColor: '#2C7A88', paddingHorizontal: 36, paddingVertical: 14, borderRadius: 12 },
  emptyBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  // ── Bottom Tab Bar ──
  tabBar: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E9F0',
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 26 : 12,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3 },
  tabIconInactive: { fontSize: 22, color: '#9CA3AF' },
  tabIconActive: { fontSize: 22, color: '#3898A7' },
  tabLabelInactive: { fontSize: 10, color: '#9CA3AF', fontWeight: '500' },
  tabLabelActive: { fontSize: 10, color: '#3898A7', fontWeight: '700' },

  // ── Detail Modal ──
  detailOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  detailClose: { position: 'absolute', top: 52, right: 20, zIndex: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  detailImage: { width: SCREEN_WIDTH - 32, height: SCREEN_WIDTH - 32, borderRadius: 16 },
  detailInfo: { marginTop: 20, paddingHorizontal: 24, alignItems: 'center' },
  detailName: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', textAlign: 'center', marginBottom: 6 },
  detailMeta: { fontSize: 13, color: '#3898A7', fontWeight: '600', marginBottom: 24 },
  detailDeleteBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#EF4444' },
  detailDeleteText: { color: '#EF4444', fontSize: 14, fontWeight: '600' },

  // ── Deleting ──
  deletingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
});

export default GalleryScreen;