# frozen_string_literal: true

require "cgi"
require "json"

module Discovery
  # Preserve Persian letters. Index a joined spelling alongside half-spaces.
  def self.tokens(text)
    text.downcase.tr("يكى", "یکی").delete("ـًٌٍَُِّْ").scan(/[\p{L}\p{N}‌]+/u)
        .flat_map { |word| [word.delete("‌"), *word.split("‌")] }.uniq
  end

  def self.clean(text)
    CGI.unescapeHTML(text.to_s.gsub(/<[^>]*>/, " ")).gsub(/\s+/, " ").strip
  end

  # One result per page. Term postings include the whole document, but no
  # article bodies or per-occurrence character offsets travel to the browser.
  def self.search(site)
    pages = site.pages.to_h { |page| [page.url, page] }
    aliases = site.data.fetch("search_aliases")
    output = pages.fetch("/assets/js/search-data.json")
    rows = JSON.parse(output.output).values.group_by { |r| r["relUrl"].split("#").first }
    missing = aliases.keys - rows.keys
    raise "Unknown search aliases: #{missing.join(', ')}" unless missing.empty?

    terms = Hash.new { |hash, term| hash[term] = [] }
    docs = []
    rows.each do |url, parts|
      page = pages.fetch(url)
      title = clean(page.data["title"])
      summary = clean(page.data["description"])
      headings = parts.map { |r| clean(r["title"]) }.uniq
      body = parts.map { |r| clean(r["content"]) }.join(" ")
      names = aliases.fetch(url, [])
      id = docs.length
      tokens([title, summary, url, names, headings, body].flatten.join(" ")).each do |word|
        terms[word] << id if word.length.between?(2, 70)
      end
      docs << { title: title, url: url, summary: summary, aliases: names, headings: headings - [title] }
    end
    output.output = JSON.generate({ docs: docs, terms: terms.sort.to_h })
  end

  def self.related(site)
    works = site.data.fetch("publications").fetch("works")
    pages = site.pages.to_h { |p| [p.url, p] }
    works.each do |work|
      work.fetch("editions").each do |edition|
        scores = {}
        works.each do |candidate|
          next if candidate["id"] == work["id"]

          overlap = (work.fetch("themes") & candidate.fetch("themes")).size
          same_project = work["project"] && work["project"] == candidate["project"]
          next if overlap.zero? && !same_project

          local = candidate["editions"].any? { |e| e["lang"] == edition["lang"] }
          scores[candidate["id"]] = 3 * overlap + (same_project ? 5 : 0) + (local ? 2 : 0)
        end
        pages.fetch(edition["url"]).data["related_ids"] = scores.keys.sort_by { |id| [-scores[id], id] }.first(3)
      end
    end
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  Discovery.related(site) if site.data["publications"]
end

Jekyll::Hooks.register :site, :post_render do |site|
  Discovery.search(site) if site.config["search_enabled"] && site.data["search_aliases"]
end

# Let jekyll-seo-tag emit the canonical image, Twitter card and JSON-LD.
# An explicit image in front matter always takes precedence.
Jekyll::Hooks.register :site, :pre_render do |site|
  site.pages.each do |page|
    next unless page.path.end_with?(".md") && page.data["title"]
    next if page.data["image"] || page.data["search_exclude"]

    path = page.url == "/" ? "/home" : page.url.chomp("/")
    page.data["image"] = {
      "path" => "/assets/share#{path}.png",
      "width" => 1200, "height" => 630,
      "alt" => page.url == "/" ? "Mohammad Bayat" : page.data["title"]
    }
  end
end
