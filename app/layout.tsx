import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "雪夜圣诞树",
  description: "看星尘在雪地上聚成一棵圣诞树，切换实景、极光流光、冰晶与萤火，点亮灯串，360° 沉浸环视。",
};

export const viewport: Viewport = {
  themeColor: "#141d26",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
