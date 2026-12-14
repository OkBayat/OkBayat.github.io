---
layout: default
title: Writing
nav_order: 4
primary_nav: true
direction: ltr
description: "Original essays, source-specific reading notes, attributed translations, podcast episodes, and a complete writing index."
permalink: /writing
---

# Writing

[Explore All](/writing/explore) brings together my writing, translations, podcast and project records. Search in English or Persian, or start with one of these paths.

## By type

- [Essays](/writing/explore?type=essay) collect my arguments and personal reflections.
- [Research Notes](/writing/explore?type=research-note) document questions, observations and evidence reviews.
- [Reading Notes](/writing/explore?type=reading-note) follow individual books and sources.
- [Translations](/writing/explore?type=translation) present other authors’ work in translation.
- [Podcast](/writing/explore?type=podcast) features conversations in Persian.
- [Project pages](/writing/explore?type=project) describe companies, products and field projects.
- [Programs](/writing/explore?type=program) document facilitation programs and their limits.

[Read the Research Notes index](/research-practice/notes)

## By topic

{% for topic in site.data.publications.themes %}
- [{{ topic[1].label }}](/writing/explore?topic={{ topic[0] }})
{% endfor %}

## By project

{% for project in site.data.publications.projects %}
- [{{ project.label }}](/writing/explore?project={{ project.project }})
{% endfor %}
