import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "雪夜圣诞树",
  description: "看星尘在雪地上聚成一棵圣诞树，切换实景与流光，点亮灯串，360° 旋转欣赏。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
