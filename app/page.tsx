'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Zap,
  Sparkles,
  PenLine,
  GitBranch,
  PlayCircle,
  ArrowRight,
  ArrowUpRight,
  AlertCircle,
  X,
} from 'lucide-react';
import { HERO_TRY_PROMPTS, STITCH_ASSETS } from '@/lib/seed-models';
import { SafeImage } from '@/components/safe-image';
import { MotionFade } from '@/components/motion-fade';
import { useWorkspace } from '@/components/workspace-provider';
import { useRegisterShortcuts, useShortcuts } from '@/components/shortcut-provider';

export default function LandingPage() {
  const router = useRouter();
  const {
    user,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithGoogleRedirect,
  } = useWorkspace();
  const { modKeyLabel } = useShortcuts();
  const [prompt, setPrompt] = useState('');
  const isTopLevelWindow =
    typeof window !== 'undefined' && window.self === window.top;

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const scrollToSection = (sectionId: string) => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const requireAuthAndNavigate = async (targetPath: string) => {
    if (user) {
      router.push(targetPath);
      return;
    }
    const signedIn = await signInWithGoogle();
    if (signedIn) {
      router.push(targetPath);
    }
  };

  const handleGenerate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = prompt.trim();
    const targetPath = trimmed
      ? `/create?prompt=${encodeURIComponent(trimmed)}&autorun=1`
      : '/create';
    void requireAuthAndNavigate(targetPath);
  };

  useRegisterShortcuts({
    triggerLabel: user ? 'Generate Model' : 'Sign in & Generate Model',
    onTrigger: () => handleGenerate(),
  });

  const handleSignIn = async () => {
    const signedIn = await signInWithGoogle();
    if (signedIn) {
      router.push('/dashboard');
    }
  };

  return (
    <div className="bg-surface text-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Top Site Navigation — 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-surface-lowest/95 backdrop-blur border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 h-[72px] flex items-center justify-between gap-8">
          <Link
            href="/"
            onClick={() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <SafeImage
              src={STITCH_ASSETS.logo}
              alt="QuiMo"
              width={176}
              height={96}
              priority
              className="h-12 w-auto object-contain rounded-sm dark:bg-white dark:px-1.5 dark:py-0.5"
              fallbackLabel="QuiMo"
              fallbackClassName="h-12 px-3 rounded-sm text-lg"
            />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-8 text-sm font-semibold text-on-surface-variant"
          >
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              How QuiMo Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('examples')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Examples
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Architecture
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="hover:text-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <span>Open Workspace</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container disabled:opacity-70 transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <span>{authBusy ? 'Signing in...' : 'Sign in / Register'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {authError && (
          <div className="max-w-4xl mx-auto px-6 lg:px-8 pt-6">
            <div
              role="alert"
              className="rounded-md border border-error/40 bg-error-container/30 px-4 py-3 text-sm text-error flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-2">
                  <span>{authError}</span>
                  {isTopLevelWindow &&
                    !authError.includes('not authorized in Firebase') && (
                      <div>
                        <button
                          type="button"
                          onClick={() => void signInWithGoogleRedirect()}
                          disabled={authBusy}
                          className="inline-flex items-center px-3 py-1 rounded border border-error/40 bg-surface-lowest hover:bg-surface-low text-xs font-semibold text-on-surface transition-colors"
                        >
                          Try Redirect Sign-In Instead
                        </button>
                      </div>
                    )}
                </div>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss sign-in error"
                className="p-1 rounded hover:bg-error/10 text-error shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Hero Section */}
        <section className="py-16 px-6 lg:px-8">
          <MotionFade className="max-w-4xl mx-auto text-center flex flex-col items-center gap-6">
            <div className="inline-flex items-center gap-1.5 text-secondary text-xs font-semibold tracking-wide">
              <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Zero-Prompt AI Application Platform</span>
            </div>

            <h1 className="font-headline text-4xl sm:text-[52px] sm:leading-[58px] tracking-[-0.02em] font-bold text-on-surface text-balance max-w-3xl">
              Your Ideas. Your AI Models.
            </h1>

            <p className="text-base leading-relaxed text-on-surface-variant max-w-2xl text-pretty">
              Describe the tool you need in plain English. QuiMo’s Meta-AI
              Architect generates a structured mini-model with custom inputs,
              validated execution, and a dedicated runtime—ready to save and
              reuse anytime.
            </p>

            {/* Main Natural-Language Input Box */}
            <form
              onSubmit={handleGenerate}
              className="w-full max-w-3xl bg-surface-lowest border border-outline-variant rounded-lg p-4 shadow-sm flex flex-col gap-4 text-left"
            >
              <label htmlFor="hero-model-prompt" className="sr-only">
                Describe your AI mini-model
              </label>
              <textarea
                id="hero-model-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe what you want to build, e.g. 'I want a Class Timetable Planner that takes subjects, working days, and periods per day...'"
                className="w-full border-0 bg-transparent p-1 text-base text-on-surface placeholder:text-outline focus:ring-0 focus:outline-none resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-outline-variant">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-outline mr-1">
                    Try:
                  </span>
                  {HERO_TRY_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setPrompt(item.prompt);
                        document.getElementById('hero-model-prompt')?.focus();
                      }}
                      className="px-2.5 py-1 rounded bg-surface-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  aria-keyshortcuts="Meta+Enter Control+Enter"
                  className="inline-flex items-center justify-center gap-2 px-6 py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Generate Model</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] font-medium">
                    {modKeyLabel}↵
                  </kbd>
                </button>
              </div>
            </form>
          </MotionFade>
        </section>

        {/* How QuiMo Works */}
        <section
          id="how-it-works"
          className="py-16 px-6 lg:px-8 bg-surface-low border-y border-outline-variant"
        >
          <div className="max-w-7xl mx-auto flex flex-col gap-8">
            <div className="max-w-2xl flex flex-col gap-2">
              <h2 className="font-headline text-2xl sm:text-[34px] sm:leading-[42px] tracking-[-0.015em] font-bold text-on-surface text-balance">
                How QuiMo Works
              </h2>
              <p className="text-base text-on-surface-variant text-pretty">
                One continuous pipeline from plain-English intent to a reusable,
                structured mini-application.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-2.5">
                <PenLine
                  className="w-6 h-6 text-primary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-lg font-semibold text-on-surface">
                  01. Describe
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  State what your tool should do in natural language—no system
                  prompts or JSON syntax needed.
                </p>
              </article>

              <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-2.5">
                <GitBranch
                  className="w-6 h-6 text-primary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-lg font-semibold text-on-surface">
                  02. Generate &amp; Configure
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  QuiMo’s Meta-AI Architect builds a validated input schema and
                  output renderer you can inspect and customize.
                </p>
              </article>

              <article className="bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-2.5">
                <PlayCircle
                  className="w-6 h-6 text-primary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-lg font-semibold text-on-surface">
                  03. Execute, Save &amp; Reuse
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  Run your mini-model inside QuiMo’s dynamic runtime, inspect
                  structured or visual results, and relaunch anytime from your
                  library.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Example Generated Mini-Models */}
        <section id="examples" className="py-16 px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex flex-col gap-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl flex flex-col gap-2">
                <h2 className="font-headline text-2xl sm:text-[34px] sm:leading-[42px] tracking-[-0.015em] font-bold text-on-surface text-balance">
                  Example Generated Mini-Models
                </h2>
                <p className="text-base text-on-surface-variant">
                  Three distinct output runtimes generated from a single
                  sentence each.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void requireAuthAndNavigate('/create')}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline whitespace-nowrap shrink-0"
              >
                <span>Build your own</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {/* Card 1: Structured */}
              <article className="h-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-secondary">
                      Structured Output
                    </span>
                    <span className="font-mono text-outline">Education</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-lg font-semibold text-on-surface">
                      Class Timetable Planner
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      Collects subjects, working days, and periods per day to
                      output a conflict-free weekly schedule table.
                    </p>
                  </div>
                  <div className="bg-surface-low rounded p-3 border border-outline-variant font-mono text-xs text-on-surface-variant flex flex-col gap-1.5 tabular-nums">
                    <div className="flex justify-between">
                      <span>Mon 08:30</span>
                      <span className="text-on-surface">Mathematics</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Mon 09:30</span>
                      <span className="text-on-surface">Physics Lab</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tue 08:30</span>
                      <span className="text-on-surface">Computer Sci</span>
                    </div>
                  </div>
                </div>
                <footer className="pt-3 border-t border-outline-variant flex items-center justify-between">
                  <span className="font-mono text-xs text-outline tabular-nums">
                    3 input fields
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void requireAuthAndNavigate(
                        '/model/class-timetable-planner/run'
                      )
                    }
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    <span>Try Model</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </footer>
              </article>

              {/* Card 2: Text */}
              <article className="h-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-secondary">
                      Text Output
                    </span>
                    <span className="font-mono text-outline">Culinary</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-lg font-semibold text-on-surface">
                      Personal Chef
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      Takes available ingredients, dietary preferences, and meal
                      type to craft clear recipes and prep steps.
                    </p>
                  </div>
                  <div className="bg-surface-low rounded p-3 border border-outline-variant text-sm text-on-surface-variant leading-relaxed">
                    “Roasted Chickpea &amp; Lemon Herb Bowl — 25 min prep,
                    high-protein vegetarian dinner.”
                  </div>
                </div>
                <footer className="pt-3 border-t border-outline-variant flex items-center justify-between">
                  <span className="font-mono text-xs text-outline tabular-nums">
                    3 input fields
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void requireAuthAndNavigate('/model/personal-chef/run')
                    }
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    <span>Try Model</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </footer>
              </article>

              {/* Card 3: Image */}
              <article className="h-full bg-surface-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-secondary">
                      Image Output
                    </span>
                    <span className="font-mono text-outline">Design</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-lg font-semibold text-on-surface">
                      Poster Generator
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      Generates high-impact event posters from an event title,
                      visual theme, and curated color palette.
                    </p>
                  </div>
                  <div className="w-full h-36 rounded border border-outline-variant overflow-hidden bg-surface-low">
                    <SafeImage
                      src={STITCH_ASSETS.posterExample}
                      alt="Generated geometric event poster example"
                      width={480}
                      height={144}
                      className="w-full h-36 object-cover"
                      fallbackLabel="Swiss Geometric Poster Preview"
                      fallbackClassName="w-full h-36 text-xs"
                    />
                  </div>
                </div>
                <footer className="pt-3 border-t border-outline-variant flex items-center justify-between">
                  <span className="font-mono text-xs text-outline tabular-nums">
                    4 input fields
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void requireAuthAndNavigate('/model/poster-generator/run')
                    }
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    <span>Try Model</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </footer>
              </article>
            </div>
          </div>
        </section>

        {/* Benefits & Features */}
        <section
          id="features"
          className="py-16 px-6 lg:px-8 bg-surface-low border-t border-outline-variant"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline text-lg font-semibold text-on-surface">
                Validated JSON Architecture
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Every mini-model is stored as a structured schema—never brittle
                generated code—so forms and runtimes stay reliable.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline text-lg font-semibold text-on-surface">
                Adaptive Output Renderers
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Schedules render as tables, recipes as clean prose, and posters
                as high-resolution visual assets automatically.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline text-lg font-semibold text-on-surface">
                Personal Model Library
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Save, edit, duplicate, and relaunch your custom mini-models from
                a private workspace built for daily reuse.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-surface-lowest border-t border-outline-variant py-8 px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SafeImage
              src={STITCH_ASSETS.logo}
              alt="QuiMo"
              width={143}
              height={78}
              className="h-10 w-auto object-contain rounded-sm dark:bg-white dark:px-1.5 dark:py-0.5"
              fallbackLabel="QuiMo"
              fallbackClassName="h-10 px-2.5 rounded-sm text-sm"
            />
            <span className="text-sm text-on-surface-variant">
              AI Application Generation Platform
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs font-semibold text-on-surface-variant">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-on-surface"
            >
              Workflow
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('examples')}
              className="hover:text-on-surface"
            >
              Examples
            </button>
            {user ? (
              <Link href="/dashboard" className="hover:text-on-surface">
                Workspace
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="hover:text-on-surface"
              >
                Sign in / Register
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
