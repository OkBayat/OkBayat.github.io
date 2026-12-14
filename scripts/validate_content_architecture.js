#!/usr/bin/env node

const fs = require("fs")
const path = require("path")

const ROOT = path.resolve(__dirname, "..")
const errors = new Set()
const OBSOLETE_ROUTE =
  /^\/(?:thinking|building|human-transformation|projects(?:\/|$)|leadership-learning(?:\/|$)|leadership(?:\/|$)|research(?:\/|$)|voice(?:\/|$)|family-link(?:\/|$)|about\/(?:calendar|contact)(?:\/|$))/

function walk(directory) {
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(entryPath) : [entryPath]
  })
}

function relative(filePath) {
  return path.relative(ROOT, filePath).split(path.sep).join("/")
}

function parseScalar(rawValue) {
  const value = rawValue.trim()
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1)
  }
  if (value === "true") return true
  if (value === "false") return false
  return value
}

function parsePage(filePath) {
  const source = fs.readFileSync(filePath, "utf8")
  const match = source.match(
    /^(?:\uFEFF)?---\s*\r?\n([\s\S]*?)\r?\n---(?:\s*\r?\n|$)/
  )
  if (!match) {
    errors.add(`${relative(filePath)}: missing YAML front matter`)
    return null
  }

  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:\s*(.*))?$/)
    if (field) data[field[1]] = parseScalar(field[2] || "")
  }

  return {
    body: source.slice(match[0].length),
    data,
    filePath,
    file: relative(filePath),
  }
}

function extractInternalRoutes(content) {
  const routes = []
  const patterns = [
    /\b(?:href|src)=["']([^"']+)["']/gi,
    /!?\[[^\]]*\]\(([^)]+)\)/g,
  ]

  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      let target = match[1].trim()
      if (/^https?:\/\//i.test(target)) {
        try {
          const url = new URL(target)
          if (!["okbayat.com", "www.okbayat.com"].includes(url.hostname))
            continue
          target = url.pathname
        } catch {
          continue
        }
      }
      if (target.startsWith("/")) routes.push(target.split(/[?#]/, 1)[0])
    }
  }
  return routes
}

const pageFiles = [
  path.join(ROOT, "index.md"),
  ...walk(path.join(ROOT, "docs")).filter((filePath) =>
    [".md", ".html"].includes(path.extname(filePath))
  ),
]
const pages = pageFiles.map(parsePage).filter(Boolean)
const pagesByFile = new Map(pages.map((page) => [page.file, page]))
const titles = new Set(pages.map((page) => page.data.title).filter(Boolean))
const permalinks = new Map()
const PRACTITIONER_RESEARCHER_PAGE = "docs/research/research-profile.md"
const RESUME_PAGE = "docs/about/resume.md"
const PROFESSIONAL_IDENTITY_PAGES = new Set([
  "index.md",
  "docs/about/biography/biography.md",
  "docs/about/cv.md",
  "docs/about/resume.md",
  "docs/research/index.md",
  PRACTITIONER_RESEARCHER_PAGE,
])

const resume = pagesByFile.get(RESUME_PAGE)
if (resume) {
  const forbiddenResumeCopy = [
    [
      /maintaining a public research agenda of open questions and revisions/i,
      "public research-agenda claim",
    ],
    [/\bresearch agenda\b/i, "Research agenda reference"],
    [/\bongoing field project\b/i, "Ongoing field project label"],
    [/\bcurrent work includes\b/i, "open-ended current-work list"],
    [/\bfor any future restart\b/i, "future-restart plan"],
  ]

  for (const [pattern, description] of forbiddenResumeCopy) {
    if (pattern.test(resume.body)) {
      errors.add(`${RESUME_PAGE}: remove ${description} from the resume`)
    }
  }
}

