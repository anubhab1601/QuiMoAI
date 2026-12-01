import type { Metadata } from 'next';
import {
  Wix_Madefor_Display,
  Instrument_Sans,
  Spline_Sans_Mono,
} from 'next/font/google';
import './globals.css';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { ShortcutProvider } from '@/components/shortcut-provider';
import { FirebaseErrorBoundary } from '@/components/firebase-error-boundary';

const wixDisplay = Wix_Madefor_Display({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-wix-display',
  display: 'swap',
});

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument-sans',
  display: 'swap',
});

const splineMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['500'],
  variable: '--font-spline-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'QuiMo — Your Ideas. Your AI Models.',
  description:
    'Describe the tool you need in plain English. QuiMo generates a structured mini-model with custom inputs, validated execution, and a dedicated runtime.',
  icons: {
    icon: '/assets/aistudio/quimo_logo_0ec86f18.jpeg',
    apple: '/assets/aistudio/quimo_logo_0ec86f18.jpeg',
  },
  openGraph: {
    title: 'QuiMo — Your Ideas. Your AI Models.',
    description:
      'Describe the tool you need in plain English. QuiMo generates a structured mini-model with custom inputs, validated execution, and a dedicated runtime.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'QuiMo — Your Ideas. Your AI Models.',
    description:
      'Describe the tool you need in plain English. QuiMo generates a structured mini-model with custom inputs, validated execution, and a dedicated runtime.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${wixDisplay.variable} ${instrumentSans.variable} ${splineMono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-surface text-on-surface font-body antialiased min-h-screen">
        <FirebaseErrorBoundary>
          <WorkspaceProvider>
            <ShortcutProvider>{children}</ShortcutProvider>
          </WorkspaceProvider>
        </FirebaseErrorBoundary>
      </body>
    </html>
  );
}
