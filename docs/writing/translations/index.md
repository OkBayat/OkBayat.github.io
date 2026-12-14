---
layout: default
has_toc: false
title: Translations
parent: Writing
nav_order: 4
nav_exclude: false
direction: ltr
description: "Attributed translations and adaptations, organized by the questions and projects they inform."
permalink: /writing/translations
---

# Translations

This section contains translations and adaptations of work written by other authors. The canonical home is determined by authorship: a translated technical, startup, or human-learning text remains a Translation rather than becoming an Essay because of its subject.

## Published Translations & Adaptations

{% for work in site.data.publications.works %}
{% if work.content_type == "translation" %}
- {% include publication-link.html work=work %} — {{ work.summary }}
{% endif %}
{% endfor %}

Translations related to learning technology are also collected in [Vocora Publications & Notes](/work/projects/vocora/publications). Older leadership translations and source material remain accessible through the [Human Transformation Source Library](/work/leadership-learning/human-transformation/source-library) and [Leadership Source Library](/work/leadership-learning/leadership/resources).

## Translation in Progress

[اصطلاحات تخصصی و اعمال گفتاری](/writing/essays/speech-acts) includes the [Persian preface](/writing/essays/speech-acts/preface) to John R. Searle’s *Speech Acts*. Only the preface is available here.

## Required Attribution

Every page should identify:

- the original author;
- the original title and source;
- the translator or adapter;
- whether the page is a complete translation, selected translation, summary, or adaptation;
- an editorial note explaining why it is included.

The original author's language and claims should not be confused with my own research conclusions. Commentary added by me should be labelled clearly.
