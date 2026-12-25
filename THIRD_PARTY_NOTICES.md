# Third-Party Notices

This project is 100% Free and Open-Source Software. Every dependency, runtime, font, and conversion tool used to build and run it is FOSS. This file inventories the direct dependencies and their licenses; transitive licenses are recorded in the lockfiles (`app/package-lock.json`, `website/package-lock.json`) and can be audited with `checks/run-checks.sh`.

## Runtime & application dependencies

| Package | License | Used by |
| --- | --- | --- |
| react, react-dom | MIT | app/ and website/ UI |
| three | MIT | Defense Grid 3D game |
| @react-three/fiber, @react-three/drei | MIT | Defense Grid 3D game |
| react-router-dom | MIT | Portal routing (BrowserRouter with basename) |
| @radix-ui/react-dialog, react-tabs, react-slot | MIT | shadcn/ui-style primitives |
| class-variance-authority | Apache-2.0 | UI component variants |
| clsx, tailwind-merge | MIT | Class utilities |
| lucide-react | ISC | Icons |
| tailwindcss, @tailwindcss/vite | MIT | Portal styling |
| vite, @vitejs/plugin-react | MIT | Build tooling |
| typescript | Apache-2.0 | Language toolchain |
| vitest | MIT | TriadLab test suite |
| docx (npm) | MIT | Book/guide DOCX generation tooling |
| image-size | MIT | Figure aspect-ratio handling |

## Content-generation pipeline (FOSS)

| Tool | License | Purpose |
| --- | --- | --- |
| LibreOffice (soffice) | MPL-2.0 | DOCX/PPTX → PDF conversion |
| Poppler (pdftoppm, pdftotext, pdfinfo) | GPL-2.0/GPL-3.0 | PDF rendering for QA and TOC page-number extraction |
| Playwright | Apache-2.0 | Diagram rendering (HTML/CSS → PNG) and HTML slide screenshot pipeline |
| pptxgenjs | MIT | HTML → PPTX export for the facilitator deck |
| sharp | Apache-2.0 | Image processing in the deck pipeline |
| matplotlib | BSD-3-Clause | Metrics chart generation |
| fontconfig system fonts | various FOSS | DejaVu Sans (chart glyphs) |
| Inter, JetBrains Mono | OFL (SIL Open Font License) | Web fonts loaded by the portal and deck (Google Fonts) |

## Data & standards referenced

- **OCSF** — Open Cybersecurity Schema Framework: open source, Apache-2.0 license. TriadLab uses an OCSF-*flavored* subset (category/class naming), not the full schema.
- **Sigma** — the detection rule format and the community rule repository: SIGMA Terms of Use / open rules; TriadLab's bundled rules are original, Sigma-*flavored* YAML written for this project; one anatomy example in the book is quoted from the sigma-hq rules repository (author attribution given in text).
- **MITRE ATT&CK** — referenced conceptually; ATT&CK® is a trademark of The MITRE Corporation. No ATT&CK data files are redistributed.
- **Atomic Red Team (invoke-atomicredteam)** — referenced conceptually as adversary-emulation tooling (Apache-2.0 / MIT per upstream); no upstream code is redistributed.
- **Shuffle SOAR** — referenced conceptually for workflow JSON structure; no upstream code is redistributed.
- **NIST CSF 2.0 / SP 800-61 Rev. 3** — referenced conceptually; US Government publications, public domain.

## Attribution

- Cartoon illustrations and architecture figures in books/, training/, and website/ were generated for this project and are licensed **CC BY-SA 4.0** together with the documentation.
- The structure/aesthetic reference for the portal (tracks, rigor modes, worksheets, study modes) was inspired by a mirrored sample site supplied with the brief; no code or assets from that mirror were reused — all portal code, styles, and content are original and MIT/CC BY-SA as scoped above.

## License of this project

- **Code**: MIT (see `LICENSE`).
- **Documentation and media**: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0) — you may share and adapt with attribution and share-alike, including commercial use.
