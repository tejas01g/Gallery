import React, { useRef, useEffect, useState } from 'react';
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
} from 'react-native';
import storage from '@react-native-firebase/storage';
import firestore from '@react-native-firebase/firestore';

// ─── Circular Camera Viewfinder ───
const CameraViewfinder = () => {
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    // Rotating arc animation
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();

    // Subtle pulse
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.02,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.98,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, []);

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.cameraBox}>
      {/* Dark background */}
      <View style={styles.cameraInner}>
        {/* Animated ring */}
        <Animated.View
          style={[
            styles.ringOuter,
            {
              transform: [{ rotate: rotation }, { scale: scaleAnim }],
            },
          ]}>
          <View style={styles.ringArc} />
        </Animated.View>

        {/* Static inner ring */}
        <View style={styles.ringStatic} />

        {/* Center dot */}
        <View style={styles.centerDot} />
      </View>
    </View>
  );
};

// ─── Tab Item ───
const TabItem = ({ icon, label, active }) => (
  <TouchableOpacity style={styles.tabItem} activeOpacity={0.7}>
    <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{icon}</Text>
    <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
  </TouchableOpacity>
);

// ─── Main Screen ───
const FinalizeScreen = ({ navigation, route }) => {
  const { image } = route.params;
  const [refName, setRefName] = useState('');
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

const uploadImage = async (uri) => {
  if (!uri) throw new Error("No image URI provided");

  try {
    // Generate unique filename
    const ext = uri.split('.').pop() || 'jpg';
    const filename = `image_${Date.now()}.${ext}`;
    
    const reference = storage().ref(`gallery/${filename}`);

    console.log("🔄 Starting upload →", filename, "URI:", uri);

    const task = reference.putFile(uri);

    // Listen to progress and errors (this is crucial!)
    task.on('state_changed', 
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        console.log(`Upload progress: ${progress.toFixed(1)}%`);
        // TODO: Later you can update a state like setProgress(progress)
      },
      (error) => {
        console.error("🚨 Upload Task Error:", error.code, error.message);
        throw error;
      },
      () => {
        console.log("✅ Upload completed successfully");
      }
    );

    // Wait for the task to finish
    await task;

    const downloadURL = await reference.getDownloadURL();
    console.log("✅ Download URL:", downloadURL);

    return downloadURL;

  } catch (error) {
    console.error("❌ Upload failed:", error.code || error.message, error);
    throw error;
  }
};

const handleSubmit = async () => {
  if (!image?.uri) {
    console.log("No image found");
    alert("No image to upload");
    return;
  }

  if (!refName.trim()) {
    alert("Please enter a reference name");
    return;
  }

  try {
    // Optional: disable button or show loading state here
    // setUploading(true);

    const imageUrl = await uploadImage(image.uri);

    await firestore().collection('gallery').add({
      name: refName.trim(),
      image: imageUrl,
      createdAt: firestore.FieldValue.serverTimestamp(), // better than new Date()
    });

    console.log("✅ Saved to Firestore successfully");
    alert("Image uploaded and saved successfully!");

    navigation.goBack();

  } catch (error) {
    console.error("Submit Error:", error.code || error.message);
    alert(`Upload failed: ${error.message || 'Unknown error'}`);
  } 
  // finally {
  //   setUploading(false);
  // }
};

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

  const handlePressIn = () => {
    Animated.spring(btnScale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 40,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(btnScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
    }).start();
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
        <View style={{ width: 36 }} />
      </View>

      {/* ── Content ── */}
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}>

        {/* Hero Text */}
        <View style={styles.heroSection}>
          <Text style={styles.heroHeading}>Finalize Capture</Text>
          <Text style={styles.heroSubtext}>
            Add a reference name to organize your collection.
          </Text>
        </View>

        {/* Camera Viewfinder */}
        <CameraViewfinder />

        {/* Reference Name Input */}
        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>REFERENCE NAME</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Blue Macaw Discovery"
            placeholderTextColor="#B0B8C4"
            value={refName}
            onChangeText={setRefName}
            autoCapitalize="words"
            returnKeyType="done"
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          activeOpacity={1}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
         onPress={handleSubmit}>
          <Animated.View style={[styles.submitBtn, { transform: [{ scale: btnScale }] }]}>
            <Text style={styles.submitBtnText}>Submit to Gallery →</Text>
          </Animated.View>
        </TouchableOpacity>

        {/* Discard */}
        <TouchableOpacity
          style={styles.discardBtn}
          activeOpacity={0.6}
          onPress={() => navigation?.goBack()}>
          <Text style={styles.discardText}>Discard and retake</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* ── Bottom Tab Bar ── */}
      <View style={styles.tabBar}>
        <TabItem icon="📷" label="Upload" active={true} />
        <TabItem icon="⊞" label="Gallery" active={false} />
      </View>
    </SafeAreaView>
  );
};

// ─── Styles ───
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
  menuBtn: {
    padding: 4,
  },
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
  heroSection: {
    marginBottom: 24,
  },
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

  // Camera Box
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

  // Input
  inputSection: {
    marginBottom: 20,
  },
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

  // Submit Button
  submitBtn: {
    backgroundColor: '#2C7A88',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#2C7A88',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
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
  tabIconActive: {
    color: '#3898A7',
  },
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