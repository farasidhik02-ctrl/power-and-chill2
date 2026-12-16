# AI Globally redesign — September 2026

## Included
- New mockup-inspired homepage and responsive layout
- Light/dark theme toggle with saved preference
- Fixed visual library for hero/latest/feature cards
- Dynamic Trending Topics from tags on recent stories
- Clean public URLs in canonicals, internal links, search index and sitemap
- Optional `slug` frontmatter supported and URL Slug field added to Pages CMS
- Same-origin browser-history Back behavior with homepage fallback
- Blue links inside article body copy
- Subscribe coming-soon modal
- Rewritten About, Contact, Privacy and Terms pages
- New Editorial Standards & Corrections page
- Existing Markdown content retained (14 articles at build time)

## Newsletter waitlist
The current static site has no database/backend. The modal accepts an email and, on submission, opens the visitor's email client with a pre-addressed waitlist request to readaiglobally@gmail.com. This avoids pretending an address has been stored when no backend exists. A proper mailing-list provider can replace this later without redesigning the modal.

## Build
Run:

    node build.js

The generated site is written to `dist/`.
