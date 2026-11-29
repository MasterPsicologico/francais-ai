import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Français AI — Traductor y aprendizaje", description: "Traduce, escucha y aprende francés con inteligencia artificial." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="es"><body>{children}</body></html>; }
