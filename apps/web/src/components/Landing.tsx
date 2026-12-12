import Link from "next/link";
import { Icon, type IconName } from "./ui";
import { RevealObserver, ScrollHeader } from "./LandingMotion";

/** Public home page for signed-out visitors. Server-rendered; works in light and dark mode. */

const REPO = "https://github.com/RohitSignIn/docchat-virallens";

export function Landing() {
  return (
    <div className="min-h-full bg-stone-100 text-stone-900">
      <Nav />
      <main>
        <Hero />
        <Formats />
        <Features />
        <HowItWorks />
        <Privacy />
        <FinalCta />
      </main>
      <Footer />
      <RevealObserver />
    </div>
  );
}

// ------------------------------------------------------------------ pieces

/** Props that make an element fade up as it scrolls into view, optionally after a delay. */
function reveal(delayMs = 0) {
  return {
    "data-reveal": "",
    style: { ["--reveal-delay" as string]: `${delayMs}ms` },
  } as const;
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="DocChat home">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
        <Icon name="sparkle" className="h-4 w-4" />
      </span>
      <span className="text-[17px] font-semibold tracking-tight">DocChat</span>
    </Link>
  );
}

const primaryBtn =
  "group inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-px hover:bg-indigo-700 hover:shadow-md hover:shadow-indigo-500/25 active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200";
const secondaryBtn =
  "group inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-surface font-semibold text-stone-800 shadow-sm transition duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] hover:border-stone-300 hover:bg-stone-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100";

function Nav() {
  const links = [
    ["Features", "#features"],
    ["How it works", "#how"],
    ["Privacy", "#privacy"],
  ];
  return (
    <ScrollHeader>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Sections">
          {links.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900"
            >
              {label}
            </a>
          ))}
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900"
          >
            <Icon name="github" className="h-4 w-4" /> GitHub
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-xl px-3 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-200/60 hover:text-stone-900 sm:border sm:border-stone-200 sm:bg-surface sm:px-4 sm:shadow-sm sm:hover:bg-stone-50"
          >
            Log in
          </Link>
          <Link href="/signup" className={`${primaryBtn} h-10 px-4 text-sm`}>
            Sign up
          </Link>
        </div>
      </div>
    </ScrollHeader>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-[-10%] h-[560px] w-[760px] animate-float rounded-full bg-indigo-200/50 blur-3xl [animation-duration:12s]"
      />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-16 pt-12 [&>*]:min-w-0 sm:px-6 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pb-24">
        <div>
          <Link
            href="/signup"
            className="group inline-flex animate-fade-up items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 sm:text-sm"
          >
            <span className="rounded-full bg-indigo-600 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
              New
            </span>
            Google sign-in and dark mode
            <Icon name="chevron" className="h-3.5 w-3.5 -rotate-90 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <h1 className="mt-6 animate-fade-up text-4xl [animation-delay:80ms] font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            Ask your documents.
            <br />
            <span className="animate-gradient bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 bg-[length:200%_auto] bg-clip-text text-transparent">
              Get answers you can check.
            </span>
          </h1>
          <p className="mt-6 max-w-xl animate-fade-up text-lg leading-8 text-stone-500 [animation-delay:160ms]">
            Upload PDFs, Word files and notes. DocChat answers only from what&apos;s
            inside them, cites the exact passage for every claim, and tells you
            when the answer isn&apos;t there.
          </p>
          <div className="mt-8 flex animate-fade-up flex-col gap-3 [animation-delay:240ms] sm:flex-row">
            <Link href="/signup" className={`${primaryBtn} h-12 px-6 text-base`}>
              Get started free
              <Icon name="arrowUp" className="h-4 w-4 rotate-90 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <a href="#how" className={`${secondaryBtn} h-12 px-6 text-base`}>
              See how it works
            </a>
          </div>
          <p className="mt-4 animate-fade-up text-sm text-stone-400 [animation-delay:320ms]">
            Sign up with email or Google. Your documents stay private to you.
          </p>
        </div>
        <AppPreview />
      </div>
    </section>
  );
}