for (const page of pages) {
  const { data, file, body } = page
  const publicCopy = `${JSON.stringify(data)}\n${body}`

  if (data.grand_parent !== undefined) {
    errors.add(`${file}: grand_parent is forbidden`)
  }
  if (data.has_children !== undefined) {
    errors.add(`${file}: has_children is forbidden`)
  }
  if (
    PROFESSIONAL_IDENTITY_PAGES.has(file) &&
    /\bindependent[ -]researcher\b/i.test(publicCopy)
  ) {
    errors.add(
      `${file}: Independent Researcher must not be used as a public identity`
    )
  }
  if (
    /\bpractitioner[ -]researcher\b/i.test(publicCopy) &&
    file !== PRACTITIONER_RESEARCHER_PAGE
  ) {
    errors.add(
      `${file}: practitioner-researcher is reserved for the Research Profile`
    )
  }
  if (data.parent && !titles.has(data.parent)) {
    errors.add(
      `${file}: parent does not resolve to a page title: ${data.parent}`
    )
  }
  if (data.permalink) {
    if (permalinks.has(data.permalink)) {
      errors.add(
        `${file}: duplicate permalink ${data.permalink} also used by ${permalinks.get(data.permalink)}`
      )
    } else {
      permalinks.set(data.permalink, file)
    }
    if (
      !file.startsWith("docs/redirects/") &&
      OBSOLETE_ROUTE.test(data.permalink)
    ) {
      errors.add(`${file}: obsolete canonical route remains: ${data.permalink}`)
    }
  }

  for (const route of extractInternalRoutes(body)) {
    if (OBSOLETE_ROUTE.test(route)) {
      errors.add(`${file}: obsolete internal route remains: ${route}`)
    }
  }
}

const expectedPages = {
  "docs/about/index.md": ["/about", undefined, "2"],
  "docs/work/index.md": ["/work", undefined, "3"],
  "docs/research/index.md": ["/research-practice", undefined, "5"],
  "docs/projects/index.md": ["/work/projects", "Work", "1"],
  "docs/leadership-learning/index.md": [
    "/work/leadership-learning",
    "Work",
    "2",
  ],
  "docs/writing/index.md": ["/writing", undefined, "4"],
  "docs/contact.md": ["/contact", undefined, "6"],
  "docs/contact/calendar-en.md": ["/contact/calendar", "Contact", "1"],
  "docs/about/cv.md": ["/about/cv", "About", "5"],
  "docs/about/resume.md": ["/about/resume", "About", "6"],
  "docs/research/research-profile.md": [
    "/research-practice/profile",
    "Research & Practice",
    "1",
  ],
  "docs/research/publications-en.md": [
    "/research-practice/publications",
    "Research & Practice",
    "2",
  ],
  "docs/research/selected-human-learning-transformation.md": [
    "/research-practice/human-learning-transformation",
    "Research & Practice",
    "3",
  ],
  "docs/research/methods-ethics-evidence.md": [
    "/research-practice/methods-ethics-evidence",
    "Research & Practice",
    "4",
  ],
  "docs/research/notes/index.md": [
    "/research-practice/notes",
    "Research & Practice",
    "2",
  ],
  "docs/writing/explore.md": ["/writing/explore", "Writing", "0"],
  "docs/writing/essays/index.md": ["/writing/essays", "Writing", "1"],
  "docs/writing/reading-notes/index.md": [
    "/writing/reading-notes",
    "Writing",
    "3",
  ],
  "docs/writing/translations/index.md": [
    "/writing/translations",
    "Writing",
    "4",
  ],
  "docs/writing/podcast/index.md": ["/writing/podcast", "Writing", "5"],
  "docs/writing/all-writing-en.md": ["/writing/all", "Writing", "6"],
}

