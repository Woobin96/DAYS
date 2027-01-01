import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import * as metrics from "../src/navigation/metrics.ts";
import { dark, light } from "../src/theme/tokens.ts";

const titles = ["Home", "Calendar", "D-Day", "To-Do", "MY"];
const routes = ["index", "calendar", "dday", "task", "my"].map(name => ({ name, key: name }));
const descriptors = Object.fromEntries(routes.map(({ key }, i) => [key, { options: { title: titles[i] } }]));
const source = readFileSync(new URL("../src/navigation/FloatingTabs.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

// Exercise the shared tab bar's actual JSX and callbacks without a native renderer.
function load(OS, colors, pulse) {
  const deps = {
    react: { useEffect() {} },
    "react/jsx-runtime": jsx,
    "react-native": { Platform: { OS }, View: "View", Text: "Text", Pressable: "Pressable", StyleSheet: {} },
    "expo-blur": { BlurView: "Blur" },
    "expo-router/react-navigation": {
      PlatformPressable: "PlatformPressable",
      useLinkBuilder: () => ({ buildHref: name => "/" + name }),
    },
    "react-native-reanimated": {
      __esModule: true,
      default: { View: "AnimatedView" },
      useSharedValue: value => ({ value }),
      useAnimatedStyle: f => f(),
    },
    "@/features/account/Settings": { useSettings: () => ({ pulse }) },
    "@/theme": { useTheme: () => ({ colors }) },
    "@/theme/tokens": { dark },
    "./metrics": metrics,
    "./TabLayout": { useTabLayout: () => metrics.capsuleLayout(390, 1, { left: 0, right: 0, bottom: 0 }, false) },
  };
  const exports = {};
  new Function("require", "exports", outputText)(key => deps[key], exports);
  return exports.FloatingTabs;
}

for (const OS of ["android", "ios", "web"]) {
  for (const colors of [light, dark]) {
    test(`${OS} ${colors === dark ? "dark" : "light"} keeps all five tab targets clear and one liquid indicator`, () => {
      const calls = [];
      const FloatingTabs = load(OS, colors, () => calls.push("pulse"));
      for (let index = 0; index < routes.length; index++) {
        let blocked = false;
        const tree = FloatingTabs({
          state: { routes, index }, descriptors,
          emitter: { emit({ type, target }) {
            calls.push([type, target]);
            return { defaultPrevented: blocked };
          } },
          navigateToTab: key => calls.push(key),
        });
        const track = tree.props.children.find(child => child.props.role === "tablist");
        const [indicator, buttons] = track.props.children;
        assert.equal(indicator.type, "AnimatedView");
        assert.equal(track.props.children.length, 2);
        assert.equal(indicator.props.testID, "tab-indicator");
        assert.equal(indicator.props.pointerEvents, "none");
        assert.equal(buttons.length, 5);
        for (const [i, { type, props }] of buttons.entries()) {
          const key = routes[i].key;
          assert.equal(type, OS === "web" ? "PlatformPressable" : "Pressable");
          assert.equal(props.style.backgroundColor, "transparent");
          assert.equal(props.android_ripple, undefined);
          assert.equal(props.pressColor, undefined);
          assert.equal(props.pressOpacity, OS === "web" ? 1 : undefined);
          assert.equal(props.role, "tab");
          assert.equal(props.accessibilityState.selected, i === index);
          assert.equal(props.accessibilityLabel, titles[i]);
          assert.notEqual(props.focusable, false);
          if (OS === "web") {
            assert.equal(props.href, "/" + key);
            assert.equal(props.style.WebkitTapHighlightColor, "transparent");
            assert.equal(props.style.outlineStyle, undefined);
          }
          props.onLongPress();
          assert.deepEqual(calls.splice(0), [["tabLongPress", key]]);
          blocked = true;
          props.onPress();
          assert.deepEqual(calls.splice(0), [["tabPress", key]]);
          blocked = false;
          props.onPress();
          assert.deepEqual(calls.splice(0), [["tabPress", key], ...(i === index ? [] : [key, "pulse"])]);
        }
      }
    });
  }
}
