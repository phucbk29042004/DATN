import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// Chiều cao bàn phím đang mở (0 khi đóng).
// Dùng thay KeyboardAvoidingView vì Android (Expo SDK 58, tràn viền) không tự co màn hình khi bàn phím hiện.
export default function useKeyboardHeight() {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => setHeight(e?.endCoordinates?.height || 0));
    const hideSub = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}
