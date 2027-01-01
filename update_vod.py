#!/usr/bin/env python3
"""
Aggiorna automaticamente vod.json (Videolina TG e Catalan TV) e,
se trova nuovi URL Dailymotion live, aggiorna anche channels.json.
Eseguito periodicamente da GitHub Actions senza dipendenze esterne.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


def fetch_text(url: str, referer: str = "", timeout: int = 12) -> str:
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "it-IT,it;q=0.9,en;q=0.8",
        **({"Referer": referer} if referer else {}),
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        return raw.decode(charset, errors="replace")


def clean_text(raw: str) -> str:
    txt = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    return re.sub(r"\s+", " ", txt).strip()


def extract_media_from_html(page_html: str, base_url: str) -> tuple[str, str]:
    """Restituisce (mediaUrl, embedUrl) trovati nella pagina dell'edizione."""
    if not page_html:
        return "", ""

    media_url = ""
    embed_url = ""

    # 1. Cerca .m3u8 o .mp4 diretti
    m_hls = re.search(r'https?://[^\s"\'<>\\]+\.m3u8(?:\?[^\s"\'<>\\]*)?', page_html, re.I)
    if m_hls:
        media_url = html.unescape(m_hls.group(0).replace("\\/", "/"))
    else:
        m_mp4 = re.search(r'https?://[^\s"\'<>\\]+\.mp4(?:\?[^\s"\'<>\\]*)?', page_html, re.I)
        if m_mp4:
            cand = html.unescape(m_mp4.group(0).replace("\\/", "/"))
            if "poster" not in cand.lower() and "thumb" not in cand.lower():
                media_url = cand

    # 2. Cerca embed Dailymotion / YouTube / Vimeo
    dm_geo = re.search(
        r'https://geo\.dailymotion\.com/player/[a-zA-Z0-9]+\.html\?[^\s"\'<>]+',
        page_html,
        re.I,
    )
    if dm_geo:
        u = html.unescape(dm_geo.group(0))
        embed_url = u if "autoplay=" in u else (f"{u}&autoplay=1" if "?" in u else f"{u}?autoplay=1")
    else:
        dm_vid = re.search(r'dailymotion\.com/(?:embed/)?video/([a-zA-Z0-9]+)', page_html, re.I)
        if dm_vid:
            embed_url = f"https://www.dailymotion.com/embed/video/{dm_vid.group(1)}?autoplay=1"

    if not embed_url:
        yt = re.search(
            r'(?:youtube\.com/(?:embed/|watch\?v=)|youtu\.be/)([a-zA-Z0-9_-]{11})',
            page_html,
            re.I,
        )
        if yt:
            embed_url = f"https://www.youtube.com/embed/{yt.group(1)}?autoplay=1&playsinline=1&rel=0"

    if not embed_url:
        vm = re.search(r'(?:player\.)?vimeo\.com/(?:video/)?(\d{6,12})', page_html, re.I)
        if vm:
            embed_url = f"https://player.vimeo.com/video/{vm.group(1)}?autoplay=1&playsinline=1"

    if not embed_url and not media_url:
        m_iframe = re.search(r'<iframe[^>]+src=["\']([^"\']+)["\']', page_html, re.I)
        if m_iframe:
            src = html.unescape(m_iframe.group(1).strip())
            full = urllib.parse.urljoin(base_url, src)
            if full.startswith("https://"):
                embed_url = full

    return media_url, embed_url


def fetch_videolina_tg(limit: int = 12) -> list[dict]:
    list_url = "https://www.videolina.it/tg/edizioni"
    items: list[dict] = []
    seen: set[str] = set()
    try:
        page = fetch_text(list_url, referer="https://www.videolina.it/")
    except Exception as exc:
        print(f"[WARN] Videolina TG list error: {exc}", file=sys.stderr)
        return items

    pattern = re.compile(
        r'<a[^>]+href=["\']([^"\']*(?:/tg/|/video/|/edizione)[^"\']*)["\'][^>]*>(.*?)</a>',
        re.I | re.S,
    )
    for href, inner in pattern.findall(page):
        full_url = urllib.parse.urljoin(list_url, html.unescape(href.strip()))
        norm = full_url.rstrip("/")
        if norm in seen or norm == list_url.rstrip("/") or norm == "https://www.videolina.it":
            continue
        if any(x in full_url.lower() for x in ("#", "mailto:", "javascript:")):
            continue
        title = clean_text(inner)
        if len(title) < 5:
            continue
        seen.add(norm)
        date_match = re.search(r'\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b', title)
        date_str = date_match.group(1) if date_match else ""
        items.append({
            "title": title[:140],
            "date": date_str,
            "pageUrl": full_url,
            "mediaUrl": "",
            "embedUrl": "",
        })
        if len(items) >= limit:
            break

    # Risolvi il player per le prime edizioni
    for item in items:
        try:
            ep_html = fetch_text(item["pageUrl"], referer=list_url, timeout=10)
            media_url, embed_url = extract_media_from_html(ep_html, item["pageUrl"])
            item["mediaUrl"] = media_url
            item["embedUrl"] = embed_url
        except Exception as exc:
            print(f"[WARN] Videolina ep error ({item['pageUrl']}): {exc}", file=sys.stderr)

    return items