for (const [file, [permalink, parent, navOrder]] of Object.entries(
  expectedPages
)) {
  const page = pagesByFile.get(file)
  if (!page) {
    errors.add(`${file}: required architecture page is missing`)
    continue
  }
  if (page.data.permalink !== permalink) {
    errors.add(
      `${file}: expected permalink ${permalink}, found ${page.data.permalink || "none"}`
    )
  }
  if (page.data.parent !== parent) {
    errors.add(
      `${file}: expected parent ${parent || "none"}, found ${page.data.parent || "none"}`
    )
  }
  if (String(page.data.nav_order) !== navOrder) {
    errors.add(
      `${file}: expected nav_order ${navOrder}, found ${page.data.nav_order || "none"}`
    )
  }
}

const expectedPrimaryNavigation = new Map([
  ["index.md", ["Home", "/", "1"]],
  ["docs/about/index.md", ["About", "/about", "2"]],
  ["docs/work/index.md", ["Work", "/work", "3"]],
  [
    "docs/research/index.md",
    ["Research & Practice", "/research-practice", "5"],
  ],
  ["docs/writing/index.md", ["Writing", "/writing", "4"]],
  ["docs/contact.md", ["Contact", "/contact", "6"]],
])

for (const page of pages) {
  if (page.data.primary_nav !== true) continue
  if (!expectedPrimaryNavigation.has(page.file)) {
    errors.add(
      `${page.file}: only the six durable hubs may set primary_nav: true`
    )
  }
}

for (const [file, [title, permalink, navOrder]] of expectedPrimaryNavigation) {
  const page = pagesByFile.get(file)
  if (!page) {
    errors.add(`${file}: required primary navigation hub is missing`)
    continue
  }
  if (page.data.primary_nav !== true) {
    errors.add(`${file}: primary navigation hub must set primary_nav: true`)
  }
  if (
    page.data.title !== title ||
    page.data.permalink !== permalink ||
    String(page.data.nav_order) !== navOrder ||
    page.data.parent !== undefined
  ) {
    errors.add(
      `${file}: expected primary hub ${title} at ${permalink} with nav_order ${navOrder} and no parent`
    )
  }
}

const removedDirectories = [
  "docs/thinking",
  "docs/building",
  "docs/human-transformation",
  "docs/leadership",
  "docs/voice",
]
for (const directory of removedDirectories) {
  if (fs.existsSync(path.join(ROOT, directory))) {
    errors.add(`${directory}: obsolete content directory still exists`)
  }
}

const languageFiles = pages
  .map((page) => page.file)
  .filter((file) => /-(?:en|fa)\.md$/.test(file))
for (const file of languageFiles) {
  const counterpart = file.endsWith("-en.md")
    ? file.replace(/-en\.md$/, "-fa.md")
    : file.replace(/-fa\.md$/, "-en.md")
  if (!pagesByFile.has(counterpart)) {
    errors.add(
      `${file}: language-suffixed page has no paired source ${counterpart}`
    )
  }
}

