import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import SreMessengerModal from '../../components/SreMessengerModal';

export default function SreChatScreen({ route, navigation }) {
  const isFocused = useIsFocused();
  const initialPeer = route?.params?.peer || null;
  const taggedLog = route?.params?.taggedLog || null;
  return (
    <SreMessengerModal
      visible
      embedded
      isActive={isFocused}
      initialPeer={initialPeer}
      taggedLog={taggedLog}
      onClearTaggedLog={() => navigation?.setParams?.({ taggedLog: null })}
      onClearInitialPeer={() => navigation?.setParams?.({ peer: null })}
    />
  );
}

