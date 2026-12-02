import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import SreMessengerModal from '../../components/SreMessengerModal';

export default function SreChatScreen({ route }) {
  const isFocused = useIsFocused();
  const initialPeer = route?.params?.peer || null;
  return <SreMessengerModal visible embedded isActive={isFocused} initialPeer={initialPeer} />;
}