def fetch_catalan_tv(limit: int = 12) -> list[dict]:
    feed_url = "https://www.catalantv.it/category/tg-del-giorno/feed/"
    archive_url = "https://www.catalantv.it/category/tg-del-giorno/"
    items: list[dict] = []

    try:
        xml_txt = fetch_text(feed_url, referer="https://www.catalantv.it/")
        root = ET.fromstring(xml_txt)
        for node in root.findall(".//item"):
            title = clean_text(node.findtext("title") or "")
            link = (node.findtext("link") or "").strip()
            pub_date = (node.findtext("pubDate") or "").strip()
            content = (
                node.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
                or node.findtext("description")
                or ""
            )
            if not link.startswith("http"):
                continue
            date_short = pub_date[:16].strip() if pub_date else ""
            media_url, embed_url = extract_media_from_html(content, link)
            items.append({
                "title": title[:140] or "TG del giorno — Catalan TV",
                "date": date_short,
                "pageUrl": link,
                "mediaUrl": media_url,
                "embedUrl": embed_url,
            })
            if len(items) >= limit:
                break
    except Exception as exc:
        print(f"[WARN] Catalan TV RSS error: {exc}", file=sys.stderr)

    # Fallback archivio HTML se il feed non ha restituito nulla
    if not items:
        try:
            page = fetch_text(archive_url, referer="https://www.catalantv.it/")
            seen: set[str] = set()
            for href, inner in re.findall(r'<a[^>]+href=["\']([^"\']*catalantv\.it/[^"\']+)["\'][^>]*>(.*?)</a>', page, re.I | re.S):
                full_url = html.unescape(href.strip())
                if "/category/" in full_url or "/tag/" in full_url or full_url.rstrip("/") == "https://www.catalantv.it":
                    continue
                if full_url in seen:
                    continue
                title = clean_text(inner)
                if "tg" not in title.lower() and "telegiornale" not in title.lower():
                    continue
                seen.add(full_url)
                items.append({
                    "title": title[:140],
                    "date": "",
                    "pageUrl": full_url,
                    "mediaUrl": "",
                    "embedUrl": "",
                })
                if len(items) >= limit:
                    break
        except Exception as exc:
            print(f"[WARN] Catalan TV archive error: {exc}", file=sys.stderr)

    for item in items:
        if item["mediaUrl"] or item["embedUrl"]:
            continue
        try:
            ep_html = fetch_text(item["pageUrl"], referer=archive_url, timeout=10)
            media_url, embed_url = extract_media_from_html(ep_html, item["pageUrl"])
            item["mediaUrl"] = media_url
            item["embedUrl"] = embed_url
        except Exception as exc:
            print(f"[WARN] Catalan ep error ({item['pageUrl']}): {exc}", file=sys.stderr)

    return items


def refresh_live_channels(channels_path: str = "channels.json") -> bool:
    """Aggiorna gli URL Dailymotion live in channels.json se trova link validi sui siti ufficiali."""
    try:
        with open(channels_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        print(f"[WARN] Cannot read {channels_path}: {exc}", file=sys.stderr)
        return False

    changed = False
    for ch in data.get("live", []):
        if ch.get("type") != "iframe" or not ch.get("pageUrl"):
            continue
        try:
            page_html = fetch_text(ch["pageUrl"], referer=ch["pageUrl"], timeout=10)
            _, embed_url = extract_media_from_html(page_html, ch["pageUrl"])
            if embed_url and "dailymotion.com" in embed_url and embed_url != ch.get("url"):
                ch["url"] = embed_url
                changed = True
                print(f"[INFO] Updated live URL for {ch['id']} -> {embed_url}")
        except Exception as exc:
            print(f"[WARN] Live check failed for {ch.get('id')}: {exc}", file=sys.stderr)

    if changed:
        data["updatedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
        with open(channels_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    return changed


def main() -> int:
    now_label = dt.datetime.now(dt.timezone.utc).strftime("%d/%m/%Y %H:%M UTC")

    old_sources = {}
    try:
        with open("vod.json", "r", encoding="utf-8") as f:
            old_sources = json.load(f).get("sources", {})
    except Exception:
        pass

    videolina_items = fetch_videolina_tg()
    catalan_items = fetch_catalan_tv()

    # Mantiene i vecchi dati se una chiamata momentaneamente fallisce
    if not videolina_items and old_sources.get("videolina-tg", {}).get("items"):
        videolina_items = old_sources["videolina-tg"]["items"]
    if not catalan_items and old_sources.get("catalan-tv", {}).get("items"):
        catalan_items = old_sources["catalan-tv"]["items"]

    vod_out = {
        "updatedAt": now_label,
        "sources": {
            "videolina-tg": {
                "name": "Videolina TG",
                "pageUrl": "https://www.videolina.it/tg/edizioni",
                "items": videolina_items,
            },
            "catalan-tv": {
                "name": "Catalan TV",
                "pageUrl": "https://www.catalantv.it/category/tg-del-giorno/",
                "items": catalan_items,
            },
        },
    }

    with open("vod.json", "w", encoding="utf-8") as f:
        json.dump(vod_out, f, ensure_ascii=False, indent=2)

    print(f"[INFO] vod.json updated: videolina-tg={len(videolina_items)}, catalan-tv={len(catalan_items)}")
    refresh_live_channels("channels.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
