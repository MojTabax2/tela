import { describe, expect, it } from 'vitest'
import { NewsSearch, coerceNewsSearch } from './news.ts'

const item = { headline: 'Stanford opens a new AI lab', summary: '', date: '2026-11-29', url: 'https://example.com/a' }

describe('coerceNewsSearch', () => {
  it('accepts the bare list a grounded answer sometimes sends', () => {
    expect(NewsSearch.parse(coerceNewsSearch([item]))).toEqual({ items: [item] })
    expect(NewsSearch.parse(coerceNewsSearch([]))).toEqual({ items: [] })
  })

  it('keeps the requested shape and caps it at 5', () => {
    expect(NewsSearch.parse(coerceNewsSearch({ items: [item] }))).toEqual({ items: [item] })
    expect(NewsSearch.parse(coerceNewsSearch({ items: Array(7).fill(item) })).items).toHaveLength(5)
    expect(NewsSearch.parse(coerceNewsSearch({ news: [item] }))).toEqual({ items: [item] })
    expect(NewsSearch.parse(coerceNewsSearch(null))).toEqual({ items: [] })
  })

  it('drops or trims items that would fail validation', () => {
    const odd = [{ title: 'From "title"', link: 'https://example.com/b' }, { summary: 'no headline' }, 'text', { headline: 'x'.repeat(400) }]
    const out = NewsSearch.parse(coerceNewsSearch(odd))
    expect(out.items.map((i) => i.headline.length)).toEqual([12, 300])
    expect(out.items[0]).toMatchObject({ headline: 'From "title"', url: 'https://example.com/b' })
  })
})
