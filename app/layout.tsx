import type { Metadata } from "next"
import { Manrope, Unbounded } from "next/font/google"
import "./globals.css"

const display = Unbounded({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600"] })
const sans = Manrope({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-sans", weight: ["400", "500", "600", "700"] })

export const metadata: Metadata = {
  title: "Redial",
  description: "Rehearse the call before you make it.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  )
}
