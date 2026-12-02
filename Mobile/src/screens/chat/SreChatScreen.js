import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import SreMessengerModal from '../../components/SreMessengerModal';

export default function SreChatScreen() {
  const isFocused = useIsFocused();
  return <SreMessengerModal visible embedded isActive={isFocused} />;
}

