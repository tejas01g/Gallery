import { View, Text } from 'react-native'
import React from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import DropImage from './src/DropImage'
import FinalizeScreen from './src/FinalizeScreen'
import GalleryScreen from './src/GalleryScreen'

const Stack = createNativeStackNavigator()

const App = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="DropImage" component={DropImage} />
        <Stack.Screen name="FinalizeScreen" component={FinalizeScreen} />
        <Stack.Screen name="GalleryScreen" component={GalleryScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  )
}

export default App