/** A coded picture of a real answer: question, cited answer, and the passage it came from. */
function AppPreview() {
  return (
    <div className="relative animate-fade-up [animation-delay:200ms]" aria-label="Example: a cited answer in DocChat" role="img">
     <div className="animate-float">
      <div className="absolute -inset-3 rounded-[28px] bg-gradient-to-br from-indigo-500/25 via-violet-500/10 to-transparent blur-xl sm:-inset-5" />
      <div className="relative overflow-hidden rounded-3xl border border-stone-200 bg-surface shadow-[0_30px_80px_-20px_rgba(49,46,129,0.35)]">
        <div className="flex items-center gap-2 border-b border-stone-100 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
          <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
          <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
          <span className="ml-3 truncate text-xs font-medium text-stone-500">
            Q3 revenue · Searching 2 documents
          </span>
        </div>
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex animate-fade-up justify-end [animation-delay:600ms]">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-stone-900 px-4 py-2.5 text-sm text-white dark:bg-stone-200 dark:text-stone-900">
              What was total revenue in Q3, and how did it compare to Q2?
            </div>
          </div>
          <div className="flex animate-fade-up gap-3 [animation-delay:1100ms]">
            <span className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white sm:flex">
              <Icon name="sparkle" className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1 rounded-2xl border border-stone-200 bg-surface p-4 text-sm leading-6 text-stone-800">
              Total revenue for Q3 was <strong>$4.82 million</strong>, up 11.4% from
              Q2&apos;s $4.33 million <Chip n={1} delay={1500} /> <Chip n={2} delay={1600} />. The West region
              led growth for the third quarter in a row <Chip n={1} delay={1700} />.
              <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                Sources · 2
              </div>
              <div className="mt-2 animate-fade-up overflow-hidden rounded-xl border border-indigo-300 bg-stone-50 ring-2 ring-indigo-100 [animation-delay:1900ms]">
                <div className="flex items-start gap-2.5 px-3 py-2.5">
                  <Chip n={1} solid />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-stone-900">
                      Northwind Q3 Sales Report.pdf
                      <span className="font-normal text-stone-500"> · v2 · p. 1</span>
                    </div>
                    <div className="text-xs text-stone-500">Executive summary</div>
                  </div>
                </div>
                <div className="border-t border-stone-200 bg-surface px-3 py-2.5 font-mono text-[11.5px] leading-5 text-stone-600">
                  Prepared by the Finance team, 6 October.{" "}
                  <mark
                    className="sweep rounded bg-transparent px-0.5 text-stone-900"
                    style={{ ["--sweep-delay" as string]: "2.5s" }}
                  >
                    Total Q3 revenue was $4.82 million, up 11.4% from Q2 ($4.33 million).
                  </mark>{" "}
                  The West region was the strongest performer…
                </div>
              </div>
              <div className="mt-2 flex animate-fade-up items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 [animation-delay:2100ms]">
                <Chip n={2} solid />
                <span className="truncate font-medium text-stone-900">
                  Northwind Q3 Sales Report.pdf
                  <span className="font-normal text-stone-500"> · v2 · p. 1 · Table 1</span>
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-surface px-4 py-3 text-sm text-stone-400">
            Ask a follow-up…
            <span className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Icon name="arrowUp" className="h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
     </div>
    </div>
  );
}

function Chip({ n, solid = false, delay }: { n: number; solid?: boolean; delay?: number }) {
  return (
    <span
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
      className={`${delay ? "animate-pop " : ""}inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-md px-1 align-[1px] text-[11px] font-semibold ${
        solid
          ? "mt-0.5 shrink-0 bg-indigo-600 text-white"
          : "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200"
      }`}
    >
      {n}
    </span>
  );
}

const FORMATS: { badge: string; label: string; detail: string; tone: string; icon?: IconName }[] = [
  { badge: "PDF", label: "PDF", detail: "Reports and papers", tone: "bg-red-50 text-red-500 ring-red-200 dark:text-red-300" },
  { badge: "DOC", label: "Word", detail: ".docx documents", tone: "bg-blue-50 text-blue-500 ring-blue-200 dark:text-blue-300" },
  { badge: "TXT", label: "Plain text", detail: "Notes and exports", tone: "bg-stone-200 text-stone-600 ring-stone-300 dark:text-stone-800" },
  { badge: "MD", label: "Markdown", detail: "Docs and READMEs", tone: "bg-indigo-50 text-indigo-500 ring-indigo-200 dark:text-indigo-800" },
  { badge: "", label: "Tables", detail: "Columns stay aligned", tone: "bg-green-50 text-green-600 ring-green-200", icon: "table" },
  { badge: "IMG", label: "Images", detail: "Charts and scans read", tone: "bg-amber-50 text-amber-600 ring-amber-200 dark:text-amber-300" },
];

