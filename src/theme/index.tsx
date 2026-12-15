import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { useColorScheme, Image, View, Text } from "react-native";
import brand from "@/constants/brand.json";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import * as Splash from "expo-splash-screen";
import Feather from "@expo/vector-icons/Feather";
import { dark, light } from "./tokens";
import { parseMode, type Mode } from "@/storage/preferences";
import { StatusBar } from "expo-status-bar";
void Splash.preventAutoHideAsync().catch(() => {});
const key = "days.theme";
const Theme = createContext<{
  colors: typeof dark;
  mode: Mode;
  setMode: (v: Mode) => void;
  fonts: boolean;
} | null>(null);
export function useTheme() {
  const theme = useContext(Theme);
  if (!theme) throw Error("ThemeProvider missing");
  return theme;
}
export function ThemeProvider({ children }: PropsWithChildren) {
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
        onLayout={() => Splash.hide()}
        style={{
          flex: 1,
          backgroundColor: dark.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Image
          source={require("../../assets/mark.png")}
          style={{ width: 96, height: 96 }}
        />
        <Text style={{ color: dark.text, fontSize: 32, fontWeight: "700" }}>
          {brand.name}
        </Text>
        <Text style={{ color: dark.muted, marginTop: 8 }}>{brand.slogan}</Text>
      </View>
    );
  const night = (mode === "system" ? system : mode) === "dark";
  const colors = night ? dark : light;
  function setMode(value: Mode) {
    select(value);
    AsyncStorage.setItem(key, value).catch(() =>
      console.warn("테마 저장 실패"),
    );
  }
  return (
    <Theme.Provider value={{ mode, setMode, colors, fonts }}>
      <View
        style={{ flex: 1, backgroundColor: colors.background }}
        onLayout={() => Splash.hide()}
      >
        <StatusBar style={night ? "light" : "dark"} />
        {children}
      </View>
    </Theme.Provider>
  );
}
