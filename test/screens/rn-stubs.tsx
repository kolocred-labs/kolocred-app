import React from "react";

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };

export function View({ children, accessibilityLabel }: AnyProps) {
  return React.createElement("div", { "data-rn": "View", "aria-label": accessibilityLabel }, children);
}

export function SafeAreaView({ children }: AnyProps) {
  return React.createElement("div", { "data-rn": "SafeAreaView" }, children);
}

export function ScrollView({ children }: AnyProps) {
  return React.createElement("div", { "data-rn": "ScrollView" }, children);
}

export function Text({ children, accessibilityRole }: AnyProps) {
  return React.createElement("span", { "data-rn": "Text", role: accessibilityRole }, children);
}

export function Pressable({
  children,
  onPress,
  disabled,
  accessibilityLabel,
}: AnyProps & { onPress?: () => void; disabled?: boolean; accessibilityLabel?: string }) {
  return React.createElement(
    "button",
    {
      "data-rn": "Pressable",
      "aria-label": accessibilityLabel,
      disabled: Boolean(disabled),
      onClick: () => {
        if (!disabled && onPress) onPress();
      },
    },
    children,
  );
}

export function TextInput({
  value,
  onChangeText,
  accessibilityLabel,
  placeholder,
}: AnyProps & { value?: string; onChangeText?: (text: string) => void; accessibilityLabel?: string; placeholder?: string }) {
  return React.createElement("input", {
    "data-rn": "TextInput",
    "aria-label": accessibilityLabel,
    placeholder,
    value: value ?? "",
    onChange: (event: { target?: { value?: string } }) => onChangeText?.(event.target?.value ?? ""),
  });
}

export function ActivityIndicator() {
  return React.createElement("span", { "data-rn": "ActivityIndicator", role: "progressbar" }, "Loading");
}

export function Svg({ children }: AnyProps) {
  return React.createElement("div", { "data-rn": "Svg" }, children);
}

export function Path() {
  return React.createElement("span", { "data-rn": "Path" });
}

export function Rect() {
  return React.createElement("span", { "data-rn": "Rect" });
}

export function Circle() {
  return React.createElement("span", { "data-rn": "Circle" });
}

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
};

export const Platform = {
  OS: "ios",
  select: <T,>(options: { ios?: T; android?: T; web?: T; default?: T }): T | undefined =>
    options.ios ?? options.default,
};

export const BackHandler = {
  addEventListener: () => ({ remove: () => undefined }),
};

export const AppState = {
  currentState: "active",
  addEventListener: () => ({ remove: () => undefined }),
};

export function useColorScheme(): "light" {
  return "light";
}

export function useWindowDimensions(): { width: number; height: number } {
  return { width: 390, height: 844 };
}

export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 1;
export async function getItemAsync(): Promise<string | null> {
  return null;
}
export async function setItemAsync(): Promise<void> {
  return undefined;
}
export async function deleteItemAsync(): Promise<void> {
  return undefined;
}

const memoryAsyncStorage = new Map<string, string>();
const AsyncStorage = {
  getItem: async (key: string) => memoryAsyncStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    memoryAsyncStorage.set(key, value);
  },
  removeItem: async (key: string) => {
    memoryAsyncStorage.delete(key);
  },
};

export default AsyncStorage;
