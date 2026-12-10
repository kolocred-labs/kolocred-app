import React from "react";

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };

export function Svg({ children, accessibilityLabel }: AnyProps) {
  return React.createElement("div", { "data-rn": "Svg", "aria-label": accessibilityLabel }, children);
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
export function Line() {
  return React.createElement("span", { "data-rn": "Line" });
}

export default Svg;
