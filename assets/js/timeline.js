;(() => {
  function initializeTimeline(explorer) {
    const find = (name) => explorer.querySelector(`[data-timeline-${name}]`)
    const list = find("list")
    const items = [...list.querySelectorAll("[data-timeline-item]")]
    const search = find("search")
    const language = find("language")
    const sort = find("sort")
    const groups = ["type", "topic", "project"].map((name) => ({
      name,
      buttons: [
        ...find(name + "-chips").querySelectorAll("[data-filter-value]"),
      ],
    }))
    const selected = {}
    const siteSearch = document.getElementById("search-input")
    const expandSearch = find("site-search")
    expandSearch.addEventListener("click", () => {
      document.getElementById("main-header").classList.add("nav-open")
      siteSearch.value = search.value
      siteSearch.focus()
      siteSearch.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const normalize = (value) =>
      value
        .toLowerCase()
        .replace(/[يى]/g, "ی")
        .replace(/[ـًٌٍَُِّْ]/g, "")
        .replace(/ك/g, "ک")
        .replace(/[\s\u200c]+/g, " ")
        .trim()
    const searchable = new Map(
      items.map((item) => [
        item,
        normalize(item.dataset.search + " " + item.textContent),
      ])
    )

    function choose(group, value) {
      const button =
        group.buttons.find((b) => b.dataset.filterValue === value) ||
        group.buttons[0]
      selected[group.name] = button.dataset.filterValue
      for (const b of group.buttons)
        b.setAttribute("aria-pressed", String(b === button))
      group.select.value = selected[group.name]
    }

    function sortItems() {
      const direction = sort.value === "newest" ? -1 : 1
      items.sort((a, b) => {
        if (a.dataset.date === b.dataset.date) return 0
        if (a.dataset.date === "0000-00-00") return 1
        if (b.dataset.date === "0000-00-00") return -1
        return a.dataset.date.localeCompare(b.dataset.date) * direction
      })
      for (const item of items) list.appendChild(item)
    }

    function applyFilters() {
      const query = normalize(search.value)
      const matches = items.filter(
        (item) =>
          groups.every(
            ({ name }) =>
              selected[name] === "all" ||
              item.dataset[name].split(" ").includes(selected[name])
          ) &&
          (language.value === "all" || item.dataset.lang === language.value) &&
          (searchable.get(item).includes(query) ||
            (/[آ-ی]/.test(query) &&
              searchable
                .get(item)
                .replace(/ /g, "")
                .includes(query.replace(/ /g, ""))))
      )
      // Prefer English when both editions match. Keep the alternate link in the card.
      const visible = new Map()
      for (const item of matches) {
        const key = item.dataset.work
        if (!visible.has(key) || item.dataset.lang === "en")
          visible.set(key, item)
      }
      for (const item of items)
        item.hidden = visible.get(item.dataset.work) !== item
      find("result-count").textContent =
        visible.size + (visible.size === 1 ? " result" : " results")
      find("empty").hidden = visible.size !== 0
      expandSearch.hidden = !siteSearch || !query
    }

    function update() {
      const url = new URL(location.href)
      for (const [key, value] of Object.entries({
        ...selected,
        lang: language.value,
        sort: sort.value,
        q: search.value.trim(),
      })) {
        if (
          !value ||
          (key === "sort" && value === "newest") ||
          (key !== "q" && value === "all")
        )
          url.searchParams.delete(key)
        else url.searchParams.set(key, value)
      }
      history.replaceState(null, "", url)
      applyFilters()
    }

    function restore(params) {
      for (const group of groups) choose(group, params.get(group.name))
      search.value = params.get("q") || ""
      language.value = ["en", "fa"].includes(params.get("lang"))
        ? params.get("lang")
        : "all"
      sort.value = params.get("sort") === "oldest" ? "oldest" : "newest"
      sortItems()
      applyFilters()
    }

    for (const group of groups) {
      // Native selects keep all choices reachable on narrow screens.
      const row = group.buttons[0].parentElement
      const select = document.createElement("select")
      select.className = "timeline-select-control timeline-mobile-filter"
      select.setAttribute(
        "aria-labelledby",
        row.parentElement.getAttribute("aria-labelledby")
      )
      for (const button of group.buttons) {
        const value = button.dataset.filterValue
        select.add(new Option(button.textContent.trim(), value))
        button.addEventListener("click", () => {
          choose(group, value)
          update()
        })
      }
      select.addEventListener("change", () => {
        choose(group, select.value)
        update()
      })
      row.after(select)
      group.select = select
    }
    for (const tag of explorer.querySelectorAll("[data-timeline-tag]")) {
      tag.addEventListener("click", () => {
        search.value = tag.dataset.timelineTag
        update()
        search.focus()
      })
    }
    search.addEventListener("input", update)
    language.addEventListener("change", update)
    sort.addEventListener("change", () => {
      sortItems()
      update()
    })
    find("reset").addEventListener("click", () => {
      restore(new URLSearchParams())
      update()
      search.focus()
    })
    window.addEventListener("popstate", () =>
      restore(new URLSearchParams(location.search))
    )
    restore(new URLSearchParams(location.search))
  }
  document
    .querySelectorAll("[data-timeline-explorer]")
    .forEach(initializeTimeline)
})()
