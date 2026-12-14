;(() => {
  const normalize = (s) =>
    s
      .toLowerCase()
      .normalize("NFC")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ـًٌٍَُِّْ]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()

  function rank(index, input) {
    const q = normalize(input)
    if (!q) return []
    const joined = q.replaceAll(" ", "")
    const tokens = q.split(" ").filter((t) => t.length > 1)
    const hits = new Map()
    for (const token of new Set(tokens)) {
      const postings = Object.hasOwn(index.terms, token)
        ? index.terms[token]
        : []
      for (const id of postings) hits.set(id, (hits.get(id) || 0) + 1)
    }
    const required = new Set(tokens).size
    function weight(value) {
      const text = normalize(value)
      if (text === q || text.replaceAll(" ", "") === joined) return 4
      if (text.startsWith(q)) return 3
      if (text.includes(q) || text.replaceAll(" ", "").includes(joined))
        return 2
      return 0
    }
    const results = []
    index.docs.forEach((doc, id) => {
      const alias = Math.max(0, ...doc.aliases.map(weight))
      const title = weight(doc.title)
      const heading = Math.max(0, ...doc.headings.map(weight))
      const summary = weight(doc.summary)
      const full = required && hits.get(id) === required
      const score = Math.max(
        title * 100,
        alias * 100,
        heading * 32,
        summary * 10,
        full ? 10 : 0
      )
      if (score)
        results.push({ doc, score: score + (full ? 2 : 0) + (title ? 1 : 0) })
    })
    return results
      .sort((a, b) => b.score - a.score || a.doc.url.length - b.doc.url.length)
      .map((r) => r.doc)
  }

  if (typeof document === "undefined") {
    module.exports = rank
    return
  }
  const input = document.getElementById("search-input")
  if (!input) return
  const box = document.getElementById("search-results")
  const close = () => document.documentElement.classList.remove("search-active")
  let loading,
    version = 0
  function load() {
    if (!loading)
      loading = fetch(input.dataset.source)
        .then((r) => {
          if (!r.ok) throw new Error("index unavailable")
          return r.json()
        })
        .catch((err) => {
          loading = null
          throw err
        })
    return loading
  }
  function element(tag, cls, text) {
    const el = document.createElement(tag)
    el.className = cls
    if (text) {
      el.textContent = text
      el.dir = "auto"
    }
    return el
  }
  async function update() {
    const request = ++version
    const query = input.value.trim()
    if (!query) {
      box.replaceChildren()
      close()
      return
    }
    document.documentElement.classList.add("search-active")
    box.replaceChildren(element("div", "search-no-result", "Searching…"))
    try {
      const index = await load()
      if (request !== version) return
      const results = rank(index, query)
      if (!results.length) {
        box.replaceChildren(
          element("div", "search-no-result", "No results found")
        )
        return
      }
      const list = element("ul", "search-results-list")
      for (const doc of results) {
        const li = element("li", "search-results-list-item")
        const link = element("a", "search-result")
        link.href = doc.url
        const title = element("div", "search-result-title", doc.title)
        const summary = element("div", "search-result-previews", doc.summary)
        link.append(title, summary)
        li.append(link)
        list.append(li)
      }
      box.replaceChildren(list)
      box.scrollTop = 0
    } catch {
      if (request === version)
        box.replaceChildren(
          element(
            "div",
            "search-no-result",
            "Could not load search. Try again."
          )
        )
    }
  }
  input.addEventListener("focus", () => {
    load().catch(() => {})
    update()
  })
  input.addEventListener("input", update)
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault()
      document.getElementById("main-header").classList.add("nav-open")
      input.focus()
    }
    if (e.key === "Escape") {
      input.value = ""
      update()
    }
  })
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || !["Enter", "ArrowUp", "ArrowDown"].includes(e.key))
      return
    e.preventDefault()
    const links = [...box.querySelectorAll("a")]
    const active = box.querySelector("a.active")
    if (e.key === "Enter") {
      ;(active || links[0])?.click()
      return
    }
    const next = links.indexOf(active) + (e.key === "ArrowDown" ? 1 : -1)
    active?.classList.remove("active")
    const target = links[Math.min(next, links.length - 1)]
    target?.classList.add("active")
    target?.scrollIntoView({ block: "nearest" })
  })
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search, [data-timeline-site-search]")) close()
  })
  document.addEventListener("focusin", (e) => {
    if (!e.target.closest(".search, [data-timeline-site-search]")) close()
  })
})()
