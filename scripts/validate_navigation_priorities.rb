#!/usr/bin/env ruby
# frozen_string_literal: true

require "pathname"

ROOT = Pathname.new(__dir__).join("..").expand_path
SITE_DIR = Pathname.new(ARGV.fetch(0, ROOT.join("_site").to_s)).expand_path


def generated_page_path(site_dir, url)
  normalized = url.to_s.sub(%r{\A/}, "").sub(%r{/\z}, "")
  candidates = [
    site_dir.join("#{normalized}.html"),
    site_dir.join(normalized, "index.html")
  ]

  candidates.find(&:file?)
end


def normalize_internal_url(url)
  normalized = url.to_s.split(/[?#]/, 2).first
  normalized = normalized.sub(%r{/index\.html\z}, "")
  normalized = normalized.sub(/\.html\z/, "")
  normalized = normalized.sub(%r{/\z}, "") unless normalized == "/"
  normalized.empty? ? "/" : normalized
end


def navigation_hrefs(html)
  nav_match = html.match(/<nav\b[^>]*id=["']site-nav["'][^>]*>(.*?)<\/nav>/mi)

  unless nav_match
    warn "Generated page does not contain #site-nav"
    exit 1
  end

  nav_match[1].scan(/<a\b[^>]*\shref=["']([^"']+)["']/i).flatten
end


def footer_html(html, required_class, label)
  pattern = /<footer\b[^>]*class=["'][^"']*\b#{Regexp.escape(required_class)}\b[^"']*["'][^>]*>(.*?)<\/footer>/mi
  match = html.match(pattern)

  unless match
    warn "Generated page does not contain #{label}"
    exit 1
  end

  match[1]
end


def assert_page_links(site_dir, page_url, label, expected_urls)
  path = generated_page_path(site_dir, page_url)

  unless path
    warn "Generated #{label} page is missing: #{page_url}"
    exit 1
  end

  html = path.read(encoding: "UTF-8")
  expected_urls.each do |url|
    normalized = normalize_internal_url(url)
    variants = [normalized, "#{normalized}/"].uniq
    next if variants.any? { |variant| html.include?(%(href="#{variant}")) }

    warn "#{label} is missing discovery link #{url}"
    exit 1
  end
end


home_path = generated_page_path(SITE_DIR, "/")

unless home_path
  warn "Generated Home page is missing"
  exit 1
end

home_html = home_path.read(encoding: "UTF-8")
raw_hrefs = navigation_hrefs(home_html)
normalized_hrefs = raw_hrefs.map { |href| normalize_internal_url(href) }

expected_primary_urls = %w[/ /about /work /writing /research-practice /contact]

primary_urls = normalized_hrefs.select { |url| url.count("/") == 1 }
unless primary_urls == expected_primary_urls
  abort "Unexpected primary navigation: #{primary_urls.join(' | ')}"
end

nav = home_html.match(/<nav\b[^>]*id=["']site-nav["'][^>]*>(.*?)<\/nav>/mi)[1]
%w[/about /work /work/projects /work/projects/project-records /work/leadership-learning /research-practice /writing /writing/essays /contact].each do |url|
  unless nav.match?(%r{<button[^>]*nav-list-expander[^>]*aria-expanded="false"[^>]*>(?:(?!</button>).)*</button>\s*<a href="#{Regexp.escape(url)}/?"}mi)
    abort "Missing disclosure for #{url}"
  end
end

%w[/about/cv /work/projects/vocora /writing/essays/topics/artificial-intelligence /contact/calendar /writing/explore /research-practice/notes /research-practice/publications-fa].each do |url|
  abort "Expected one sidebar link to #{url}" unless normalized_hrefs.count(url) == 1
end

writing_start = normalized_hrefs.index("/writing")
research_start = normalized_hrefs.index("/research-practice")
writing_links = normalized_hrefs[writing_start...research_start]
unless writing_links[1] == "/writing/explore" && writing_links.include?("/research-practice/notes")
  abort "Writing must start with Explore All and include Research Notes"
end

assert_page_links(
  SITE_DIR,
  "/about",
  "About",
  %w[/about/biography /about/professional-journey /about/mastery /about/values /about/resume]
)

assert_page_links(
  SITE_DIR,
  "/work",
  "Work",
  %w[
    /work/projects
    /work/leadership-learning
    /work/projects/k2quant
    /work/projects/vocora
    /work/leadership-learning/leadership
    /work/leadership-learning/learning-facilitation
  ]
)

assert_page_links(
  SITE_DIR,
  "/research-practice",
  "Research & Practice",
  %w[
    /research-practice/profile
    /research-practice/publications
    /research-practice/methods-ethics-evidence
    /research-practice/notes
    /writing/explore
  ]
)

assert_page_links(
  SITE_DIR,
  "/writing",
  "Writing",
  %w[
    /writing/explore
    /research-practice/notes
    /writing/essays
    /writing/reading-notes
    /writing/translations
    /writing/podcast
    /writing/all
  ]
)

assert_page_links(
  SITE_DIR,
  "/contact",
  "Contact",
  %w[/contact/calendar]
)

experiments_path = generated_page_path(SITE_DIR, "/work/projects/experiments")

unless experiments_path
  warn "Experiments must remain published and reachable from section pages"
  exit 1
end

podcast_path = generated_page_path(SITE_DIR, "/writing/podcast/inja-anja")

unless podcast_path
  warn "The Inja-Anja page must remain published and reachable from Podcast"
  exit 1
end

social_urls = %w[
  https://github.com/OkBayat
  https://www.linkedin.com/in/okbayat/
  https://www.instagram.com/OkBayat
]

social_urls.each do |url|
  if raw_hrefs.include?(url)
    warn "External profile must not appear as a full navigation row: #{url}"
    exit 1
  end
end

sidebar_actions = [
  ["LinkedIn", "https://www.linkedin.com/in/okbayat/"],
  ["Instagram", "https://www.instagram.com/OkBayat"],
  ["GitHub", "https://github.com/OkBayat"],
  ["Email", "mailto:me@OkBayat.com"]
]

sidebar_footer = footer_html(home_html, "sidebar-social-footer", "the sidebar social footer")
sidebar_hrefs = sidebar_footer.scan(/href=["']([^"']+)["']/i).flatten
expected_sidebar_hrefs = sidebar_actions.map(&:last)

unless sidebar_hrefs == expected_sidebar_hrefs
  warn "Sidebar social buttons are missing, reordered, or contain an unexpected link"
  warn "Expected: #{expected_sidebar_hrefs.join(' | ')}"
  warn "Actual:   #{sidebar_hrefs.join(' | ')}"
  exit 1
end

sidebar_link_count = sidebar_footer.scan(/class=["'][^"']*\bsidebar-social-link\b[^"']*["']/i).length
sidebar_icon_count = sidebar_footer.scan(/class=["'][^"']*\bsidebar-social-icon\b[^"']*["']/i).length

unless sidebar_link_count == 4 && sidebar_icon_count == 4
  warn "Sidebar social footer must contain exactly four icon buttons"
  warn "Links: #{sidebar_link_count}; icons: #{sidebar_icon_count}"
  exit 1
end

sidebar_actions.each do |label, url|
  unless sidebar_footer.include?(%(href="#{url}"))
    warn "Sidebar social footer is missing #{label}: #{url}"
    exit 1
  end

  unless sidebar_footer.include?(%(aria-label="#{label}")) && sidebar_footer.include?(%(data-label="#{label}"))
    warn "Sidebar social button is missing its accessible or hover label: #{label}"
    exit 1
  end
end

custom_scss_path = ROOT.join("_sass/custom/custom.scss")
custom_scss = custom_scss_path.read(encoding: "UTF-8")

[
  ".sidebar-social-link",
  "content: attr(data-label);",
  "&:hover::after",
  "&:focus-visible::after"
].each do |marker|
  unless custom_scss.include?(marker)
    warn "Sidebar social button styling is missing hover-label behavior: #{marker}"
    exit 1
  end
end

contact_path = generated_page_path(SITE_DIR, "/contact")

unless contact_path
  warn "Generated Contact page is missing"
  exit 1
end

contact_html = contact_path.read(encoding: "UTF-8")
main_footer = footer_html(home_html, "text-left", "the main page footer")

footer_discovery_urls = %w[
  /writing/all
  /writing/reading-notes
  /writing/translations
  /writing/podcast
  /archive
]

footer_discovery_urls.each do |url|
  unless main_footer.include?(%(href="#{url}")) || main_footer.include?(%(href="#{url}/"))
    warn "Main page footer is missing discovery link: #{url}"
    exit 1
  end
end

social_urls.each do |url|
  unless contact_html.include?(%(href="#{url}"))
    warn "Contact page is missing external profile: #{url}"
    exit 1
  end

  unless main_footer.include?(%(href="#{url}"))
    warn "Main page footer is missing external profile: #{url}"
    exit 1
  end
end

unless contact_html.include?('href="mailto:me@OkBayat.com"')
  warn "Contact page is missing the public email address"
  exit 1
end

javascript_path = SITE_DIR.join("assets/js/just-the-docs.js")

unless javascript_path.file?
  warn "Generated Just the Docs JavaScript asset is missing"
  exit 1
end

javascript = javascript_path.read(encoding: "UTF-8")
%w[
  closeSiblingNavBranches
  syncBackToTopVisibility
].each do |marker|
  unless javascript.include?(marker)
    warn "Generated JavaScript is missing mobile-navigation behavior: #{marker}"
    exit 1
  end
end

puts "Navigation priority and sidebar social-button validation passed"
