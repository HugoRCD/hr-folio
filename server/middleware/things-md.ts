// Serve /things/{slug}.md before the Vue catch-all turns those URLs into 404 pages.
export default defineEventHandler(async (event) => {
  const path = (event.path ?? '').split('?')[0]
  const match = path.match(/^\/things\/([^/]+)\.md$/)
  if (!match) return
  const slug = match[1]
  const { site, items } = await thingsCatalog(event)
  const item = items.find(row => row.slug === slug)
  if (!item) throw createError({ statusCode: 404 })
  setHeader(event, 'content-type', 'text/markdown; charset=utf-8')
  return thingMarkdown(item, site)
})
