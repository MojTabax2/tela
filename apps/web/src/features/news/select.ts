import type { StoredNews } from '../../data/repos/news.ts'

/** Very big news from the last two weeks (the only news that leaves its star). */
export function bigNews(news: readonly StoredNews[], today = new Date()): StoredNews[] {
  const since = new Date(today.getTime() - 14 * 86_400_000).toISOString().slice(0, 10)
  return news.filter((n) => n.item.major && n.item.date >= since)
}