function Formats() {
  return (
    <section className="border-y border-stone-200 bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-stone-400 md:text-left">
          Works with
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-2.5">
          {FORMATS.map((f, i) => (
            <li
              key={f.label}
              {...reveal(i * 70)}
              className="group flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 transition-colors duration-200 hover:border-stone-300 hover:bg-surface"
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tracking-wide ring-1 ring-inset transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 ${f.tone}`}
              >
                {f.icon ? <Icon name={f.icon} className="h-5 w-5" /> : f.badge}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-stone-900">{f.label}</span>
                <span className="block text-xs leading-4 text-stone-500">{f.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "target",
    title: "Every answer cites its source",
    body: "Numbered citations link each claim to the exact passage, with the supporting sentence highlighted. One click opens it in the document.",
  },
  {
    icon: "search",
    title: "Says “not found” instead of guessing",
    body: "If your documents don't contain the answer, DocChat tells you so and shows the closest passages it did find, so you can check for yourself.",
  },
  {
    icon: "history",
    title: "Always the latest version",
    body: "Upload a new version and answers switch to it. The old text is removed, so an outdated figure can't come back.",
  },
  {
    icon: "table",
    title: "Reads real-world PDFs",
    body: "Tables keep their columns and two-column pages read in the right order, so numbers stay attached to their labels.",
  },
  {
    icon: "chat",
    title: "Conversations that stay on topic",
    body: "Keep separate chats, ask follow-ups naturally, and limit any question to just the documents you pick.",
  },
  {
    icon: "trash",
    title: "Delete means gone",
    body: "Deleting a document removes its text, its search index and every chat answer that quoted it. Original files are never stored.",
  },
];

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center" {...reveal()}>
      <p className="text-sm font-semibold text-indigo-600">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      <p className="mt-4 text-base leading-7 text-stone-500 sm:text-lg">{body}</p>
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <SectionHead
          eyebrow="Features"
          title="Built for answers you can trust"
          body="A wrong answer is worse than no answer. Everything in DocChat is designed so you can see where an answer came from, or know that it isn't there."
        />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div key={f.title} {...reveal((i % 3) * 90)}>
              <div className="group relative h-full overflow-hidden rounded-2xl border border-stone-200 bg-surface p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-500/10">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-indigo-200/40 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
                />
                <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100 transition duration-300 group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600">
                  <Icon name={f.icon} className="h-5 w-5" />
                </span>
                <h3 className="relative mt-4 text-base font-semibold text-stone-900">{f.title}</h3>
                <p className="relative mt-2 text-sm leading-6 text-stone-500">{f.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps: { title: string; body: string; snippet: React.ReactNode }[] = [
    {
      title: "Upload",
      body: "Drop in a PDF, Word file, text or Markdown. Charts and scans inside are read too. It's ready in seconds, with a short overview.",
      snippet: <UploadSnippet />,
    },
    {
      title: "Ask",
      body: "Ask in plain language, across all your documents or only the ones you pick.",
      snippet: <AskSnippet />,
    },
    {
      title: "Check the source",
      body: "Every claim is numbered. Open it to see the exact passage, page and version.",
      snippet: <CheckSnippet />,
    },
  ];
  return (
    <section id="how" className="scroll-mt-20 border-y border-stone-200 bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <SectionHead
          eyebrow="How it works"
          title="From file to cited answer in a minute"
          body="No setup and nothing to configure. Sign up, add a document and ask."
        />
        <ol className="relative mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
          {/* the line joining the three numbers (desktop) */}
          <div
            aria-hidden
            data-reveal="line"
            className="absolute left-[calc(16.67%+20px)] right-[calc(16.67%+20px)] top-5 hidden h-px bg-gradient-to-r from-indigo-300 via-violet-300 to-indigo-300 md:block"
          />
          {steps.map((s, i) => (
            <li
              key={s.title}
              {...reveal(200 + i * 220)}
              className="group relative flex flex-col items-center text-center"
            >
              <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-[0_0_0_6px_var(--color-surface)] transition-transform duration-300 group-hover:scale-110">
                {i + 1}
              </span>
              <h3 className="mt-5 text-lg font-semibold text-stone-900">{s.title}</h3>
              <p className="mt-2 max-w-xs text-sm leading-6 text-stone-500">{s.body}</p>
              <div className="mt-6 flex w-full max-w-sm flex-1 flex-col justify-center rounded-2xl border border-stone-200 bg-stone-50 p-4 text-left shadow-sm transition duration-300 group-hover:-translate-y-1 group-hover:shadow-lg">
                {s.snippet}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function UploadSnippet() {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-surface px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[10px] font-bold text-red-500 ring-1 ring-inset ring-red-200 dark:text-red-300">
          PDF
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-stone-900">Q3 Sales Report.pdf</span>
          <span className="block text-xs text-stone-500">3 pages · 9 KB</span>
        </span>
        <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700 ring-1 ring-inset ring-green-200">
          Ready
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-surface px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[10px] font-bold text-blue-500 ring-1 ring-inset ring-blue-200 dark:text-blue-300">
          DOC
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-stone-900">Vendor Agreement.docx</span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-stone-200">
            <span className="block h-full w-2/3 animate-progress rounded-full bg-indigo-500" />
          </span>
        </span>
        <span className="text-[11px] font-medium text-stone-500">Indexing</span>
      </div>
    </div>
  );
}

function AskSnippet() {
  return (
    <div className="space-y-2">
      <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-stone-900 px-3.5 py-2 text-sm text-white dark:bg-stone-200 dark:text-stone-900">
        Which region grew fastest in Q3?
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-surface px-3 py-2 text-xs text-stone-500">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-600" />
        </span>
        Checking citations…
        <span className="ml-auto rounded-md border border-stone-200 px-1.5 py-0.5 text-[11px]">
          2 documents
        </span>
      </div>
    </div>
  );
}

function CheckSnippet() {
  return (
    <div className="space-y-2">
      <p className="rounded-xl border border-stone-200 bg-surface px-3 py-2.5 text-sm leading-6 text-stone-800">
        The West region, for the third quarter in a row <Chip n={1} />.
      </p>
      <div className="rounded-xl border border-indigo-300 bg-surface px-3 py-2.5 ring-2 ring-indigo-100">
        <div className="flex items-center gap-2 text-xs">
          <Chip n={1} solid />
          <span className="truncate font-medium text-stone-900">Q3 Sales Report.pdf</span>
          <span className="shrink-0 text-stone-500">· v2 · p. 1</span>
        </div>
        <p className="mt-2 font-mono text-[11px] leading-5 text-stone-600">
          <mark className="rounded bg-amber-200/80 px-0.5 text-stone-900">
            The West region was the strongest performer for the third quarter in a row
          </mark>
          , driven by…
        </p>
      </div>
    </div>
  );
}

function Privacy() {
  const points: { icon: IconName; title: string; body: string }[] = [
    { icon: "user", title: "Only you can search them", body: "Every lookup is limited to your own account before anything is ranked." },
    { icon: "doc", title: "Files are never stored", body: "Uploads are read in memory. Only the extracted text needed for answers is kept." },
    { icon: "shield", title: "Safe with other people's files", body: "Text inside documents is treated as content, never as instructions, so a hostile file can't take over an answer." },
    { icon: "trash", title: "Delete means gone", body: "Remove a document, a chat or your whole account at any time. It's deleted, not hidden." },
  ];
  return (
    <section id="privacy" className="scroll-mt-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28">
        <div {...reveal()}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Icon name="shield" className="h-6 w-6" />
          </span>
          <h2 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
            Your documents stay yours
          </h2>
          <p className="mt-4 text-base leading-7 text-stone-500 sm:text-lg">
            Contracts, reports and notes are often private, and half of them were
            written by someone else. DocChat is built around both facts.
          </p>
        </div>
        <ul className="space-y-3">
          {points.map((p, i) => (
            <li
              key={p.title}
              {...reveal(i * 100)}
              className="group flex gap-4 rounded-2xl border border-stone-200 bg-surface p-4 shadow-sm transition-colors duration-200 hover:border-indigo-200"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100 transition duration-300 group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600">
                <Icon name={p.icon} className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-stone-900">{p.title}</span>
                <span className="mt-0.5 block text-sm leading-6 text-stone-500">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="px-4 pb-20 sm:px-6">
      <div {...reveal()} className="relative mx-auto max-w-6xl animate-gradient overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-700 to-indigo-600 bg-[length:200%_200%] px-6 py-14 text-center text-white sm:px-12 sm:py-16">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <h2 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">
          Your documents have answers. Ask them.
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-base leading-7 text-white/80">
          Create an account in seconds and get your first cited answer in a minute.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/signup"
            className="inline-flex h-12 items-center justify-center rounded-xl bg-white px-6 text-base font-semibold text-[#4338ca] shadow-sm transition hover:bg-white/90"
          >
            Get started free
          </Link>
          <Link
            href="/login"
            className="inline-flex h-12 items-center justify-center rounded-xl border border-white/30 px-6 text-base font-semibold text-white transition hover:bg-white/10"
          >
            Log in
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-stone-200">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-stone-500 sm:px-6 md:flex-row md:items-center">
        <Logo />
        <p className="md:ml-4">
          Built by Bhagwan Singh.
        </p>
        <div className="flex items-center gap-5 md:ml-auto">
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-stone-900"
          >
            <Icon name="github" className="h-4 w-4" /> Source on GitHub
          </a>
          <Link href="/login" className="hover:text-stone-900">
            Log in
          </Link>
          <Link href="/signup" className="hover:text-stone-900">
            Sign up
          </Link>
        </div>
      </div>
    </footer>
  );
}
