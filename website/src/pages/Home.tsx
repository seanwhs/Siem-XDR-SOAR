import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Download, FlaskConical, Gamepad2, GraduationCap, LibraryBig, Presentation, Radar } from "lucide-react";
import { withBase } from "@/lib/utils";
import heroImg from "@/assets/portal-hero.png";
import triadTeamImg from "@/assets/cartoon-triad-team.png";

const TRACKS = [
  { icon: BookOpen, title: "Main Book", desc: "Twelve modules from the triad mindset to the decision fabric — with Four-Question frameworks, Key Concepts, and named Pitfall Trap Labs.", to: "/books", tag: "12 modules" },
  { icon: FlaskConical, title: "Tutorial Series", desc: "Nine parts that build TriadLab end to end: data contract → normalization → detection engine → correlation → playbooks → deployment.", to: "/tutorials", tag: "9 parts" },
  { icon: Radar, title: "Live Demo — TriadLab", desc: "Run the full SOC decision fabric in your browser: scenarios, faults, detections, playbooks, policy — no backend, no vendor.", to: "/live-demo", tag: "Interactive" },
  { icon: Gamepad2, title: "Defense Grid (3D)", desc: "Place SIEM, XDR, and SOAR nodes to intercept attack waves. Learn the planes by defending them.", to: "/game", tag: "3D game" },
  { icon: LibraryBig, title: "Content Library", desc: "Upload books, comics, videos, slides, and stories into your local IndexedDB library — with JSON manifest export/import.", to: "/library", tag: "Offline-first" },
  { icon: GraduationCap, title: "Mastery Tracker", desc: "Local-only progress: visited modules, completed labs, self-checks, game score — export and re-import as JSON.", to: "/tracker", tag: "localStorage" },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      {/* Hero */}
      <section className="grid lg:grid-cols-2 gap-8 items-center py-12 lg:py-20">
        <div>
          <Badge variant="default" className="mb-4">Draft Edition · FOSS · MIT / CC BY-SA 4.0</Badge>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
            The <span className="text-[color:var(--accent)]">SIEM–XDR–SOAR</span> Triad, engineered as one system.
          </h1>
          <p className="mt-5 text-[#b9cbd8] text-lg leading-relaxed max-w-xl">
            A complete masterclass for modern Security Operations: architecture, telemetry, detection engineering,
            entity risk, and safe automation — taught through a runnable, client-side reference application.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/live-demo">Run the live simulator</Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link to="/books">Read the book</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href={withBase("/assets/fig-triad-loop.png")} target="_blank" rel="noreferrer">View the architecture</a>
            </Button>
          </div>
          <p className="mt-4 text-xs text-[#8fa5b5]">
            Author: Sean Wong — Enterprise Architect, AI-Native Full-Stack Developer, ACTA-certified Technical Trainer (Singapore).
          </p>
        </div>
        <figure className="justify-self-center w-full max-w-xl">
          <img src={heroImg} alt="Security operations command center illustration" className="w-full h-auto rounded-2xl border border-[color:var(--line)]" />
        </figure>
      </section>

      {/* Downloads */}
      <section className="pb-4">
        <div className="card rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface)] p-6">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Download className="h-5 w-5 text-[color:var(--accent)]" /> Downloads — everything offline
          </h2>
          <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Main Book (PDF)", href: withBase("/downloads/main-book.pdf") },
              { label: "Companion Workbook (PDF)", href: withBase("/downloads/companion-workbook.pdf") },
              { label: "Slide Deck (PDF)", href: withBase("/downloads/slide-deck.pdf") },
              { label: "Student Guide (PDF)", href: withBase("/downloads/student-guide.pdf") },
            ].map((d) => (
              <a
                key={d.label}
                href={d.href}
                download
                className="rounded-xl border border-[color:var(--line)] px-4 py-3 text-sm font-semibold hover:border-[color:var(--accent)] transition-colors flex items-center gap-2"
              >
                <Download className="h-4 w-4 text-[color:var(--accent)]" /> {d.label}
              </a>
            ))}
          </div>
          <p className="mt-3 text-xs text-[#8fa5b5]">
            The trainer guide ships in the repository (training/) for facilitators; DOCX versions of every artifact are in books/ and training/ alongside these PDFs.
          </p>
        </div>
      </section>

      {/* Tracks */}
      <section className="py-10">
        <h2 className="text-2xl font-extrabold mb-6">Six ways into the material</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TRACKS.map((t) => (
            <Link key={t.title} to={t.to} className="group">
              <Card className="h-full transition-colors group-hover:border-[color:var(--accent)]">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <t.icon className="h-6 w-6 text-[color:var(--accent)]" />
                    <Badge variant="gray">{t.tag}</Badge>
                  </div>
                  <CardTitle className="mt-3">{t.title}</CardTitle>
                  <CardDescription>{t.desc}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Triad intro */}
      <section className="pb-14 grid lg:grid-cols-2 gap-8 items-center">
        <figure className="order-2 lg:order-1">
          <img src={triadTeamImg} alt="Three robot mascots: SIEM, XDR, SOAR" className="w-full h-auto rounded-2xl border border-[color:var(--line)]" />
          <figcaption className="text-xs text-[#8fa5b5] mt-2 text-center">SIEM provides breadth and memory · XDR provides integrated behavioral understanding · SOAR provides coordinated action.</figcaption>
        </figure>
        <div className="order-1 lg:order-2">
          <h2 className="text-2xl font-extrabold mb-3">One decision system, five planes</h2>
          <p className="text-[#b9cbd8] leading-relaxed">
            Telemetry, Data, Detection, Response, and Knowledge &amp; Governance — extended with an explicit Control &amp;
            Enforcement plane and a continuous Assurance loop. The north star: <strong className="text-white">maximum trustworthy
            security decision velocity per unit of operational and financial cost</strong>. Not maximum ingestion, not maximum
            alerts, not maximum automation.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge variant="mint">Observable</Badge>
            <Badge variant="mint">Contextual</Badge>
            <Badge variant="mint">Decidable</Badge>
            <Badge variant="mint">Actuable</Badge>
          </div>
        </div>
      </section>
    </div>
  );
}
