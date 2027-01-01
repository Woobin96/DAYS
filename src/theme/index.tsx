import { BrandMark } from "@/components/BrandMark";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type PropsWithChildren,
} from "react";
import { useColorScheme, View, Text } from "react-native";
import brand from "@/constants/brand.json";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import Feather from "@expo/vector-icons/Feather";
import { dark, light } from "./tokens";
import { parseMode, type Mode } from "@/storage/preferences";
import { StatusBar } from "expo-status-bar";
const key = "days.theme";
const Theme = createContext<{
  colors: typeof dark;
  mode: Mode;
  setMode: (v: Mode) => Promise<boolean>;
  fonts: boolean;
} | null>(null);
export function useTheme() {
  const theme = useContext(Theme);
  if (!theme) throw Error("ThemeProvider missing");
  return theme;
}
export function ThemeProvider({ children }: PropsWithChildren) {
  const revision = useRef(0);
  const queue = useRef(Promise.resolve());
  const saved = useRef<Mode | undefined>(undefined);
  const system = useColorScheme();
  const [mode, select] = useState<Mode>();
  const [fallback, setFallback] = useState(false);
  const [fonts, error] = useFonts({
    ...Feather.font,
    Regular: require("../../assets/Pretendard-Regular.otf"),
    Medium: require("../../assets/Pretendard-Medium.otf"),
    SemiBold: require("../../assets/Pretendard-SemiBold.otf"),
    Bold: require("../../assets/Pretendard-Bold.otf"),
  });
  useEffect(() => {
    let pending = true;
    const timeout = setTimeout(() => {
      pending = false;
      select((value) => value ?? "system");
      setFallback(true);
    }, 8000);
    AsyncStorage.getItem(key)
      .then((value) => pending && select(parseMode(value)))
      .catch(() => pending && select("system"));
    return () => {
      pending = false;
      clearTimeout(timeout);
    };
  }, []);
  if (!mode || (!fonts && !error && !fallback))
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: dark.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <BrandMark size={96} />
        <Text style={{ color: dark.text, fontSize: 32, fontWeight: "700" }}>
          {brand.name}
        </Text>
        <Text style={{ color: dark.muted, marginTop: 8 }}>{brand.slogan}</Text>
      </View>
    );
  const night = (mode === "system" ? system : mode) === "dark";
  const colors = night ? dark : light;
  async function setMode(value: Mode) {
    const request = ++revision.current;
    saved.current ??= mode;
    select(value);
    const write = queue.current.then(() => AsyncStorage.setItem(key, value));
    queue.current = write.catch(() => {});
    try {
      await write;
      saved.current = value;
      return revision.current === request;
    } catch (error) {
      if (revision.current !== request) return false;
      select(saved.current);
      throw error;
    }
  }
  return (
    <Theme.Provider value={{ mode, setMode, colors, fonts }}>
      <View
        style={{ flex: 1, backgroundColor: colors.background }}
      >
        <StatusBar style={night ? "light" : "dark"} />
        {children}
      </View>
    </Theme.Provider>
  );
}