const homepage = pagesByFile.get("index.md")
if (homepage) {
  const requiredHomepageRoutes = [
    "/about/biography",
    "/about/cv",
    "/contact",
    "/work/projects",
    "/work/leadership-learning/human-transformation",
    "/writing",
  ]

  for (const route of requiredHomepageRoutes) {
    if (!extractInternalRoutes(homepage.body).includes(route)) {
      errors.add(`index.md: professional showcase is missing ${route}`)
    }
  }

  for (const requiredSection of ["selected-work", "selected-writing"]) {
    if (!homepage.body.includes(`id="${requiredSection}"`)) {
      errors.add(
        `index.md: professional showcase is missing #${requiredSection}`
      )
    }
  }

  if (
    /evidence_card|class=["'][^"']*evidence-card/i.test(homepage.body) ||
    /<(?:dt|span|p)[^>]*>\s*(?:Evidence|Limits)\s*</i.test(homepage.body)
  ) {
    errors.add(
      "index.md: Evidence and Limits belong on detail pages, not homepage cards"
    )
  }
}

const cv = pagesByFile.get("docs/about/cv.md")
if (cv) {
  const requiredSections = [
    "Professional Profile",
    "Education",
    "Coaching and Professional Credentials",
    "Selected Professional Experience",
    "Leadership and Facilitation Experience",
    "Selected Projects",
    "Selected Writing and Research-Related Work",
    "Technical Skills",
    "Languages",
    "Contact",
    "Download PDF",
  ]

  for (const section of requiredSections) {
    if (!cv.body.includes(`## ${section}`)) {
      errors.add(`docs/about/cv.md: missing required section ${section}`)
    }
  }

  if (/^##\s+Research Publications\s*$/im.test(cv.body)) {
    errors.add(
      "docs/about/cv.md: independent work must not be titled Research Publications"
    )
  }
  if (!/not presented as peer-reviewed academic publication/i.test(cv.body)) {
    errors.add(
      "docs/about/cv.md: peer-reviewed publication status must remain explicit"
    )
  }

  const coachingEntries = [
    [
      "Master-Level Coaching Training",
      "Self-study and Private Classes · 2021 - 2023",
    ],
    [
      "Professional Coaching Certification",
      "Farsi Coaching Academy · 2019 - 2021",
    ],
    [
      "Associate Coaching Certification",
      "Farsi Coaching Academy · 2018 - 2019",
    ],
    ["Business Coaching Certification", "IBC Academy · 2019"],
  ]
  for (const [title, details] of coachingEntries) {
    if (!cv.body.includes(`### ${title}\n\n**${details}**`)) {
      errors.add(
        `docs/about/cv.md: missing or incorrect coaching entry ${title}`
      )
    }
  }
  if (/Master Coaching Certification/i.test(cv.body)) {
    errors.add(
      "docs/about/cv.md: self-study and private classes must not be presented as Master Coaching Certification"
    )
  }

  const pdfPath = path.join(ROOT, "assets/downloads/mohammad-bayat-cv.pdf")
  if (!fs.existsSync(pdfPath)) {
    errors.add("docs/about/cv.md: downloadable CV PDF is missing")
  } else {
    const pdf = fs.readFileSync(pdfPath)
    if (pdf.length < 10_000 || pdf.subarray(0, 5).toString() !== "%PDF-") {
      errors.add("docs/about/cv.md: downloadable CV PDF is invalid")
    }
  }
}

const humanLearningSelection = pagesByFile.get(
  "docs/research/selected-human-learning-transformation.md"
)
if (humanLearningSelection) {
  const requiredRoutes = [
    "/writing/essays/what-remains-when-learning-space-disappears-en",
    "/research-practice/notes/can-the-learner-carry-the-context",
    "/work/leadership-learning/human-transformation/field-projects/learning-circle",
    "/research-practice/notes/art-groupwork-communication-en",
    "/research-practice/notes/commitment-context-learning-en",
    "/writing/essays/when-the-question-changes-en",
  ]
  const selectedRoutes = extractInternalRoutes(humanLearningSelection.body)

  for (const route of requiredRoutes) {
    if (!selectedRoutes.includes(route)) {
      errors.add(
        `docs/research/selected-human-learning-transformation.md: missing selected work ${route}`
      )
    }
  }

  if (
    /Rosemary Reilly|admission|application|HSI reviewer|prospective supervisor/i.test(
      humanLearningSelection.body
    )
  ) {
    errors.add(
      "docs/research/selected-human-learning-transformation.md: selected path must remain audience-neutral"
    )
  }
}

// Keep the startup identity and public links consistent across current pages.
for (const page of pages) {
  if (
    /https:\/\/github\.com\/OkBayat\/vocora(?:[\s/\)"#]|$)/i.test(page.body)
  ) {
    errors.add(
      `${page.file}: link to the Vocora application, not its private source`
    )
  }
  for (const paragraph of page.body.split(/\n\s*\n/)) {
    if (
      /vocora/i.test(paragraph) &&
      /open[ -]source|research-and-building|متن[‌ -]باز/i.test(paragraph)
    ) {
      errors.add(`${page.file}: stale Vocora positioning`)
    }
  }
}

const vocora = pagesByFile.get("docs/projects/vocora/index.md")
if (
  !vocora ||
  !/language-learning startup/i.test(vocora.body) ||
  !/IELTS/.test(vocora.body) ||
  !/https:\/\/vocora\.ir/.test(vocora.body)
) {
  errors.add(
    "Vocora must be introduced as an IELTS-focused startup with an app link"
  )
}

for (const [file, section, nextSection] of [
  [
    "docs/about/cv.md",
    "Selected Professional Experience",
    "Leadership and Facilitation Experience",
  ],
  ["docs/about/resume.md", "Experience", "Education"],
]) {
  const body = pagesByFile.get(file)?.body || ""
  const experience =
    body.split(`## ${section}\n`)[1]?.split(`## ${nextSection}\n`)[0] || ""
  if (!/### Vocora(?: — Founder|\n[\s\S]*?#### Founder)/.test(experience)) {
    errors.add(
      `${file}: Vocora founding role must appear in professional experience`
    )
  }
}

// Guard the current company identity in pages, metadata, and shared templates.
const profileContentFiles = [
  ...pageFiles,
  path.join(ROOT, "_config.yml"),
  ...["_includes", "_layouts", "_data"].flatMap((directory) =>
    walk(path.join(ROOT, directory)).filter((file) =>
      [".md", ".html", ".yml", ".yaml", ".json"].includes(path.extname(file))
    )
  ),
]
for (const file of profileContentFiles) {
  if (/\bK2[\s_-]*Group\b/i.test(fs.readFileSync(file, "utf8"))) {
    errors.add(`${relative(file)}: retired company name or domain; use K2Quant`)
  }
}

for (const file of ["docs/about/cv.md", "docs/about/resume.md"]) {
  const body = pagesByFile.get(file)?.body || ""
  const entries = body.split(/\n### /)
  const startup = entries.find((entry) => /^Vocora(?: —|\n)/.test(entry)) || ""
  const gruccia = entries.filter((entry) => /^Gruccia(?: —|\n)/.test(entry))
  if (!/\*\*July 2026 [-–] Present\*\*/.test(startup)) {
    errors.add(`${file}: Vocora experience must start in July 2026`)
  }
  if (
    gruccia.length !== 1 ||
    !/Chief Technology Officer \(CTO\)/.test(gruccia[0]) ||
    !/Leadership Facilitator/.test(gruccia[0]) ||
    !/second year/i.test(gruccia[0]) ||
    /\|/.test(gruccia[0]) ||
    !/July 2024 [-–] Present/.test(gruccia[0])
  ) {
    errors.add(
      `${file}: keep both current roles in one Gruccia entry without Markdown table separators`
    )
  }
}
if (!/July 2026 [-–] Present/.test(vocora?.body || "")) {
  errors.add("docs/projects/vocora/index.md: include the July 2026 start date")
}

const footer = fs.readFileSync(
  path.join(ROOT, "_includes/footer_custom.html"),
  "utf8"
)
for (const requiredRoute of [
  "/writing/all",
  "/writing/reading-notes",
  "/writing/translations",
  "/writing/podcast",
  "/archive/",
]) {
  if (!footer.includes(requiredRoute)) {
    errors.add(`footer: missing discovery route ${requiredRoute}`)
  }
}
if (/\bLanguage\b|EN\s*\|\s*FA/.test(footer)) {
  errors.add("footer: global language selector is forbidden")
}

if (pages.length < 162) {
  errors.add(
    `content preservation check failed: expected at least 162 source pages, found ${pages.length}`
  )
}

if (errors.size > 0) {
  console.error("Content architecture validation failed:")
  for (const error of [...errors].sort()) console.error(`- ${error}`)
  process.exit(1)
}

console.log(
  `Content architecture validation passed: ${pages.length} source pages, ${permalinks.size} unique routes, complete parent tree, no obsolete canonical paths`
)
