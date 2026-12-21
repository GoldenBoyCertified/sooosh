import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DesignSync } from "@/components/settings/design-sync";
import { ResumeSync } from "@/components/settings/resume-sync";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { geistMono, geistSans } from "./fonts";

export const metadata: Metadata = {
  title: "Sooosh",
  description: "Adapta tu CV a cada oferta de trabajo.",
  // iPhone: al añadirla a la pantalla de inicio se abre sin la barra de Safari, con su nombre y barra de estado oscura.
  appleWebApp: { capable: true, title: "Sooosh", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <ThemeProvider>
          {children}
          <DesignSync />
          <ResumeSync />
          <Toaster position="bottom-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
