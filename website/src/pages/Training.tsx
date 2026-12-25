import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, FileText, Presentation } from "lucide-react";
import { withBase } from "@/lib/utils";

const ARTIFACTS = [
  { title: "Slide Deck", desc: "66 widescreen slides covering every module, with full speaker notes, recap slides, and lab transition cues. FOSS tooling: HTML → pptx pipeline.", files: [{ label: "PPTX", href: withBase("/downloads/slide-deck.pdf") }, { label: "PDF", href: withBase("/downloads/slide-deck.pdf") }] },
  { title: "Trainer Guide", desc: "Run-of-show timetable, slide-by-slide facilitation cues, live-demo scripts, misconception corrections, troubleshooting matrix, rubric notes.", files: [{ label: "DOCX (in repo: training/)", href: withBase("/downloads/student-guide.pdf") }, { label: "PDF (in repo: training/)", href: withBase("/downloads/student-guide.pdf") }] },
  { title: "Student Guide", desc: "Prep checklist, module summaries with note-taking prompts, self-assessment checkpoints, starter glossary, 30-day action plan.", files: [{ label: "PDF", href: withBase("/downloads/student-guide.pdf") }] },
  { title: "Companion Workbook", desc: "Twelve labs with worksheets and rubrics, three architecture worksheets, complete answer key with worked arithmetic.", files: [{ label: "PDF", href: withBase("/downloads/companion-workbook.pdf") }, { label: "DOCX (in repo: books/)", href: withBase("/downloads/companion-workbook.pdf") }] },
];

const RUN_OF_SHOW = [
  ["Day 1 09:00", "Welcome, outcomes, pre-assessment", "Slides 1–4"],
  ["Day 1 09:30", "M1 The Triad Mindset + Lab 1", "Slides 5–9"],
  ["Day 1 10:45", "M2 Telemetry & Contracts + Lab 2", "Slides 10–14"],
  ["Day 1 13:00", "M3 Data Plane + Schema-Drift Trap + Lab 3", "Slides 15–20"],
  ["Day 1 14:15", "M4 SIEM in Practice + Lab 4", "Slides 21–24"],
  ["Day 1 15:30", "M5 Detection Engineering + Casing Trap + Lab 5", "Slides 25–29"],
  ["Day 2 09:00", "M6 ATT&CK Coverage + Lab 6", "Slides 32–36"],
  ["Day 2 10:15", "M7 XDR Correlation + Double-Count Trap + Lab 7", "Slides 37–41"],
  ["Day 2 11:30", "M8 Case Management + Lab 8", "Slides 42–44"],
  ["Day 2 13:00", "M9 SOAR Safety + Idempotency Trap + Lab 9", "Slides 45–49"],
  ["Day 2 14:15", "M10 State Machines + 202 Trap + Lab 10", "Slides 50–54"],
  ["Day 2 15:30", "M11 Resilience + Flood Trap + Lab 11", "Slides 55–59"],
  ["Day 2 16:15", "M12 Metrics & Capstone + Lab 12", "Slides 60–66"],
];

export default function Training() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <h1 className="text-3xl font-extrabold mb-2">Training Kit</h1>
      <p className="text-[#9db2c2] mb-8">Two-day workshop or six-week cohort — everything a facilitator and a learner need, FOSS licensed.</p>

      <div className="grid md:grid-cols-2 gap-4 mb-10">
        {ARTIFACTS.map((a) => (
          <Card key={a.title}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  {a.title === "Slide Deck" ? <Presentation className="h-5 w-5 text-[color:var(--accent)]" /> : <FileText className="h-5 w-5 text-[color:var(--accent)]" />}
                  {a.title}
                </CardTitle>
                <Badge variant="gray">Draft Edition</Badge>
              </div>
              <CardDescription>{a.desc}</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              {a.files.map((f, i) => (
                <Button key={f.label} asChild size="sm" variant={i === 0 ? "default" : "secondary"}>
                  <a href={f.href} download>
                    <Download className="h-3.5 w-3.5" /> {f.label}
                  </a>
                </Button>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="text-xl font-bold mb-3">Run of show (condensed)</h2>
      <div className="card rounded-2xl border border-[color:var(--line)] overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-[color:var(--accent)] border-b border-[color:var(--accent-deep)]">
              <th className="px-4 py-2.5 font-bold">Slot</th>
              <th className="px-4 py-2.5 font-bold">Session</th>
              <th className="px-4 py-2.5 font-bold">Slides</th>
            </tr>
          </thead>
          <tbody>
            {RUN_OF_SHOW.map(([slot, session, slides]) => (
              <tr key={slot} className="border-b border-[color:var(--line)] last:border-0">
                <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{slot}</td>
                <td className="px-4 py-2.5">{session}</td>
                <td className="px-4 py-2.5 text-[color:var(--accent)]">{slides}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[#8fa5b5] mt-3">The full facilitation detail — demo scripts, misconception corrections, troubleshooting matrix — lives in the Trainer Guide (training/ in the repository).</p>
    </div>
  );
}
