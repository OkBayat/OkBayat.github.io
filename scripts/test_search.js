const { execFileSync } = require("node:child_process")
for (const script of ["just-the-docs", "site-search", "timeline"]) {
  execFileSync(process.execPath, ["--check", `_site/assets/js/${script}.js`])
}
const assert = require("node:assert/strict")
const rank = require("../assets/js/site-search.js")
const index = require("../_site/assets/js/search-data.json")
const expected = [
  ["کوچینگ", "/coaching"],
  ["يكپارچگي", "/integrity"],
  ["یک‌پارچگی", "/integrity"],
  ["یک پارچگی", "/integrity"],
  ["چیرگی", "/mastery-for-life"],
  ["چیرگی بر زندگی", "/mastery-for-life"],
  ["رزومه", "/about/resume"],
  ["CV", "/about/cv"],
  ["گروچا", "/about/resume"],
  ["Vocora", "/projects/vocora"],
  ["LLM Judge", "/k2-llm-judge-"],
]
for (const [query, path] of expected) {
  const results = rank(index, query).map((page) => page.url)
  assert.ok(results[0]?.includes(path), query + " returned " + results[0])
  assert.equal(new Set(results).size, results.length)
}
assert.deepEqual(rank(index, "  "), [])
console.log("Search ranking and unique results passed")
