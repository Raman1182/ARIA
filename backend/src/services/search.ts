import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import dotenv from 'dotenv';

dotenv.config();

export interface SearchResult {
  title: string;
  url: string;
  content: string;
}

// Simple cooldown/deduplication cache
const searchCache = new Map<string, { results: SearchResult[], timestamp: number }>();
const failedSearches = new Set<string>();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

export const executeWebSearch = async (query: string): Promise<SearchResult[]> => {
  // 1. Check Cache
  if (failedSearches.has(query)) {
    console.log(`[ARIA Search] Skipping known failed query: ${query}`);
    return [];
  }
  
  const cached = searchCache.get(query);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log(`[ARIA Search] Returning cached results for: ${query}`);
    return cached.results;
  }

  console.log(`[ARIA Playwright] Executing resilient search for: ${query}`);
  
  const browser = await chromium.launch({ 
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'] 
  });

  try {
    let results = await scrapeDuckDuckGo(browser, query);
    
    // Fallback to Google if DDG fails
    if (results.length === 0) {
      console.warn('[ARIA Search] DuckDuckGo failed. Falling back to Google...');
      results = await scrapeGoogle(browser, query);
    }

    if (results.length > 0) {
      searchCache.set(query, { results, timestamp: Date.now() });
      failedSearches.delete(query); // Clear from failed if it succeeded
    } else {
      failedSearches.add(query); // Remember failure
      setTimeout(() => failedSearches.delete(query), 5 * 60 * 1000); // Fail-memory for 5 mins
    }

    return results;
  } catch (e: any) {
    console.error('[ARIA Search] Fatal error:', e.message || 'Unknown');
    failedSearches.add(query);
    return [];
  } finally {
    await browser.close();
  }
};

async function scrapeDuckDuckGo(browser: Browser, query: string): Promise<SearchResult[]> {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  try {
    // Wait for networkidle instead of brittle selectors
    await page.goto(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { waitUntil: 'networkidle', timeout: 15000 });
    
    const results = await page.evaluate(() => {
      // Robust selectors for DDG HTML version
      const links = Array.from(document.querySelectorAll('a.result__a, .result__title a, .links_main a')).slice(0, 3);
      const snippets = Array.from(document.querySelectorAll('.result__snippet, .result__body, .snippet')).slice(0, 3);
      
      return links.map((link, i) => ({
        title: link.textContent?.trim() || 'No Title',
        url: (link as HTMLAnchorElement).href,
        content: snippets[i]?.textContent?.trim() || 'No content'
      }));
    });

    return results;
  } catch (e) {
    console.error('[ARIA Search] DDG Scrape error:', e);
    return [];
  } finally {
    await context.close();
  }
}

async function scrapeGoogle(browser: Browser, query: string): Promise<SearchResult[]> {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  try {
    await page.goto(`https://www.google.com/search?q=${encodeURIComponent(query)}`, { waitUntil: 'networkidle', timeout: 15000 });
    
    const results = await page.evaluate(() => {
      // Use multiple fallback selectors for Google's dynamic DOM
      const resultBlocks = Array.from(document.querySelectorAll('div.g, div.tF2Cxc, div.v7W7nd, .MjjYud')).slice(0, 3);
      return resultBlocks.map(block => {
        const title = block.querySelector('h3, .LC20lb, .vv797d')?.textContent;
        const url = block.querySelector('a')?.href;
        const snippet = block.querySelector('div.VwiC3b, .y355M, .st, .VwiC3b.yDinitial')?.textContent;
        return {
          title: title || 'Google Result',
          url: url || '',
          content: snippet || 'No snippet available'
        };
      }).filter(r => r.url);
    });

    return results;
  } catch (e) {
    console.error('[ARIA Search] Google Scrape error:', e);
    return [];
  } finally {
    await context.close();
  }
}
