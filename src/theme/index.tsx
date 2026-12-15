import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { useColorScheme, Image, View } from "react-native";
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
  const [fonts, error] = useFonts({
    ...Feather.font,
    Regular: require("../../assets/Pretendard-Regular.otf"),
    Medium: require("../../assets/Pretendard-Medium.otf"),
    SemiBold: require("../../assets/Pretendard-SemiBold.otf"),
    Bold: require("../../assets/Pretendard-Bold.otf"),
  });
  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((value) => select(parseMode(value)))
      .catch(() => select("system"));
  }, []);
  if (!mode || (!fonts && !error))
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: dark.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Image
          source={require("../../assets/mark.png")}
          style={{ width: 160, height: 160 }}
        />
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
