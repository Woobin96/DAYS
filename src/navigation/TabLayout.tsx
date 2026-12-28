import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Keyboard, Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { capsuleLayout } from "./metrics";

const Layout = createContext<ReturnType<typeof capsuleLayout> | null>(null);

function useKeyboardVisible() {
  const [visible, set] = useState(
    () => Platform.OS !== "web" && Keyboard.isVisible(),
  );
  useEffect(() => {
    if (Platform.OS === "web") {
      const update = () =>
        set(
          !!document.activeElement?.matches(
            "input:not([type=checkbox],[type=radio],[type=button]),textarea,[contenteditable=true]",
          ),
        );
      // Wait for the next focus target when moving directly between fields.
      const blur = () => queueMicrotask(update);
      update();
      document.addEventListener("focusin", update);
      document.addEventListener("focusout", blur);
      return () => {
        document.removeEventListener("focusin", update);
        document.removeEventListener("focusout", blur);
      };
    }
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => set(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => set(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export function TabLayout({ children }: PropsWithChildren) {
  const { width, fontScale } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const hidden = useKeyboardVisible();
  return (
    <Layout.Provider value={capsuleLayout(width, fontScale, safe, hidden)}>
      {children}
    </Layout.Provider>
  );
}
export function useTabLayout() {
  return useContext(Layout);
}
export function useTabInset() {
  return useTabLayout()?.inset ?? 0;
}
